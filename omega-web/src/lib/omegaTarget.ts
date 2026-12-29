import React, { createContext, useContext } from 'react';
import type { OmegaTargetApi } from './types';

declare global {
  interface Window {
    OmegaTargetWeb?: OmegaTargetApi;
    OmegaDebug?: {
      downloadLog?: () => void;
      resetOptions?: () => void;
      getProjectVersion?: () => string;
      getExtensionVersion?: () => string;
      reportIssue?: () => void;
    };
    FORCEFIXEXPORTSCRIPTFORSOCKS?: boolean;
  }
}

export function createFallbackOmegaTarget(): OmegaTargetApi {
  const callbacks: Array<(opt: Record<string, unknown>) => void> = [];
  const stateStore = new Map<string, unknown>();
  const api: OmegaTargetApi = {
    options: null,
    state(nameOrNames: string | string[], value?: unknown): Promise<any> {
      if (arguments.length >= 2 && typeof nameOrNames === 'string') {
        stateStore.set(nameOrNames, value);
        return Promise.resolve(value);
      }
      if (Array.isArray(nameOrNames)) {
        return Promise.resolve(nameOrNames.map((k) => stateStore.get(k)));
      }
      return Promise.resolve(stateStore.get(nameOrNames));
    },
    lastUrl(url?: string) {
      const key = 'omega.local.web.last_url';
      if (url !== undefined) {
        try {
          localStorage.setItem(key, JSON.stringify(url));
        } catch {
          // ignore storage errors in restricted contexts
        }
        return url;
      }
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return undefined;
        try {
          return JSON.parse(raw);
        } catch {
          return raw;
        }
      } catch {
        return undefined;
      }
    },
    addOptionsChangeCallback(cb) {
      callbacks.push(cb);
      return () => {
        const i = callbacks.indexOf(cb);
        if (i >= 0) callbacks.splice(i, 1);
      };
    },
    refresh(args?: any) {
      if (api.options) {
        callbacks.forEach((cb) => cb(api.options!));
      }
      return Promise.resolve(args);
    },
    renameProfile: () => Promise.resolve(),
    replaceRef: () => Promise.resolve(),
    optionsPatch: () => Promise.resolve(),
    resetOptions: () => Promise.resolve(),
    getMessage: () => '',
    openOptions: () => Promise.resolve(),
    applyProfile: () => Promise.resolve(),
    applyProfileNoReply: () => {},
    addTempRule: () => Promise.resolve(),
    getTempRules: () => Promise.resolve({}),
    openTempRules: () => Promise.resolve(),
    addCondition: () => Promise.resolve(),
    addProfile: () => Promise.resolve(),
    setDefaultProfile: () => Promise.resolve(),
    getActivePageInfo: () => Promise.resolve(null),
    refreshActivePage: () => Promise.resolve(),
    openManage: () => {},
    openShortcutConfig: () => {},
    setRequestInfoCallback: () => {},
  };
  return api;
}

let cachedFallback: OmegaTargetApi | null = null;

export function getOmegaTarget(): OmegaTargetApi {
  if (typeof window !== 'undefined' && window.OmegaTargetWeb) {
    return window.OmegaTargetWeb;
  }
  if (!cachedFallback) {
    cachedFallback = createFallbackOmegaTarget();
  }
  return cachedFallback;
}

const OmegaTargetContext = createContext<OmegaTargetApi | null>(null);

export const OmegaTargetProvider: React.FC<{
  target?: OmegaTargetApi;
  children: React.ReactNode;
}> = ({ target, children }) => {
  const value = target ?? getOmegaTarget();
  return React.createElement(OmegaTargetContext.Provider, { value }, children);
};

export function useOmegaTarget(): OmegaTargetApi {
  const ctx = useContext(OmegaTargetContext);
  return ctx ?? getOmegaTarget();
}
