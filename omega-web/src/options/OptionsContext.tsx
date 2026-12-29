import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { create as createDiffPatcher } from 'jsondiffpatch';
import type { ToastMessage, ToastType } from '../components/ui';
import type { TourId } from './GuidedTour';
import { useOmegaTarget } from '../lib/omegaTarget';
import { tr } from '../lib/i18n';
import { getOmegaPac } from '../lib/pac';
import { getAttachedName, getParentName, profileColors } from '../lib/profiles';
import { applyCustomCss, buildThemeCss } from '../lib/theme';
import type { OmegaOptions, OmegaProfile } from '../lib/types';
import type { BackupSummary } from './backup';
import {
  deepClone,
  downloadFile,
  isExperimentalBrowser,
  nameAsKey,
  profileByName as lookupProfile,
  updateRevision,
} from './helpers';

export const diffPatcher = createDiffPatcher({
  objectHash: (obj: object) => JSON.stringify(obj),
});

export interface AlertSpec {
  type: ToastType;
  i18n?: string;
  message?: string;
}

export type ModalDescriptor =
  | { kind: 'newProfile' }
  | { kind: 'renameProfile'; fromName: string }
  | { kind: 'cloneProfile'; fromName: string; defaultName: string }
  | { kind: 'deleteProfile'; profile: OmegaProfile }
  | { kind: 'cannotDeleteProfile'; profile: OmegaProfile; refs: OmegaProfile[] }
  | { kind: 'replaceProfile'; fromName: string; toName: string }
  | { kind: 'applyOptionsConfirm' }
  | { kind: 'resetOptionsConfirm' }
  | { kind: 'restoreConfirm'; summary: BackupSummary; undoDate?: string }
  | { kind: 'optionsWelcome'; upgrade: boolean };

export interface ActiveModal {
  descriptor: ModalDescriptor;
  resolve: (result: unknown) => void;
  reject: (reason?: unknown) => void;
}

export const MODAL_DISMISSED = 'dismissed';

export interface NewProfileSpec {
  name: string;
  profileType: string;
}

export interface OptionsContextValue {
  options: OmegaOptions | null;
  optionsOld: OmegaOptions | null;
  optionsDirty: boolean;
  setOption: (key: string, value: unknown) => void;
  updateOptions: (mutator: (draft: OmegaOptions) => void) => void;
  applyOptions: () => Promise<boolean>;
  revertOptions: () => void;
  resetOptions: (content?: unknown) => Promise<unknown>;
  exportScript: (event?: { shiftKey?: boolean } | null, name?: string) => Promise<void>;
  registerApplyGuard: (guard: () => boolean) => () => void;
  checkFormValid: () => boolean;
  toast: ToastMessage | null;
  showAlert: (alert: AlertSpec) => void;
  hideAlert: (force?: boolean) => void;
  customCss: string;
  changeTheme: (themeKey: string) => Promise<void>;
  profileByName: (name: string | null | undefined) => OmegaProfile | undefined;
  navigate: (path: string) => void;
  isExperimental: boolean;
  pacProfilesUnsupported: boolean;
  activeModal: ActiveModal | null;
  openModal: <R = unknown>(descriptor: ModalDescriptor) => Promise<R>;
  closeModal: (result?: unknown) => void;
  dismissModal: () => void;
  applyOptionsConfirm: () => Promise<boolean | void>;
  newProfile: () => Promise<void>;
  cloneProfile: (fromName: string) => Promise<void>;
  renameProfile: (fromName: string) => Promise<void>;
  deleteProfile: (name: string) => Promise<void>;
  replaceProfile: (fromName: string, toName: string) => Promise<void>;
  activeTour: TourId | null;
  startTour: (tour: TourId) => void;
  stopTour: () => void;
}

const OptionsContext = createContext<OptionsContextValue | null>(null);

export function useOptions(): OptionsContextValue {
  const ctx = useContext(OptionsContext);
  if (!ctx) throw new Error('useOptions must be used inside <OptionsProvider>');
  return ctx;
}

export function profilePath(name: string): string {
  return '/profile/' + encodeURIComponent(name);
}

function defaultNavigate(path: string) {
  window.location.hash = '#' + path;
}

export interface OptionsProviderProps {
  children: React.ReactNode;
  navigate?: (path: string) => void;
  alertTimeout?: number;
}

export const OptionsProvider: React.FC<OptionsProviderProps> = ({
  children,
  navigate = defaultNavigate,
  alertTimeout = 3000,
}) => {
  const target = useOmegaTarget();
  const [options, setOptionsState] = useState<OmegaOptions | null>(null);
  const [optionsOld, setOptionsOldState] = useState<OmegaOptions | null>(null);
  const optionsRef = useRef<OmegaOptions | null>(null);
  const optionsOldRef = useRef<OmegaOptions | null>(null);
  const [customCss, setCustomCss] = useState('');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastShownAt = useRef(0);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal | null>(null);
  const [activeTour, setActiveTour] = useState<TourId | null>(null);
  const startTour = useCallback((tour: TourId) => setActiveTour(tour), []);
  const stopTour = useCallback(() => setActiveTour(null), []);
  const applyGuards = useRef(new Set<() => boolean>());
  const firstRunChecked = useRef(false);
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const isExperimental = useMemo(() => isExperimentalBrowser(), []);
  const pacProfilesUnsupported = isExperimental;

  const setOptions = useCallback((next: OmegaOptions | null) => {
    optionsRef.current = next;
    setOptionsState(next);
  }, []);

  const updateOptions = useCallback(
    (mutator: (draft: OmegaOptions) => void) => {
      if (!optionsRef.current) return;
      const draft = deepClone(optionsRef.current);
      mutator(draft);
      setOptions(draft);
    },
    [setOptions]
  );

  const setOption = useCallback(
    (key: string, value: unknown) =>
      updateOptions((draft) => {
        draft[key] = value;
      }),
    [updateOptions]
  );

  const optionsDirty = useMemo(() => {
    if (!options || !optionsOld) return false;
    return diffPatcher.diff(optionsOld, deepClone(options)) !== undefined;
  }, [options, optionsOld]);

  const hideAlert = useCallback((force = false) => {
    if (force || Date.now() - toastShownAt.current >= 1000) {
      setToast(null);
    }
  }, []);

  const showAlert = useCallback(
    (alert: AlertSpec) => {
      const message = alert.i18n ? tr(alert.i18n, undefined, target) : String(alert.message ?? '');
      setToast({ type: alert.type, message });
      toastShownAt.current = Date.now();
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => hideAlert(true), alertTimeout);
    },
    [target, hideAlert, alertTimeout]
  );

  useEffect(() => {
    const onClick = () => hideAlert();
    document.addEventListener('click', onClick, false);
    return () => {
      document.removeEventListener('click', onClick, false);
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, [hideAlert]);

  const profileByName = useCallback(
    (name: string | null | undefined) => lookupProfile(name, optionsRef.current),
    []
  );

  const activeModalRef = useRef<ActiveModal | null>(null);

  const openModal = useCallback(<R,>(descriptor: ModalDescriptor): Promise<R> => {
    return new Promise<R>((resolve, reject) => {
      activeModalRef.current?.reject(MODAL_DISMISSED);
      const modal: ActiveModal = {
        descriptor,
        resolve: resolve as (r: unknown) => void,
        reject,
      };
      activeModalRef.current = modal;
      setActiveModal(modal);
    });
  }, []);

  const closeModal = useCallback((result?: unknown) => {
    const current = activeModalRef.current;
    activeModalRef.current = null;
    setActiveModal(null);
    current?.resolve(result);
  }, []);

  const dismissModal = useCallback(() => {
    const current = activeModalRef.current;
    activeModalRef.current = null;
    setActiveModal(null);
    current?.reject(MODAL_DISMISSED);
  }, []);

  const checkFormValid = useCallback((): boolean => {
    if (typeof document === 'undefined') return true;
    const invalid = document.querySelector<HTMLElement>('.as-main .is-invalid');
    if (invalid) {
      invalid.focus();
      showAlert({ type: 'error', i18n: 'options_formInvalid' });
      return false;
    }
    return true;
  }, [showAlert]);

  const applyOptions = useCallback(async (): Promise<boolean> => {
    const current = optionsRef.current;
    const old = optionsOldRef.current;
    if (!current || !old) return false;
    const plainOptions = deepClone(current);
    const patch = diffPatcher.diff(old, plainOptions);
    if (patch === undefined) return false;
    if (!checkFormValid()) return false;
    for (const guard of applyGuards.current) {
      if (guard() === false) return false;
    }
    await target.optionsPatch(patch);
    showAlert({ type: 'success', i18n: 'options_saveSuccess' });
    return true;
  }, [target, checkFormValid, showAlert]);

  const registerApplyGuard = useCallback((guard: () => boolean) => {
    applyGuards.current.add(guard);
    return () => {
      applyGuards.current.delete(guard);
    };
  }, []);

  const revertOptions = useCallback(() => {
    const old = optionsOldRef.current;
    if (!old || !optionsRef.current) return;
    if (diffPatcher.diff(old, deepClone(optionsRef.current)) === undefined) return;
    setOptions(deepClone(old));
  }, [setOptions]);

  const resetOptions = useCallback(
    async (content?: unknown) => {
      try {
        const result = await target.resetOptions(content);
        showAlert({ type: 'success', i18n: 'options_resetSuccess' });
        return result;
      } catch (err) {
        showAlert({ type: 'error', message: String(err) });
        throw err;
      }
    },
    [target, showAlert]
  );

  const exportScript = useCallback(
    async (event?: { shiftKey?: boolean } | null, name?: string) => {
      window.FORCEFIXEXPORTSCRIPTFORSOCKS = !!event?.shiftKey;
      const profileName = name || ((await target.state('currentProfileName')) as string | undefined);
      if (!profileName) return;
      const profile = lookupProfile(profileName, optionsRef.current);
      if (!profile) return;
      if (profile.profileType === 'DirectProfile' || profile.profileType === 'SystemProfile') {
        showAlert({
          type: 'warning',
          message:
            'Exporting Direct or System Proxy as a PAC script is not supported. Switch to a custom profile or export from a profile page.',
        });
        return;
      }
      const pac = getOmegaPac();
      if (!pac || !optionsRef.current) return;
      let missingProfile: string | null = null;
      const ast = pac.PacGenerator.script(optionsRef.current, profileName, {
        profileNotFound: (missing: string) => {
          missingProfile = missing;
          return 'dumb';
        },
      });
      let script = ast.print_to_string({ beautify: true, comments: true });
      script = pac.PacGenerator.ascii(script);
      const blob = new Blob([script], { type: 'text/plain;charset=utf-8' });
      const fileName = profileName.replace(/\W+/g, '_');
      downloadFile(blob, `AirSwitchProfile_${fileName}.pac`);
      if (missingProfile) {
        showAlert({
          type: 'error',
          message: tr('options_profileNotFound', [missingProfile], target),
        });
      }
    },
    [target, showAlert]
  );

  const changeTheme = useCallback(
    async (themeKey: string) => {
      let css = '';
      if (themeKey) {
        try {
          css = await buildThemeCss(themeKey);
        } catch {
          css = '';
        }
      }
      setCustomCss(css);
      setOption('-customCss', css);
      applyCustomCss(css);
    },
    [setOption]
  );

  const effectiveCustomCss =
    options !== null ? ((options['-customCss'] as string) ?? '') : customCss;

  useEffect(() => {
    applyCustomCss(effectiveCustomCss);
  }, [effectiveCustomCss]);

  const applyOptionsConfirm = useCallback(async (): Promise<boolean | void> => {
    if (!checkFormValid()) throw 'form_invalid';
    const current = optionsRef.current;
    const old = optionsOldRef.current;
    const dirty = !!current && !!old && diffPatcher.diff(old, deepClone(current)) !== undefined;
    if (!dirty) return true;
    await openModal({ kind: 'applyOptionsConfirm' });
    return applyOptions();
  }, [checkFormValid, openModal, applyOptions]);

  const newProfile = useCallback(async () => {
    try {
      const spec = await openModal<NewProfileSpec>({ kind: 'newProfile' });
      const pac = getOmegaPac();
      const profile: OmegaProfile = pac
        ? pac.Profiles.create({ name: spec.name, profileType: spec.profileType as OmegaProfile['profileType'] })
        : ({ name: spec.name, profileType: spec.profileType } as OmegaProfile);
      if (profile.color == null) {
        profile.color = profileColors[Math.floor(Math.random() * profileColors.length)];
      }
      updateRevision(profile);
      updateOptions((draft) => {
        draft[nameAsKey(profile.name)] = profile;
      });
      navigateRef.current(profilePath(profile.name));
    } catch {
      // the modal was dismissed or the form was invalid
    }
  }, [openModal, updateOptions]);

  const cloneProfile = useCallback(
    async (fromName: string) => {
      const profile = lookupProfile(fromName, optionsRef.current);
      if (!profile) return;
      let defaultName = `${fromName} (copy)`;
      if (lookupProfile(defaultName, optionsRef.current)) {
        let i = 2;
        while (lookupProfile(`${fromName} (copy ${i})`, optionsRef.current)) i++;
        defaultName = `${fromName} (copy ${i})`;
      }
      try {
        const toName = await openModal<string>({ kind: 'cloneProfile', fromName, defaultName });
        updateOptions((draft) => {
          const cloned = deepClone(profile);
          cloned.name = toName;
          updateRevision(cloned);
          const attachedName = getAttachedName(fromName);
          const attached = lookupProfile(attachedName, draft);
          if (attached) {
            const toAttachedName = getAttachedName(toName);
            const clonedAttached = deepClone(attached);
            clonedAttached.name = toAttachedName;
            updateRevision(clonedAttached);
            draft[nameAsKey(toAttachedName)] = clonedAttached;
            if (cloned.defaultProfileName === attachedName) {
              cloned.defaultProfileName = toAttachedName;
            }
            const rules = (cloned as { rules?: Array<{ profileName: string }> }).rules;
            if (rules) {
              for (const rule of rules) {
                if (rule.profileName === attachedName) rule.profileName = toAttachedName;
              }
            }
          }
          draft[nameAsKey(toName)] = cloned;
        });
        navigateRef.current(profilePath(toName));
      } catch {
        // the modal was dismissed or the form was invalid
      }
    },
    [openModal, updateOptions]
  );

  const renameProfile = useCallback(
    async (fromName: string) => {
      try {
        await applyOptionsConfirm();
        const profile = lookupProfile(fromName, optionsRef.current);
        const toName = await openModal<string>({ kind: 'renameProfile', fromName });
        if (toName === fromName) return;
        try {
          await target.renameProfile(fromName, toName);
          const attachedName = getAttachedName(fromName);
          if (lookupProfile(attachedName, optionsRef.current)) {
            const toAttachedName = getAttachedName(toName);
            let defaultProfileName: string | undefined;
            if (lookupProfile(toAttachedName, optionsRef.current)) {
              defaultProfileName = profile?.defaultProfileName;
              updateOptions((draft) => {
                const renamed = lookupProfile(toName, draft);
                if (renamed) {
                  renamed.defaultProfileName = 'direct';
                  updateRevision(renamed);
                }
                delete draft[nameAsKey(toAttachedName)];
              });
              await applyOptions();
            }
            await target.renameProfile(attachedName, toAttachedName);
            if (defaultProfileName) {
              updateOptions((draft) => {
                const renamed = lookupProfile(toName, draft);
                if (renamed) renamed.defaultProfileName = defaultProfileName;
              });
              await applyOptions();
            }
          }
          navigateRef.current(profilePath(toName));
        } catch (err) {
          showAlert({ type: 'error', message: String(err) });
        }
      } catch {
        // the modal was dismissed or the form was invalid
      }
    },
    [applyOptionsConfirm, openModal, target, updateOptions, applyOptions, showAlert]
  );

  const deleteProfile = useCallback(
    async (name: string) => {
      const current = optionsRef.current;
      const profile = lookupProfile(name, current);
      if (!profile || !current) return;
      const pac = getOmegaPac();
      const refs = pac ? pac.Profiles.referencedBySet(name, current) : {};
      try {
        if (Object.keys(refs).length > 0) {
          const refSet: Record<string, string> = {};
          for (const key of Object.keys(refs)) {
            let refKey = key;
            let pname = refs[key];
            const parent = getParentName(pname);
            if (parent) {
              refKey = nameAsKey(parent);
              pname = parent;
            }
            refSet[refKey] = pname;
          }
          const refProfiles = Object.keys(refSet)
            .map((key) => (pac ? pac.Profiles.byKey(key, current) : (current[key] as OmegaProfile)))
            .filter((p): p is OmegaProfile => !!p);
          await openModal({ kind: 'cannotDeleteProfile', profile, refs: refProfiles });
          return;
        }
        await openModal({ kind: 'deleteProfile', profile });
        updateOptions((draft) => {
          delete draft[nameAsKey(getAttachedName(name))];
          delete draft[nameAsKey(name)];
          if (draft['-startupProfileName'] === name) {
            draft['-startupProfileName'] = '';
          }
          const quickSwitch = draft['-quickSwitchProfiles'];
          if (Array.isArray(quickSwitch)) {
            const idx = quickSwitch.indexOf(name);
            if (idx >= 0) quickSwitch.splice(idx, 1);
          }
        });
        navigateRef.current('/ui');
      } catch {
        // the modal was dismissed or the form was invalid
      }
    },
    [openModal, updateOptions]
  );

  const replaceProfile = useCallback(
    async (fromName: string, toName: string) => {
      try {
        await applyOptionsConfirm();
        const result = await openModal<{ fromName: string; toName: string }>({
          kind: 'replaceProfile',
          fromName,
          toName,
        });
        try {
          await target.replaceRef(result.fromName, result.toName);
          showAlert({ type: 'success', i18n: 'options_replaceProfileSuccess' });
        } catch (err) {
          showAlert({ type: 'error', message: String(err) });
        }
      } catch {
        // the modal was dismissed or the form was invalid
      }
    },
    [applyOptionsConfirm, openModal, target, showAlert]
  );

  const showFirstRun = useCallback(async () => {
    if (firstRunChecked.current) return;
    firstRunChecked.current = true;
    const firstRun = await target.state('firstRun');
    if (!firstRun) return;
    await target.state('firstRun', '');
    let profileName: string | null = null;
    const current = optionsRef.current ?? {};
    for (const key of Object.keys(current)) {
      if (key.charAt(0) !== '+') continue;
      const p = current[key] as OmegaProfile | undefined;
      if (!profileName && p?.profileType === 'FixedProfile') profileName = p.name;
    }
    if (!profileName) return;
    try {
      const result = await openModal<string>({
        kind: 'optionsWelcome',
        upgrade: firstRun === 'upgrade',
      });
      if (result === 'show') {
        navigateRef.current(profilePath(profileName));
        startTour('options');
      }
    } catch {
      // the modal was dismissed or the form was invalid
    }
  }, [target, openModal, startTour]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(target.state('customCss'))
      .then((css) => {
        if (!cancelled) setCustomCss((css as string) || '');
      })
      .catch(() => undefined);
    const unsubscribe = target.addOptionsChangeCallback((newOptions) => {
      if (cancelled) return;
      optionsOldRef.current = deepClone(newOptions);
      setOptionsOldState(optionsOldRef.current);
      setOptions(deepClone(newOptions));
      void showFirstRun();
    });
    void Promise.resolve(target.refresh()).catch(() => undefined);
    return () => {
      cancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [target, setOptions, showFirstRun]);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!optionsDirty) return undefined;
      const msg = tr('options_optionsNotSaved', undefined, target);
      e.preventDefault();
      e.returnValue = msg;
      return msg;
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [optionsDirty, target]);

  const value: OptionsContextValue = {
    options,
    optionsOld,
    optionsDirty,
    setOption,
    updateOptions,
    applyOptions,
    revertOptions,
    resetOptions,
    exportScript,
    registerApplyGuard,
    checkFormValid,
    toast,
    showAlert,
    hideAlert,
    customCss,
    changeTheme,
    profileByName,
    navigate: (path: string) => navigateRef.current(path),
    isExperimental,
    pacProfilesUnsupported,
    activeModal,
    openModal,
    closeModal,
    dismissModal,
    applyOptionsConfirm,
    newProfile,
    cloneProfile,
    renameProfile,
    deleteProfile,
    replaceProfile,
    activeTour,
    startTour,
    stopTour,
  };

  return <OptionsContext.Provider value={value}>{children}</OptionsContext.Provider>;
};
