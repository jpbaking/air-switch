import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { hasPasswords, loadRestorePoint, summarizeBackup, withoutPasswords } from '../../options/backup';
import type { FixedProfile, OmegaOptions } from '../../lib/types';
import { baseOptions, makeTarget, renderOptions } from '../options/utils';

const { saveAsMock } = vi.hoisted(() => ({ saveAsMock: vi.fn() }));
vi.mock('file-saver', () => ({ saveAs: saveAsMock }));

function withLogin(password: string): OmegaOptions {
  const options = baseOptions();
  (options['+work'] as FixedProfile).auth = {
    fallbackProxy: { username: 'me', password },
    proxyForHttp: undefined,
  };
  return options;
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}

const stored = new Map<string, unknown>();
beforeEach(() => {
  stored.clear();
  saveAsMock.mockClear();
  vi.stubGlobal('idbKeyval', {
    createStore: () => stored,
    get: async (key: string) => stored.get(key),
    set: async (key: string, value: unknown) => void stored.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

const choose = async (content: string) => {
  const input = (await screen.findByTestId('restore-local-file')) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [new File([content], 'x.bak')] } });
};
const confirm = async () =>
  fireEvent.click(await screen.findByRole('button', { name: 'options_restoreConfirmButton' }));

describe('backup helpers', () => {
  it('counts what a backup holds', () => {
    expect(summarizeBackup(JSON.stringify(baseOptions()))).toEqual({
      profiles: 2,
      rules: 1,
      missingPasswords: false,
    });
    expect(summarizeBackup(JSON.stringify(withLogin('')))?.missingPasswords).toBe(true);
    expect(summarizeBackup(btoa('{"schemaVersion":1}'))).toMatchObject({ profiles: 0 });
  });

  it('rejects everything else', () => {
    for (const text of ['', 'nope', 'null', '{}', '{"schemaVersion":3}', btoa('null')]) {
      expect(summarizeBackup(text)).toBeUndefined();
    }
  });

  it('removes passwords from a copy only', () => {
    const options = withLogin('secret');
    const copy = withoutPasswords(options);
    expect(hasPasswords(options)).toBe(true);
    expect(hasPasswords(copy)).toBe(false);
    expect((copy['+work'] as FixedProfile).auth?.fallbackProxy).toEqual({ username: 'me', password: '' });
  });
});

describe('restoring a backup', () => {
  it('changes nothing when cancelled', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    await choose(JSON.stringify(withLogin('')));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByTestId('restore-summary')).toHaveTextContent('2 | 1');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('options_restoreNoPasswords');
    fireEvent.click(within(dialog).getByRole('button', { name: 'dialog_cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(target.resetOptions).not.toHaveBeenCalled();
    expect(await loadRestorePoint()).toBeUndefined();
  });

  it('keeps the settings from before, and brings them back', async () => {
    const target = makeTarget();
    renderOptions(target, '/io');
    await choose('{"schemaVersion":2}');
    await confirm();
    fireEvent.click(await screen.findByRole('button', { name: /options_undoRestore/ }));
    expect(await screen.findByText(/options_undoRestoreConfirm/)).toBeInTheDocument();
    await confirm();
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalledTimes(2));
    expect(JSON.parse(String(target.resetOptions.mock.calls[1][0]))).toEqual(baseOptions());
  });

  it('downloads the current settings when the browser cannot keep them', async () => {
    vi.stubGlobal('idbKeyval', undefined);
    const target = makeTarget();
    renderOptions(target, '/io');
    await choose('{"schemaVersion":2}');
    await confirm();
    await waitFor(() => expect(target.resetOptions).toHaveBeenCalled());
    expect(JSON.parse(await readBlob(saveAsMock.mock.calls[0][0]))).toEqual(baseOptions());
    expect(screen.queryByRole('button', { name: /options_undoRestore/ })).toBeNull();
  });

  it('reports a backup the background refuses', async () => {
    const target = makeTarget();
    target.resetOptions.mockImplementation(() => Promise.reject(new Error('bad')));
    renderOptions(target, '/io');
    await choose('{"schemaVersion":2}');
    await confirm();
    expect(await screen.findByText('options_importFormatError')).toBeInTheDocument();
  });
});

describe('making a backup', () => {
  it('offers to leave out passwords only when there are some', async () => {
    renderOptions(makeTarget(), '/io');
    await screen.findByRole('button', { name: /options_makeBackup/ });
    expect(screen.queryByRole('checkbox', { name: /options_backupIncludePasswords/ })).toBeNull();
  });

  it.each([true, false])('with passwords: %s', async (include) => {
    renderOptions(makeTarget(withLogin('secret')), '/io');
    const toggle = await screen.findByRole('checkbox', { name: /options_backupIncludePasswords/ });
    expect(toggle).toBeChecked();
    expect(screen.getByText('options_backupPasswordsWarning')).toBeInTheDocument();
    if (!include) fireEvent.click(toggle);
    fireEvent.click(screen.getByRole('button', { name: /options_makeBackup/ }));
    await waitFor(() => expect(saveAsMock).toHaveBeenCalled());
    expect((await readBlob(saveAsMock.mock.calls[0][0])).includes('secret')).toBe(include);
  });
});
