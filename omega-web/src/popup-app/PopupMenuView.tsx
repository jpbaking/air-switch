import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, ChevronDown, Filter, List, Plus, Settings, X } from 'lucide-react';
import { ProfileIcon } from '../components/ui';
import { dispName, tr } from '../lib/i18n';
import type { OmegaProfile, RequestInfo } from '../lib/types';
import { getProfileTitle, SHORTCUT_HELP_KEYS, shortcutForKey } from './logic';
import type { PageState, PopupData } from './PopupApp';

export interface PopupMenuViewProps {
  data: PopupData;
  page: PageState;
  requestInfo: RequestInfo | null;
  requestInfoProvided: boolean;
  nameExternalOpen: boolean;
  onOpenNameExternal: () => void;
  onSaveExternal: (name: string) => void;
  onApplyProfile: (profile: OmegaProfile) => void;
  onSetDefaultProfile: (profileName: string, defaultProfileName: string) => void;
  onAddRule: () => void;
  onAddTempRule: (domain: string, profileName: string) => void;
  onClearTempRule: (domain: string, profileName: string) => void;
  onOpenTempRules: () => void;
  onShowRequestInfo: () => void;
  onOpenOptions: () => void;
}

export function isExternalNameValid(name: string, data: PopupData): boolean {
  if (!name) return true;
  if (data.availableProfiles['+' + name]) return false;
  return name[0] !== '_';
}

const ShortcutHint: React.FC<{ show: boolean; hint?: string }> = ({ show, hint }) =>
  show && hint ? <span className="as-shortcut-help">{hint}</span> : null;

export const PopupMenuView: React.FC<PopupMenuViewProps> = ({
  data,
  page,
  requestInfo,
  requestInfoProvided,
  nameExternalOpen,
  onOpenNameExternal,
  onSaveExternal,
  onApplyProfile,
  onSetDefaultProfile,
  onAddRule,
  onAddTempRule,
  onClearTempRule,
  onOpenTempRules,
  onShowRequestInfo,
  onOpenOptions,
}) => {
  const navRef = useRef<HTMLUListElement>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [openDefaultMenu, setOpenDefaultMenu] = useState<string | null>(null);
  const [tempMenuOpen, setTempMenuOpen] = useState(false);
  const [externalName, setExternalName] = useState(data.externalProfile?.name ?? '');
  const externalValid = isExternalNameValid(externalName, data);

  const { availableProfiles, currentProfileName, isSystemProfile, validResultProfiles } = data;
  const isActive = (name: string) =>
    isSystemProfile ? name === 'system' : currentProfileName === name;
  const isEffective = (name: string) => isSystemProfile && currentProfileName === name;

  useEffect(() => {
    if (nameExternalOpen) return; // The name field has the focus.
    navRef.current?.querySelector<HTMLElement>('[data-nav].is-active')?.focus();
    // Only when the popup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // After a menu was opened with the keyboard, move into it.
  const enterMenuRef = useRef(false);
  useEffect(() => {
    if (!enterMenuRef.current) return;
    enterMenuRef.current = false;
    navRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [openDefaultMenu, tempMenuOpen]);

  const customProfilesRef = useRef(data.customProfiles);
  customProfilesRef.current = data.customProfiles;
  const applyRef = useRef(onApplyProfile);
  applyRef.current = onApplyProfile;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const handler = shortcutForKey(e.key);
      if (!handler) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      const nav = navRef.current;
      if (!nav) return;
      e.preventDefault();
      switch (handler.kind) {
        case 'help':
          setShowHelp(true);
          break;
        case 'shortcut':
          nav.querySelector<HTMLElement>(`[data-shortcut="${handler.name}"]`)?.click();
          break;
        case 'profile': {
          const profile = customProfilesRef.current[handler.index];
          if (profile) applyRef.current(profile);
          break;
        }
        case 'move': {
          const items = Array.from(nav.querySelectorAll<HTMLElement>('[data-nav]'));
          let i = el ? items.indexOf(el.closest('[data-nav]') as HTMLElement) : -1;
          if (i === -1) i = items.findIndex((item) => item.classList.contains('is-active'));
          const next = i + handler.dir;
          if (next >= 0) items[next]?.focus();
          break;
        }
        case 'menu': {
          const item = el?.closest('.popup-menu-nav > li');
          const toggle = item?.querySelector<HTMLElement>('[aria-expanded]');
          if (!item || !toggle) break;
          const isOpen = toggle.getAttribute('aria-expanded') === 'true';
          if (handler.open && isOpen) {
            item.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
          } else if (handler.open) {
            enterMenuRef.current = true;
            toggle.click();
          } else if (isOpen) {
            toggle.click();
            item.querySelector<HTMLElement>('[data-nav]')?.focus();
          }
          break;
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const itemClass = (name: string, extra = '') =>
    ['as-popup-item', isActive(name) ? 'is-active' : '', isEffective(name) ? 'is-effective' : '', extra]
      .filter(Boolean)
      .join(' ');

  const profileGlyph = (profile: OmegaProfile, normal = false) =>
    !normal && isEffective(profile.name) ? (
      <span className="as-popup-item-icon" aria-label="effective">
        <Check size={15} />
      </span>
    ) : (
      <ProfileIcon profile={profile} options={availableProfiles} />
    );

  const external = data.externalProfile;
  const showExternal = !requestInfoProvided && !!external;
  const hasDomainActions = !!page.currentDomain && validResultProfiles.length > 0;
  const tempRuleChoices = validResultProfiles.filter(
    (p) =>
      !!page.tempRuleProfileName ||
      validResultProfiles.length === 1 ||
      p.name !== currentProfileName
  );

  return (
    <nav className="as-popup" aria-label={tr('popup_title')}>
      <ul className="as-popup-list popup-menu-nav" ref={navRef}>
        {data.builtinProfiles.map((profile) => (
          <li key={profile.name} className="profile">
            <button
              type="button"
              data-nav
              data-shortcut={'+' + profile.name}
              className={itemClass(profile.name)}
              title={getProfileTitle(profile, availableProfiles)}
              onClick={() => onApplyProfile(profile)}
            >
              {profileGlyph(profile)}
              <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS['+' + profile.name]} />
              <span className="as-popup-item-label">{dispName(profile)}</span>
            </button>
          </li>
        ))}

        {showExternal && external && (
          <li className="profile external-profile">
            {nameExternalOpen ? (
              <form
                className="as-popup-external-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (externalValid) onSaveExternal(externalName);
                }}
              >
                <ProfileIcon profile={external} options={availableProfiles} />
                <input
                  className={`as-input ${externalValid ? '' : 'is-invalid'}`.trim()}
                  value={externalName}
                  placeholder={tr('popup_externalProfileName')}
                  aria-label={tr('popup_externalProfileName')}
                  aria-invalid={!externalValid}
                  autoFocus
                  onChange={(e) => setExternalName(e.target.value)}
                  onBlur={() => {
                    if (externalValid) onSaveExternal(externalName);
                  }}
                />
              </form>
            ) : (
              <button
                type="button"
                data-nav
                data-shortcut="external"
                className={itemClass('')}
                title={getProfileTitle(external, availableProfiles)}
                onClick={onOpenNameExternal}
              >
                {profileGlyph(external, true)}
                <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS.external} />
                <span className="as-popup-item-label">{tr('popup_externalProfile')}</span>
              </button>
            )}
          </li>
        )}

        {requestInfoProvided && (
          <li className="request-info">
            <button
              type="button"
              data-nav
              data-shortcut="requestInfo"
              className="as-popup-item is-warning"
              onClick={onShowRequestInfo}
            >
              <span className="as-popup-item-icon">
                <AlertTriangle size={15} />
              </span>
              <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS.requestInfo} />
              <span className="as-popup-item-label">
                {tr('popup_requestErrorCount', [requestInfo?.errorCount ?? 0])}
              </span>
            </button>
          </li>
        )}

        <li className="as-popup-divider" role="separator" />

        {data.customProfiles.map((profile, index) => {
          const choices = data.defaultChoices[profile.name];
          const hint = showHelp && index <= 8 ? String(index + 1) : undefined;
          const title = getProfileTitle(profile, availableProfiles);
          if (!choices) {
            return (
              <li key={profile.name} className="profile custom-profile">
                <button
                  type="button"
                  data-nav
                  className={itemClass(profile.name)}
                  title={title}
                  onClick={() => onApplyProfile(profile)}
                >
                  {profileGlyph(profile)}
                  <ShortcutHint show={!!hint} hint={hint} />
                  <span className="as-popup-item-label">{dispName(profile)}</span>
                  {profile.defaultProfileName && (
                    <span className="as-popup-item-meta">[{dispName(profile.defaultProfileName)}]</span>
                  )}
                </button>
              </li>
            );
          }
          const menuOpen = openDefaultMenu === profile.name;
          return (
            <li key={profile.name} className="profile custom-profile">
              <div className="as-popup-split">
                <button
                  type="button"
                  data-nav
                  className={itemClass(profile.name, 'profile-with-default-edit')}
                  title={title}
                  onClick={() => onApplyProfile(profile)}
                >
                  {profileGlyph(profile)}
                  <ShortcutHint show={!!hint} hint={hint} />
                  <span className="as-popup-item-label">{dispName(profile)}</span>
                  <span className="as-popup-item-meta">
                    [{dispName(profile.defaultProfileName ?? '')}]
                  </span>
                </button>
                <button
                  type="button"
                  className="as-popup-split-toggle"
                  aria-label={`${dispName(profile)}: ${tr('options_resultProfile')}`}
                  aria-expanded={menuOpen}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenDefaultMenu(menuOpen ? null : profile.name);
                  }}
                >
                  <ChevronDown size={14} />
                </button>
              </div>
              {menuOpen && (
                <ul className="as-popup-submenu" role="menu">
                  {choices.map((p) => (
                    <li key={p.name} role="none">
                      <button
                        type="button"
                        role="menuitem"
                        data-nav
                        className={`as-popup-item ${p.name === profile.defaultProfileName ? 'is-active' : ''}`.trim()}
                        title={title}
                        onClick={() => onSetDefaultProfile(profile.name, p.name)}
                      >
                        <ProfileIcon profile={p} options={availableProfiles} />
                        <span className="as-popup-item-label">{dispName(p)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}

        {hasDomainActions && <li className="as-popup-divider" role="separator" />}

        {page.canAddRule && !!page.currentDomain && (
          <li>
            <button
              type="button"
              data-nav
              data-shortcut="addRule"
              className="as-popup-item"
              onClick={onAddRule}
            >
              <span className="as-popup-item-icon">
                <Plus size={15} />
              </span>
              <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS.addRule} />
              <span className="as-popup-item-label">{tr('popup_addCondition')}</span>
            </button>
          </li>
        )}

        {hasDomainActions && (
          <li>
            <button
              type="button"
              data-nav
              data-shortcut="tempRule"
              className={`as-popup-item ${page.tempRuleProfileName ? 'is-temp-active' : ''}`.trim()}
              aria-expanded={tempMenuOpen}
              onClick={() => setTempMenuOpen((v) => !v)}
            >
              <span className="as-popup-item-icon">
                <Filter size={15} />
              </span>
              <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS.tempRule} />
              <span className="as-popup-item-label current-domain">{page.currentDomain}</span>
              <ChevronDown size={14} />
            </button>
            {tempMenuOpen && (
              <ul className="as-popup-submenu" role="menu">
                {tempRuleChoices.map((p) => (
                  <li key={p.name} role="none">
                    <button
                      type="button"
                      role="menuitem"
                      data-nav
                      className={`as-popup-item ${p.name === page.tempRuleProfileName ? 'is-active' : ''}`.trim()}
                      title={getProfileTitle(p, availableProfiles)}
                      onClick={() => {
                        setTempMenuOpen(false);
                        onAddTempRule(page.currentDomain!, p.name);
                      }}
                    >
                      <ProfileIcon profile={p} options={availableProfiles} />
                      <span className="as-popup-item-label">{dispName(p)}</span>
                    </button>
                  </li>
                ))}
                {page.tempRuleProfileName && (
                  <li role="none">
                    <button
                      type="button"
                      role="menuitem"
                      data-nav
                      className="as-popup-item"
                      onClick={() => onClearTempRule(page.currentDomain!, page.tempRuleProfileName!)}
                    >
                      <span className="as-popup-item-icon">
                        <X size={15} />
                      </span>
                      <span className="as-popup-item-label">{tr('popup_clearTempRule')}</span>
                    </button>
                  </li>
                )}
              </ul>
            )}
          </li>
        )}

        <li className="as-popup-divider" role="separator" />

        {!!page.tempRuleCount && (
          <li>
            <button type="button" data-nav className="as-popup-item" onClick={onOpenTempRules}>
              <span className="as-popup-item-icon">
                <List size={15} />
              </span>
              <span className="as-popup-item-label">
                {tr('popup_tempRules')} ({page.tempRuleCount})
              </span>
            </button>
          </li>
        )}

        <li>
          <button
            type="button"
            data-nav
            data-shortcut="option"
            className="as-popup-item"
            onClick={onOpenOptions}
          >
            <span className="as-popup-item-icon">
              <Settings size={15} />
            </span>
            <ShortcutHint show={showHelp} hint={SHORTCUT_HELP_KEYS.option} />
            <span className="as-popup-item-label">{tr('popup_showOptions')}</span>
          </button>
        </li>
      </ul>
    </nav>
  );
};
