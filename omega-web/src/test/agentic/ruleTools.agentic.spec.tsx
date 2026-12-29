import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { OmegaPacGlobal } from '../../lib/pac';
import type { OmegaCondition, OmegaOptions, OmegaRule, SwitchProfile } from '../../lib/types';
import { findHiddenRules } from '../../options/profiles/hiddenRules';
import { advancedConditionTypes } from '../../options/profiles/SwitchRuleRow';
import { parseTestUrl, traceUrl } from '../../options/profiles/traceUrl';
import { baseOptions, makeTarget, renderOptions, setHash } from '../options/utils';

vi.mock('file-saver', () => ({ saveAs: vi.fn() }));

const nodeModuleId = 'node:module';
const { createRequire } = (await import(/* @vite-ignore */ nodeModuleId)) as {
  createRequire: (url: string) => (id: string) => unknown;
};
const require = createRequire(import.meta.url);
const pac = require('omega-pac/omega_pac.min.js') as OmegaPacGlobal;
// What the PAC scripts of the shipped bundle answer, kept by tests/bundle.
const golden = require('../../../../tests/bundle/golden.json') as {
  pac: Record<string, Record<string, string>>;
};
const fixture = require('../../../../tests/bundle/fixture.mjs') as { options: OmegaOptions };

beforeEach(() => {
  localStorage.clear();
  window.OmegaPac = pac;
});
afterEach(() => {
  vi.useRealTimers();
  delete window.OmegaTargetWeb;
  delete window.OmegaPac;
  setHash('');
});

const host = (pattern: string): OmegaCondition => ({ conditionType: 'HostWildcardCondition', pattern });
const ip = (address: string, prefixLength: number): OmegaCondition => ({
  conditionType: 'IpCondition', ip: address, prefixLength,
});
const rulesFor = (...conditions: OmegaCondition[]): OmegaRule[] =>
  conditions.map((condition) => ({ condition, profileName: 'work' }));
const hiddenIn = (...conditions: OmegaCondition[]) =>
  Object.fromEntries(findHiddenRules(rulesFor(...conditions)));

// Changing the type of a rule keeps the values of the old type and has none for the new one.
const complete: OmegaCondition[] = [
  host('a.test'), ip('10.0.0.0', 8),
  { conditionType: 'HostLevelsCondition', minValue: 1, maxValue: 2 },
  { conditionType: 'WeekdayCondition', startDay: 1, endDay: 5 },
  { conditionType: 'TimeCondition', startHour: 1, endHour: 5 },
];
const typeNames = advancedConditionTypes.flatMap((group) => group.types);
const unfinished = [ip('10.0', 8), ip('', 32), ip('10.0.0.0', 99)].concat(complete.flatMap((condition) =>
  typeNames
    .filter((name) => !(name in { [condition.conditionType]: 1 }))
    .filter((name) => !(condition.pattern && !/Ip|Levels|Weekday|Time/.test(name)))
    .map((conditionType) => ({ ...condition, conditionType }))
));

describe('traceUrl', () => {
  it('agrees with the PAC script for every profile and URL of the bundle tests', () => {
    vi.useFakeTimers({ now: new Date(2026, 2, 4, 10, 30) }); // As in tests/bundle/harness.mjs.
    let compared = 0;
    for (const [name, answers] of Object.entries(golden.pac)) {
      for (const [url, answer] of Object.entries(answers)) {
        const trace = traceUrl(url, name, fixture.options, true)!;
        if (trace.result === undefined) {
          const last = trace.steps.at(-1);
          expect(name === 'pac' || !!last, `${name} ${url}`).toBe(true);
        } else {
          expect(trace.result, `${name} ${url}`).toBe(answer);
          compared += 1;
        }
      }
    }
    expect(compared).toBeGreaterThan(900);
  });

  it('hides the path of encrypted addresses, as Chromium does', () => {
    const options = fixture.options;
    const full = traceUrl('https://re.test/b22', 'c_urlRegex', options, true)!;
    expect(full).toMatchObject({ pathHidden: false, result: 'PROXY alpha.proxy.test:3128' });
    const hidden = traceUrl('https://re.test/b22', 'c_urlRegex', options, false)!;
    expect(hidden).toMatchObject({ pathHidden: true, url: 'https://re.test/', result: 'DIRECT' });
    expect(traceUrl('http://re.test/a1', 'c_urlRegex', options, false)!.pathHidden).toBe(false);
    expect(traceUrl('https://re.test/', 'c_urlRegex', options, false)!.pathHidden).toBe(false);
  });

  it('names the rule and every profile on the way', () => {
    const trace = traceUrl('http://192.168.1.77/', 'mixed', fixture.options, false)!;
    expect(trace.steps).toEqual([
      { profileName: 'mixed', ruleIndex: 5, condition: 'Ip: 192.168.1.0/24' },
      { profileName: 'beta' },
    ]);
  });

  it('skips a rule whose value is missing', () => {
    const options = structuredClone(fixture.options);
    const profile = options['+c_urlRegex'] as SwitchProfile;
    profile.rules = rulesFor(...unfinished, host('a.test'));
    profile.rules.at(-1)!.profileName = 'direct';
    for (const url of ['http://a.test/', 'https://10.1.2.3/x', 'http://[::1]/']) {
      const [step] = traceUrl(url, 'c_urlRegex', options, true)!.steps;
      expect(step.ruleIndex, url).toBe(url.includes('a.test') ? unfinished.length : undefined);
    }
  });

  it('stops at profiles that refer to each other', () => {
    const loop = (name: string, to: string) => ({
      name, profileType: 'SwitchProfile', defaultProfileName: to, rules: [],
    });
    const options = { '+a': loop('a', 'b'), '+b': loop('b', 'a') } as unknown as OmegaOptions;
    expect(traceUrl('a.com', 'a', options, false)!.steps).toHaveLength(2);
  });

  it('accepts bare hosts and refuses what is not a web address', () => {
    expect(parseTestUrl(' example.com/x ')?.href).toBe('https://example.com/x');
    expect(parseTestUrl('[::1]:80')?.hostname).toBe('[::1]');
    expect(parseTestUrl('WSS://a.com')?.protocol).toBe('wss:');
    for (const text of ['', ' ', 'http://', 'about:blank', 'file:///etc', 'chrome://x', 'a b']) {
      expect(parseTestUrl(text), text).toBeUndefined();
    }
  });
});

describe('findHiddenRules', () => {
  it('finds equal conditions, but not unfinished or disabled ones', () => {
    const regex = { conditionType: 'HostRegexCondition', pattern: '^a$' };
    expect(hiddenIn(regex, host('b.com'), regex)).toEqual({ 2: 0 });
    expect(hiddenIn(host(''), host(''))).toEqual({});
    expect(hiddenIn({ conditionType: 'IpCondition' }, { conditionType: 'IpCondition' })).toEqual({});
    const off = { conditionType: 'FalseCondition', pattern: '*' };
    expect(hiddenIn(off, off, host('a.com'))).toEqual({});
  });

  it('says nothing about a rule whose type was just changed', () => {
    expect(unfinished.length).toBeGreaterThan(30);
    expect(hiddenIn(...unfinished, ...unfinished)).toEqual({});
  });

  it('ignores the pattern a rule had before its type was changed', () => {
    const changed = { ...ip('10.0.0.0', 8), pattern: '' };
    expect(hiddenIn(changed, ip('10.1.0.0', 16))).toEqual({ 1: 0 });
    expect(hiddenIn(host('undefined.com'), host('undefined.com'))).toEqual({ 1: 0 });
  });

  it('finds what a domain or an IP range includes', () => {
    expect(hiddenIn(host('*.a.com'), host('www.a.com'), host('a.com'), host('xa.com'))).toEqual({ 1: 0, 2: 0 });
    expect(hiddenIn(host('**.a.com'), host('*.a.com'), host('b.a.com'))).toEqual({ 2: 0 });
    expect(hiddenIn(host('.a.com'), host('*.b.a.com|c.a.com'), host('d.a.com|e.com'))).toEqual({ 1: 0 });
    expect(hiddenIn(ip('10.0.0.0', 8), ip('10.1.0.0', 16), ip('11.0.0.0', 8))).toEqual({ 1: 0 });
    expect(hiddenIn(ip('10.1.0.0', 16), ip('10.0.0.0', 8))).toEqual({});
    expect(hiddenIn(ip('fc00::', 7), ip('fd00::1', 128), ip('10.0.0.1', 32))).toEqual({ 1: 0 });
  });

  it('finds everything after a rule that matches all', () => {
    for (const all of [host('*'), host('a|**'), { conditionType: 'TrueCondition' }]) {
      expect(hiddenIn(host('a.com'), all, ip('10.0.0.0', 8), host('b.com'))).toEqual({ 2: 1, 3: 1 });
    }
  });

  it('never blames a rule that could still match', () => {
    const patterns = [
      '*', 'a.com', '*.a.com', '**.a.com', '.a.com', 'b.a.com', '*.b.a.com', '**.b.a.com', '*a.com', 'xa.com',
      '*.com', 'a.*', '*.a.*', '?.a.com', '*.?a.com', 'a.com|c.com', '*.a.com|*.c.com', '*b*', 'com', '*.',
    ];
    const hosts = [
      'a.com', 'b.a.com', 'c.b.a.com', 'd.c.b.a.com', 'xa.com', 'b.xa.com', 'c.com', 'x.c.com', 'com', 'a.org',
      'b.a.org', 'b', 'localhost', 'x.com', 'a.com.org', 'ab.a.com',
    ].map((name) => pac.Conditions.requestFromUrl(`http://${name}/`));
    const { match } = pac.Conditions as unknown as { match(c: OmegaCondition, request: unknown): boolean };
    let warnings = 0;
    for (const first of patterns) {
      for (const second of patterns) {
        if (hiddenIn(host(first), host(second))[1] === undefined) continue;
        warnings += 1;
        for (const request of hosts) {
          if (match(host(second), request)) {
            expect(match(host(first), request), `${first} hides ${second}`).toBe(true);
          }
        }
      }
    }
    expect(warnings).toBeGreaterThan(40);
  });

  it('copes with thousands of rules', () => {
    const rules = Array.from({ length: 5000 }, (_, i) => host(`*.site${i}.example.com`));
    const start = performance.now();
    expect(hiddenIn(...rules, host('www.site4999.example.com'))).toEqual({ 5000: 4999 });
    expect(performance.now() - start).toBeLessThan(1000);
  });
});

describe('in the editor', () => {
  const names = ['one.com', 'two.com', 'three.com', '*.four.com', 'five.com', 'www.four.com'];
  const openEditor = async (features: string[] = ['fullUrlHttp']) => {
    const options = baseOptions();
    const profile = options['+auto'] as SwitchProfile;
    profile.rules = rulesFor(...names.map(host));
    (profile.rules[4] as OmegaRule & { note?: string }).note = 'Office only';
    profile.rules[1].profileName = 'direct';
    const target = makeTarget(options);
    await target.state('proxyImplFeatures', features);
    renderOptions(target, '/profile/auto');
    await screen.findByTestId('switch-rules');
    await act(async () => {});
    return target;
  };
  const shown = () =>
    Array.from(document.querySelectorAll('[data-rule-index]')).map((row) => Number((row as HTMLElement).dataset.ruleIndex));
  const search = (text: string) =>
    fireEvent.change(screen.getByLabelText('options_searchRules'), { target: { value: text } });
  const tryUrl = (text: string) =>
    fireEvent.change(screen.getByLabelText('options_testerUrl'), { target: { value: text } });

  it('shows where a URL goes, with edits that are not applied', async () => {
    await openEditor();
    tryUrl('https://five.com/path');
    expect(screen.getByTestId('tester-steps')).toHaveTextContent('options_testerRule 5 | five.com');
    expect(screen.getByTestId('tester-result')).toHaveTextContent('PROXY 127.0.0.1:8080');
    expect(screen.getByText(/options_testerPathHidden https:\/\/five.com\//)).toBeInTheDocument();
    expect(screen.getByTestId('switch-rule-4')).toHaveClass('is-tested');

    fireEvent.click(screen.getByRole('checkbox', { name: 'Enable rule #5' }));
    expect(screen.getByTestId('tester-result')).toHaveTextContent('options_testerDirect');
    expect(screen.getByTestId('switch-rule-4')).not.toHaveClass('is-tested');

    tryUrl('about:blank');
    expect(screen.getByText('options_testerInvalid')).toBeInTheDocument();
    expect(screen.queryByTestId('tester-steps')).toBeNull();
  });

  it('sees whole addresses in Firefox', async () => {
    await openEditor(['fullUrl', 'socks5Auth']);
    tryUrl('https://five.com/path');
    await waitFor(() => expect(screen.queryByText(/options_testerPathHidden/)).toBeNull());
  });

  it('survives a change of the condition type', async () => {
    await openEditor();
    tryUrl('https://five.com/path');
    search('com');
    const type = screen.getByLabelText('options_conditionType #1');
    for (const value of ['IpCondition', 'HostWildcardCondition', 'UrlRegexCondition', 'UrlWildcardCondition']) {
      fireEvent.change(type, { target: { value: 'IpCondition' } });
      fireEvent.change(type, { target: { value } });
      expect(screen.getByTestId('tester-result')).toHaveTextContent('PROXY 127.0.0.1:8080');
    }
  });

  it('says which rule hides another', async () => {
    await openEditor();
    expect(screen.getByTestId('switch-rule-hidden-5')).toHaveTextContent('options_ruleHidden 4');
    expect(document.querySelectorAll('.as-rule-hidden')).toHaveLength(1);
  });

  it('searches patterns, profiles and notes', async () => {
    await openEditor();
    search('FOUR');
    expect(shown()).toEqual([3, 5]);
    expect(screen.getByText('options_searchRulesCount 2 | 6')).toBeInTheDocument();
    search('direct');
    expect(shown()).toEqual([1]);
    search('office');
    expect(shown()).toEqual([4]);
    search('');
    expect(shown()).toHaveLength(6);
  });

  it('changes the right rule while searching', async () => {
    await openEditor();
    search('five');
    const input = screen.getByLabelText('options_conditionDetails #5');
    fireEvent.change(input, { target: { value: 'changed.com' } });
    expect(shown()).toEqual([4]); // Stays although it no longer fits.
    search('changed');
    expect(screen.getByTestId('switch-rule-handle-4')).toHaveAttribute('draggable', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Move up #5' }));
    expect(shown()).toEqual([3]);
    fireEvent.click(screen.getByRole('button', { name: 'options_deleteRule #4' }));
    expect(shown()).toEqual([]);
    search('');
    const values = shown().map((i) => screen.getByLabelText<HTMLInputElement>(`options_conditionDetails #${i + 1}`).value);
    expect(values).toEqual(['one.com', 'two.com', 'three.com', '*.four.com', 'www.four.com']);
  });

  it('shows a new rule even while searching', async () => {
    await openEditor();
    search('five');
    fireEvent.click(screen.getByRole('button', { name: /options_addCondition/ }));
    expect(shown()).toHaveLength(7);
    expect(within(screen.getByTestId('switch-rule-6')).getByLabelText('options_conditionDetails #7')).toHaveValue('');
  });
});
