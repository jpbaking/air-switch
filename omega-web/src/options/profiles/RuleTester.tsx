import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import { Card, InputWithClear, ProfileIcon } from '../../components/ui';
import { dispName, tr } from '../../lib/i18n';
import { useOmegaTarget } from '../../lib/omegaTarget';
import type { OmegaOptions } from '../../lib/types';
import { profileByName } from '../helpers';
import { parseTestUrl, traceUrl, type TraceStep } from './traceUrl';

export interface RuleTesterProps {
  profileName: string;
  options: OmegaOptions;
  /** Called with the rule of this profile that the address matches. */
  onMatch: (ruleIndex: number | undefined) => void;
}

const stepText = ({ ruleIndex, condition }: TraceStep) => {
  if (ruleIndex !== undefined) return tr('options_testerRule', [String(ruleIndex + 1), condition ?? '']);
  return condition ?? '';
};

export const RuleTester: React.FC<RuleTesterProps> = ({ profileName, options, onMatch }) => {
  const target = useOmegaTarget();
  const [input, setInput] = useState('');
  const [seesFullUrl, setSeesFullUrl] = useState(false);
  useEffect(() => {
    void Promise.resolve(target.state('proxyImplFeatures'))
      .then((features) => setSeesFullUrl(Array.isArray(features) && features.includes('fullUrl')))
      .catch(() => undefined);
  }, [target]);

  const invalid = !!input.trim() && !parseTestUrl(input);
  const trace = useMemo(
    () => traceUrl(input, profileName, options, seesFullUrl),
    [input, profileName, options, seesFullUrl]
  );
  const matched = trace?.steps[0]?.ruleIndex;
  useEffect(() => onMatch(matched), [onMatch, matched]);

  const chip = (name: string) => {
    const profile = profileByName(name, options);
    return (
      <span className="as-profile-inline">
        {profile && <ProfileIcon profile={profile} options={options} />}
        <span>{dispName(profile ?? name)}</span>
      </span>
    );
  };

  return (
    <Card title={tr('options_group_tester')}>
      <InputWithClear
        type="text"
        spellCheck={false}
        aria-label={tr('options_testerUrl')}
        aria-invalid={invalid}
        placeholder="https://www.example.com/"
        invalid={invalid}
        value={input}
        onChange={setInput}
      />
      <div aria-live="polite">
        {!input.trim() && <p className="as-help as-tester-note">{tr('options_testerHelp')}</p>}
        {invalid && <p className="as-help as-tester-note">{tr('options_testerInvalid')}</p>}
        {trace && (
          <>
            <ol className="as-tester-steps" data-testid="tester-steps">
              {trace.steps.map((step, i) => (
                <li key={i}>
                  {chip(step.profileName)}
                  {stepText(step) && <span className="as-help">{stepText(step)}</span>}
                  <ArrowRight size={14} aria-hidden="true" />
                </li>
              ))}
              <li>
                <strong className="as-mono" data-testid="tester-result">
                  {trace.result === 'DIRECT'
                    ? tr('options_testerDirect')
                    : trace.result ?? tr('options_testerPac')}
                </strong>
              </li>
            </ol>
            {trace.pathHidden && (
              <p className="as-help as-tester-note">
                <Info size={12} /> {tr('options_testerPathHidden', [trace.url])}
              </p>
            )}
          </>
        )}
      </div>
    </Card>
  );
};
