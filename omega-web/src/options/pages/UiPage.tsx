import React from 'react';
import { ArrowDown, ArrowUp, Keyboard, Minus, Plus } from 'lucide-react';
import { Button, Card, ProfileIcon, ProfileSelect, Toggle } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import { useOmegaTarget } from '../../lib/omegaTarget';
import { useOptions } from '../OptionsContext';
import { filterProfiles } from '../helpers';
import { PageHeader, rowStyle, stackStyle } from './PageHeader';

const MISC_TOGGLES: Array<[string, string]> = [
  ['-confirmDeletion', 'options_confirmDeletion'],
  ['-refreshOnProfileChange', 'options_refreshOnProfileChange'],
  ['-showInspectMenu', 'options_showInspectMenu'],
  ['-addConditionsToBottom', 'options_addConditionsToBottom'],
  ['-showResultProfileOnActionBadgeText', 'options_showResultProfileOnActionBadgeText'],
];

const listStyle: React.CSSProperties = {
  listStyle: 'none',
  margin: 0,
  padding: 0,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
};

const itemStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 8,
  padding: '4px 8px',
  border: '1px solid var(--as-border)',
  borderRadius: 'var(--as-radius-sm)',
};

export const QuickSwitchEditor: React.FC = () => {
  const { options, updateOptions, profileByName } = useOptions();
  if (!options) return null;
  const cycled: string[] = Array.isArray(options['-quickSwitchProfiles'])
    ? (options['-quickSwitchProfiles'] as string[])
    : [];
  const notCycled = filterProfiles(options, 'all')
    .map((p) => p.name)
    .filter((name) => cycled.indexOf(name) < 0);

  const mutate = (fn: (list: string[]) => void) =>
    updateOptions((draft) => {
      const list = Array.isArray(draft['-quickSwitchProfiles'])
        ? (draft['-quickSwitchProfiles'] as string[])
        : [];
      fn(list);
      draft['-quickSwitchProfiles'] = list;
    });

  const move = (index: number, delta: number) =>
    mutate((list) => {
      const to = index + delta;
      if (to < 0 || to >= list.length) return;
      const [item] = list.splice(index, 1);
      list.splice(to, 0, item);
    });

  const renderName = (name: string) => {
    const profile = profileByName(name);
    return (
      <span className="as-profile-inline">
        <ProfileIcon profile={profile} options={options} />
        <span>{dispName(profile ?? name)}</span>
      </span>
    );
  };

  return (
    <div id="quick-switch-settings" style={stackStyle}>
      <div>
        <h4 className="as-label">{tr('options_cycledProfiles')}</h4>
        <p className="as-help">{tr('options_cycledProfilesHelp')}</p>
        {cycled.length < 2 && (
          <p className="as-help" role="alert" style={{ color: 'var(--as-danger)' }}>
            {tr('options_cycledProfilesTooFew')}
          </p>
        )}
      </div>
      <ul style={listStyle} aria-label={tr('options_cycledProfiles')} data-testid="cycled-profiles">
        {cycled.map((name, i) => (
          <li key={name} style={itemStyle}>
            {renderName(name)}
            <span style={rowStyle}>
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Move ${name} up`}
                disabled={i === 0}
                onClick={() => move(i, -1)}
              >
                <ArrowUp size={14} />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Move ${name} down`}
                disabled={i === cycled.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown size={14} />
              </Button>
              <Button
                size="sm"
                variant="danger-ghost"
                iconOnly
                aria-label={`Remove ${name} from quick switch`}
                onClick={() => mutate((list) => list.splice(list.indexOf(name), 1))}
              >
                <Minus size={14} />
              </Button>
            </span>
          </li>
        ))}
      </ul>
      <h4 className="as-label">{tr('options_notCycledProfiles')}</h4>
      <ul style={listStyle} aria-label={tr('options_notCycledProfiles')} data-testid="not-cycled-profiles">
        {notCycled.map((name) => (
          <li key={name} style={itemStyle}>
            {renderName(name)}
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label={`Add ${name} to quick switch`}
              onClick={() => mutate((list) => list.push(name))}
            >
              <Plus size={14} />
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const UiPage: React.FC = () => {
  const target = useOmegaTarget();
  const { options, setOption } = useOptions();
  if (!options) return null;

  return (
    <>
      <PageHeader title={tr('options_tab_ui')} />

      <Card title={tr('options_group_miscOptions')}>
        <div style={stackStyle}>
          {MISC_TOGGLES.map(([key, label]) => (
            <Toggle
              key={key}
              label={tr(label)}
              checked={!!options[key]}
              onChange={(checked) => setOption(key, checked)}
            />
          ))}
        </div>
      </Card>

      <Card title={tr('options_group_keyboardShortcut')}>
        <div style={stackStyle}>
          <div style={rowStyle}>
            <Button onClick={() => target.openShortcutConfig()}>
              <Keyboard size={15} /> {tr('options_menuShortcutConfigure')}
            </Button>
            <span className="as-help">{tr('options_menuShortcutHelp')}</span>
          </div>
          <p className="as-help">{tr('options_menuShortcutMore')}</p>
          <p className="as-help">{tr('options_profileShortcutsHelp')}</p>
        </div>
      </Card>

      <Card title={tr('options_group_switchOptions')}>
        <div style={stackStyle}>
          <div style={rowStyle}>
            <span className="as-label">{tr('options_startupProfile')}</span>
            <ProfileSelect
              profiles={filterProfiles(options, 'all')}
              value={(options['-startupProfileName'] as string) || ''}
              onChange={(name) => setOption('-startupProfileName', name)}
              options={options}
              defaultText={tr('options_startupProfile_none')}
              ariaLabel={tr('options_startupProfile')}
            />
          </div>
          <Toggle
            label={tr('options_showConditionTypesAdvanced')}
            description={tr('options_showConditionTypesAdvancedHelp')}
            checked={Number(options['-showConditionTypes'] ?? 0) > 0}
            onChange={(checked) => setOption('-showConditionTypes', checked ? 1 : 0)}
          />
          <Toggle
            label={tr('options_quickSwitch')}
            checked={!!options['-enableQuickSwitch']}
            onChange={(checked) => setOption('-enableQuickSwitch', checked)}
          />
          {!!options['-enableQuickSwitch'] && <QuickSwitchEditor />}
        </div>
      </Card>
    </>
  );
};
