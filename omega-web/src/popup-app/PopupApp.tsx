import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOmegaTarget } from '../lib/omegaTarget';
import { profileOrder } from '../lib/profiles';
import { applyCustomCss } from '../lib/theme';
import type { OmegaCondition, OmegaProfile, RequestInfo } from '../lib/types';
import {
  generateConditionSuggestion,
  generateDomainInfos,
  openNetworkInspector,
  profilesByNames,
  type ConditionSuggestion,
  type ProfileMap,
  type SuggestedConditionType,
} from './logic';
import { PopupMenuView } from './PopupMenuView';
import { AddRuleView, type AddRuleDraft } from './AddRuleView';
import { RequestInfoView } from './RequestInfoView';
import { ProxyNotControllableView } from './ProxyNotControllableView';

export type PopupView = 'menu' | 'addRule' | 'requestInfo';

export interface PopupAppProps {
  /** Defaults to `window.location.hash`. */
  hash?: string;
  closeWindow?: () => void;
  inspectNetwork?: () => void;
}

export interface PopupData {
  availableProfiles: ProfileMap;
  currentProfileName: string;
  currentProfile?: OmegaProfile;
  isSystemProfile: boolean;
  validResultProfiles: OmegaProfile[];
  externalProfile?: OmegaProfile | null;
  builtinProfiles: OmegaProfile[];
  customProfiles: OmegaProfile[];
  /** Result-profile choices for profiles that expose a default-profile dropdown. */
  defaultChoices: Record<string, OmegaProfile[]>;
}

export interface PageState {
  canAddRule: boolean;
  currentDomain?: string;
  subdomain?: string;
  tempRuleProfileName?: string;
  tempRuleCount?: number;
}

const defaultClose = () => {
  window.close();
  // Opened as a tab, the popup stays. Show the new state then.
  setTimeout(() => window.location.reload(), 300);
};

/** Options-page hash in the React router format (`#/profile/<name>`, `#/general`). */
export function optionsHash(path: string): string {
  return '#' + path;
}

function buildPopupData(
  available: ProfileMap,
  currentProfileName: string,
  isSystemProfile: boolean,
  validResultNames: string[] | undefined,
  externalProfile: OmegaProfile | null | undefined
): PopupData {
  const builtinProfiles: OmegaProfile[] = [];
  const customProfiles: OmegaProfile[] = [];
  const defaultChoices: Record<string, OmegaProfile[]> = {};
  for (const key of Object.keys(available)) {
    const profile = available[key];
    if (!profile?.name) continue;
    if (profile.builtin) {
      builtinProfiles.push(profile);
    } else if (profile.name[0] !== '_') {
      customProfiles.push(profile);
    }
    if (profile.validResultProfiles) {
      defaultChoices[profile.name] = profilesByNames(
        profile.validResultProfiles as unknown as string[],
        available
      );
    }
  }
  customProfiles.sort(profileOrder);
  return {
    availableProfiles: available,
    currentProfileName,
    currentProfile: available['+' + currentProfileName],
    isSystemProfile,
    validResultProfiles: profilesByNames(validResultNames, available),
    externalProfile,
    builtinProfiles,
    customProfiles,
    defaultChoices,
  };
}

export const PopupApp: React.FC<PopupAppProps> = ({
  hash = typeof window !== 'undefined' ? window.location.hash : '',
  closeWindow = defaultClose,
  inspectNetwork = openNetworkInspector,
}) => {
  const target = useOmegaTarget();
  const [loaded, setLoaded] = useState(false);
  const [proxyNotControllable, setProxyNotControllable] = useState<string | null>(null);
  const [data, setData] = useState<PopupData | null>(null);
  const [page, setPage] = useState<PageState>({ canAddRule: false });
  const [view, setView] = useState<PopupView>(hash === '#!requestInfo' ? 'requestInfo' : 'menu');
  const [nameExternalOpen, setNameExternalOpen] = useState(hash === '#!external');

  const [rule, setRule] = useState<AddRuleDraft | null>(null);
  const suggestionRef = useRef<ConditionSuggestion | null>(null);
  const subdomainLevelRef = useRef(0);

  const [requestInfo, setRequestInfo] = useState<RequestInfo | null>(null);
  const [requestInfoProvided, setRequestInfoProvided] = useState<boolean | null>(null);
  const [domainsForCondition, setDomainsForCondition] = useState<Record<string, boolean>>({});
  const [profileForDomains, setProfileForDomains] = useState<string | undefined>(undefined);
  const rawRequestInfoRef = useRef<RequestInfo | null>(null);
  const summaryDetailRef = useRef(false);

  const refreshOnProfileChangeRef = useRef(false);
  const preselectedRef = useRef('direct');
  const pageRef = useRef<PageState>(page);
  pageRef.current = page;

  const refresh = useCallback(() => {
    if (refreshOnProfileChangeRef.current) {
      return Promise.resolve(target.refreshActivePage()).then(() => closeWindow());
    }
    closeWindow();
    return Promise.resolve();
  }, [target, closeWindow]);

  const openOptions = useCallback(
    (hashArg?: string) => Promise.resolve(target.openOptions(hashArg)).then(() => closeWindow()),
    [target, closeWindow]
  );

  const prepareConditionForm = useCallback(() => {
    const p = pageRef.current;
    if (!p.currentDomain) return;
    const { suggestion, level } = generateConditionSuggestion(
      p.currentDomain,
      p.subdomain,
      subdomainLevelRef.current
    );
    subdomainLevelRef.current = level;
    suggestionRef.current = suggestion;
    setRule({
      condition: { conditionType: 'HostWildcardCondition', pattern: suggestion.HostWildcardCondition },
      profileName: preselectedRef.current,
    });
    setView('addRule');
  }, []);

  const applyRequestInfo = useCallback((info: RequestInfo, reset: boolean) => {
    rawRequestInfoRef.current = info;
    const domains = generateDomainInfos(info, summaryDetailRef.current);
    setRequestInfo({ ...info, domains });
    setRequestInfoProvided((prev) => (prev === null || reset ? domains.length > 0 : prev));
    setDomainsForCondition((prev) => {
      const next = reset ? {} : { ...prev };
      for (const d of domains) {
        if (next[d.domain] === undefined) next[d.domain] = true;
      }
      return next;
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve(target.state('customCss')).then((css) => {
      if (!cancelled) applyCustomCss((css as string) || '');
    });

    target.setRequestInfoCallback((info) => {
      if (cancelled) return;
      applyRequestInfo(info, false);
      setProfileForDomains((prev) => prev ?? preselectedRef.current);
    });

    const statePromise = Promise.resolve(
      target.state([
        'availableProfiles',
        'currentProfileName',
        'isSystemProfile',
        'validResultProfiles',
        'refreshOnProfileChange',
        'externalProfile',
        'showExternalProfile',
        'proxyNotControllable',
        'lastProfileNameForCondition',
      ])
    );
    const pagePromise = Promise.all([
      Promise.resolve(target.state('currentProfileCanAddRule')),
      Promise.resolve(target.getActivePageInfo()),
      Promise.resolve(target.getTempRules()),
    ]);

    statePromise.then(async (values) => {
      if (cancelled) return;
      const [
        availableProfiles,
        currentProfileName,
        isSystemProfile,
        validResultProfiles,
        refreshOnProfileChange,
        externalProfile,
        showExternalProfile,
        notControllable,
        lastProfileNameForCondition,
      ] = values as [
        ProfileMap | undefined,
        string | undefined,
        boolean | undefined,
        string[] | undefined,
        boolean | undefined,
        OmegaProfile | null | undefined,
        boolean | undefined,
        string | null | undefined,
        string | undefined,
      ];

      if (notControllable) {
        setProxyNotControllable(notControllable);
        setLoaded(true);
        return;
      }

      const popupData = buildPopupData(
        availableProfiles ?? {},
        currentProfileName ?? '',
        !!isSystemProfile,
        validResultProfiles,
        showExternalProfile === false ? null : externalProfile
      );
      refreshOnProfileChangeRef.current = !!refreshOnProfileChange;
      if (
        lastProfileNameForCondition &&
        popupData.validResultProfiles.some((p) => p.name === lastProfileNameForCondition)
      ) {
        preselectedRef.current = lastProfileNameForCondition;
      }
      setData(popupData);
      setLoaded(true);

      const [canAddRule, info, tempRules] = await pagePromise;
      if (cancelled) return;
      const nextPage: PageState = {
        canAddRule: !!canAddRule,
        tempRuleCount: Object.keys(tempRules ?? {}).length,
      };
      if (info) {
        nextPage.tempRuleProfileName = info.tempRuleProfileName;
        if (info.tempRuleProfileName) preselectedRef.current = info.tempRuleProfileName;
        nextPage.currentDomain = info.domain;
        nextPage.subdomain = info.subdomain as string | undefined;
      }
      pageRef.current = nextPage;
      setPage(nextPage);
      if (info && hash === '#!addRule') prepareConditionForm();
    });

    return () => {
      cancelled = true;
    };
  }, [target]);

  const returnToMenu = useCallback(() => setView('menu'), []);

  const applyProfile = useCallback(
    (profile: OmegaProfile) => {
      const next = (): Promise<unknown> | undefined => {
        if (profile.profileType === 'SwitchProfile') {
          return Promise.resolve(target.state('web.switchGuide')).then((switchGuide) => {
            if (switchGuide === 'showOnFirstUse') {
              return openOptions(optionsHash('/profile/' + encodeURIComponent(profile.name)));
            }
            return undefined;
          });
        }
        return undefined;
      };
      let apply: Promise<unknown> | undefined;
      if (!refreshOnProfileChangeRef.current) {
        target.applyProfileNoReply(profile.name);
        apply = next();
      } else {
        apply = Promise.resolve(target.applyProfile(profile.name))
          .then(() => target.refreshActivePage())
          .then(next);
      }
      if (apply) {
        apply.then(() => closeWindow());
      } else {
        closeWindow();
      }
    },
    [target, openOptions, closeWindow]
  );

  const addTempRule = useCallback(
    (domain: string, profileName: string) =>
      Promise.resolve(target.addTempRule(domain, profileName)).then(() => {
        target.state('lastProfileNameForCondition', profileName);
        return refresh();
      }),
    [target, refresh]
  );

  const clearTempRule = useCallback(
    (domain: string, profileName: string) =>
      Promise.resolve(target.addTempRule(domain, profileName, -1)).then(() => refresh()),
    [target, refresh]
  );

  const setDefaultProfile = useCallback(
    (profileName: string, defaultProfileName: string) =>
      Promise.resolve(target.setDefaultProfile(profileName, defaultProfileName)).then(() => refresh()),
    [target, refresh]
  );

  const addCondition = useCallback(
    (condition: OmegaCondition | OmegaCondition[], profileName: string) =>
      Promise.resolve(target.addCondition(condition, profileName)).then(() => {
        target.state('lastProfileNameForCondition', profileName);
        return refresh();
      }),
    [target, refresh]
  );

  const selectedDomains = useMemo(
    () => Object.keys(domainsForCondition).filter((d) => domainsForCondition[d]),
    [domainsForCondition]
  );

  const addConditionForDomains = useCallback(() => {
    const name = profileForDomains ?? preselectedRef.current;
    const conditions: OmegaCondition[] = selectedDomains.map((domain) => ({
      conditionType: 'HostWildcardCondition',
      pattern: domain,
    }));
    return addCondition(conditions, name);
  }, [selectedDomains, profileForDomains, addCondition]);

  const addTempConditionForDomains = useCallback(() => {
    const name = profileForDomains ?? preselectedRef.current;
    return Promise.all(
      selectedDomains.map((domain) => target.addTempRule(domain.substring(2), name, 1))
    ).then(() => {
      target.state('lastProfileNameForCondition', name);
      return refresh();
    });
  }, [selectedDomains, profileForDomains, target, refresh]);

  const toggleSummaryDetail = useCallback(() => {
    summaryDetailRef.current = !summaryDetailRef.current;
    const info = rawRequestInfoRef.current;
    if (info) applyRequestInfo(info, true);
  }, [applyRequestInfo]);

  const saveExternal = useCallback(
    (name: string) => {
      setNameExternalOpen(false);
      const external = data?.externalProfile;
      if (!name || !external) return Promise.resolve();
      return Promise.resolve(target.addProfile({ ...external, name }))
        .then(() => target.applyProfile(name))
        .then(() => refresh());
    },
    [data, target, refresh]
  );

  const changeConditionType = useCallback((type: string) => {
    const suggestion = suggestionRef.current;
    setRule((prev) =>
      prev
        ? {
            ...prev,
            condition: {
              ...prev.condition,
              conditionType: type,
              pattern: suggestion?.[type as SuggestedConditionType] ?? prev.condition.pattern,
            },
          }
        : prev
    );
  }, []);

  const toggleSubdomainLevel = useCallback(() => {
    const p = pageRef.current;
    if (!p.currentDomain) return;
    subdomainLevelRef.current += 1;
    const { suggestion, level } = generateConditionSuggestion(
      p.currentDomain,
      p.subdomain,
      subdomainLevelRef.current
    );
    subdomainLevelRef.current = level;
    suggestionRef.current = suggestion;
    setRule((prev) =>
      prev
        ? {
            ...prev,
            condition: {
              ...prev.condition,
              pattern: suggestion[prev.condition.conditionType as SuggestedConditionType] ?? '',
            },
          }
        : prev
    );
  }, []);

  if (!loaded) {
    return <div className="as-popup as-popup-loading" aria-busy="true" />;
  }

  if (proxyNotControllable) {
    return (
      <ProxyNotControllableView
        reason={proxyNotControllable}
        onCancel={closeWindow}
        onManage={() => {
          target.openManage();
          closeWindow();
        }}
        onLearnMore={() => openOptions(optionsHash('/general'))}
      />
    );
  }

  if (!data) return null;

  if (view === 'addRule' && rule) {
    return (
      <AddRuleView
        data={data}
        rule={rule}
        onChangeType={changeConditionType}
        onChangePattern={(pattern) =>
          setRule((prev) => (prev ? { ...prev, condition: { ...prev.condition, pattern } } : prev))
        }
        onChangeProfile={(profileName) => setRule((prev) => (prev ? { ...prev, profileName } : prev))}
        onToggleSubdomain={toggleSubdomainLevel}
        onHelp={() =>
          openOptions(optionsHash('/profile/' + encodeURIComponent(data.currentProfileName)))
        }
        onCancel={returnToMenu}
        onSubmit={() => addCondition(rule.condition, rule.profileName)}
      />
    );
  }

  if (view === 'requestInfo') {
    return (
      <RequestInfoView
        data={data}
        canAddRule={page.canAddRule}
        requestInfo={requestInfo}
        domainsForCondition={domainsForCondition}
        onToggleDomain={(domain, checked) =>
          setDomainsForCondition((prev) => ({ ...prev, [domain]: checked }))
        }
        profileForDomains={profileForDomains ?? preselectedRef.current}
        onChangeProfile={setProfileForDomains}
        onToggleSummaryDetail={toggleSummaryDetail}
        onInspectNetwork={inspectNetwork}
        onCancel={returnToMenu}
        onAddTempCondition={addTempConditionForDomains}
        onAddCondition={addConditionForDomains}
        onConfigureMonitor={() => openOptions(optionsHash('/general'))}
      />
    );
  }

  return (
    <PopupMenuView
      data={data}
      page={page}
      requestInfo={requestInfo}
      requestInfoProvided={!!requestInfoProvided}
      nameExternalOpen={nameExternalOpen}
      onOpenNameExternal={() => setNameExternalOpen(true)}
      onSaveExternal={saveExternal}
      onApplyProfile={applyProfile}
      onSetDefaultProfile={setDefaultProfile}
      onAddRule={prepareConditionForm}
      onAddTempRule={addTempRule}
      onClearTempRule={clearTempRule}
      onOpenTempRules={() => Promise.resolve(target.openTempRules()).then(() => closeWindow())}
      onShowRequestInfo={() => setView('requestInfo')}
      onOpenOptions={() => openOptions()}
    />
  );
};
