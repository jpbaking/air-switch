import React from 'react';
import {
  CheckCircle2,
  Globe,
  HardDriveDownload,
  Palette,
  Plus,
  Settings,
  Wrench,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { Button, ProfileIcon, SidebarLayout, Toast } from '../components/ui';
import { dispName, tr } from '../lib/i18n';
import { useOmegaTarget } from '../lib/omegaTarget';
import { OptionsProvider, profilePath, useOptions } from './OptionsContext';
import { filterProfiles } from './helpers';
import { useHashRoute, type Route } from './router';
import { ModalHost } from './modals/ModalHost';
import { GuidedTour } from './GuidedTour';
import { UiPage } from './pages/UiPage';
import { GeneralPage } from './pages/GeneralPage';
import { IoPage } from './pages/IoPage';
import { ThemePage } from './pages/ThemePage';
import { BuiltinPage } from './pages/BuiltinPage';
import { AboutPage } from './pages/AboutPage';
import { ProfilePage } from './pages/ProfilePage';

const NavLink: React.FC<{
  path: string;
  active: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  dataProfileType?: string;
}> = ({ path, active, icon, children, dataProfileType }) => (
  <a
    href={'#' + path}
    className={`as-nav-item ${active ? 'is-active' : ''}`.trim()}
    aria-current={active ? 'page' : undefined}
    data-profile-type={dataProfileType}
  >
    {icon}
    <span className="as-nav-item-label">{children}</span>
  </a>
);

function renderPage(route: Route): React.ReactNode {
  switch (route.name) {
    case 'ui':
      return <UiPage />;
    case 'general':
      return <GeneralPage />;
    case 'io':
      return <IoPage />;
    case 'theme':
      return <ThemePage />;
    case 'builtin':
      return <BuiltinPage />;
    case 'profile':
      return <ProfilePage key={route.profileName} name={route.profileName ?? ''} />;
    case 'about':
    default:
      return <AboutPage />;
  }
}

export const OptionsShell: React.FC = () => {
  const target = useOmegaTarget();
  const {
    options,
    optionsDirty,
    applyOptions,
    revertOptions,
    newProfile,
    checkFormValid,
    toast,
    hideAlert,
    isExperimental,
  } = useOptions();

  const route = useHashRoute({
    lastUrl: () => target.lastUrl(),
    canLeave: checkFormValid,
    onRouteChange: (r) => {
      target.lastUrl(r.path);
    },
  });

  if (!options) {
    return <div className="as-options-loading" aria-busy="true" />;
  }

  const profiles = filterProfiles(options, 'sorted');
  const isActive = (path: string) => route.path === path;

  const brand = (
    <a href="#/about" className="as-sidebar-brand-link" title={tr('about_title')}>
      <img className="as-sidebar-brand-logo" src="img/icons/omega-action.svg" alt="" />
      <span>AirSwitch</span>
      {isExperimental && (
        <sup className="as-badge as-badge-danger">{tr('options_experimental_badge')}</sup>
      )}
    </a>
  );

  const nav = (
    <>
      <div className="as-nav-section-title">{tr('options_navHeader_setting')}</div>
      <NavLink path="/ui" active={isActive('/ui')} icon={<Wrench size={15} />}>
        {tr('options_tab_ui')}
      </NavLink>
      <NavLink path="/general" active={isActive('/general')} icon={<Settings size={15} />}>
        {tr('options_tab_general')}
      </NavLink>
      <NavLink path="/io" active={isActive('/io')} icon={<HardDriveDownload size={15} />}>
        {tr('options_tab_importExport')}
      </NavLink>
      <NavLink path="/theme" active={isActive('/theme')} icon={<Palette size={15} />}>
        {tr('options_theme')}
      </NavLink>

      <div className="as-nav-divider" />
      <div className="as-nav-section-title">{tr('options_navHeader_profiles')}</div>
      <NavLink path="/builtin" active={isActive('/builtin')} icon={<Globe size={15} />}>
        {tr('options_builtin')}
      </NavLink>
      {profiles.map((profile) => {
        const path = profilePath(profile.name);
        return (
          <NavLink
            key={profile.name}
            path={path}
            active={route.name === 'profile' && route.profileName === profile.name}
            icon={<ProfileIcon profile={profile} options={options} />}
            dataProfileType={profile.profileType}
          >
            {dispName(profile)}
          </NavLink>
        );
      })}
      <button
        type="button"
        className="as-nav-item"
        data-tour="nav-new-profile"
        onClick={() => void newProfile()}
      >
        <Plus size={15} />
        <span className="as-nav-item-label">{tr('options_newProfile')}</span>
      </button>

      <div className="as-nav-divider" />
      <div className="as-nav-section-title">{tr('options_navHeader_actions')}</div>
      <Button
        variant={optionsDirty ? 'success' : 'default'}
        block
        onClick={() => void applyOptions()}
      >
        <CheckCircle2 size={15} /> {tr('options_apply')}
      </Button>
      <Button variant="danger-ghost" block disabled={!optionsDirty} onClick={revertOptions}>
        <XCircle size={15} /> {tr('options_discard')}
      </Button>
    </>
  );

  const footer = optionsDirty ? (
    <div className="as-dirty-indicator" role="status">
      <AlertCircle size={13} /> {tr('options_optionsNotSaved')}
    </div>
  ) : undefined;

  return (
    <>
      <SidebarLayout brand={brand} nav={nav} footer={footer}>
        {renderPage(route)}
      </SidebarLayout>
      <ModalHost />
      <GuidedTour />
      <Toast toast={toast} onDismiss={() => hideAlert(true)} />
    </>
  );
};

export interface OptionsAppProps {
  navigate?: (path: string) => void;
  alertTimeout?: number;
}

export const OptionsApp: React.FC<OptionsAppProps> = ({ navigate, alertTimeout }) => (
  <OptionsProvider navigate={navigate} alertTimeout={alertTimeout}>
    <OptionsShell />
  </OptionsProvider>
);

export default OptionsApp;
