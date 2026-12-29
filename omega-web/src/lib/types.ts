export type ProfileType =
  | 'DirectProfile'
  | 'SystemProfile'
  | 'AutoDetectProfile'
  | 'FixedProfile'
  | 'PacProfile'
  | 'VirtualProfile'
  | 'SwitchProfile'
  | 'RuleListProfile'
  | 'AutoProxyRuleListProfile'
  | 'SwitchyRuleListProfile';

export interface ProxyServer {
  scheme: 'http' | 'https' | 'socks4' | 'socks5';
  host: string;
  port: number;
}

export interface ProxyAuth {
  username: string;
  password: string;
}

export interface OmegaCondition {
  conditionType: string;
  pattern?: string;
  ip?: string;
  prefixLength?: number;
  minValue?: number;
  maxValue?: number;
  startHour?: number;
  endHour?: number;
  days?: string;
  startDay?: number;
  endDay?: number;
  [key: string]: unknown;
}

export interface OmegaRule {
  condition: OmegaCondition;
  profileName: string;
}

export interface BaseProfile {
  name: string;
  profileType: ProfileType;
  color?: string;
  revision?: string;
  builtin?: boolean;
  defaultProfileName?: string;
  validResultProfiles?: OmegaProfile[];
  [key: string]: unknown;
}

export interface FixedProfile extends BaseProfile {
  profileType: 'FixedProfile';
  fallbackProxy?: ProxyServer;
  proxyForHttp?: ProxyServer;
  proxyForHttps?: ProxyServer;
  /** Used for both ws:// and wss://. */
  proxyForWs?: ProxyServer;
  /** Only in older profiles and backups: browsers no longer support FTP. */
  proxyForFtp?: ProxyServer;
  bypassList: OmegaCondition[];
  auth?: Record<string, ProxyAuth | undefined>;
}

export interface PacProfile extends BaseProfile {
  profileType: 'PacProfile';
  pacUrl?: string;
  pacScript?: string;
  auth?: Record<string, ProxyAuth | undefined>;
}

export interface SwitchProfile extends BaseProfile {
  profileType: 'SwitchProfile';
  defaultProfileName: string;
  rules: OmegaRule[];
}

export interface RuleListProfile extends BaseProfile {
  profileType: 'RuleListProfile';
  format?: string;
  sourceUrl?: string;
  ruleList?: string;
  matchProfileName: string;
  defaultProfileName: string;
}

export interface VirtualProfile extends BaseProfile {
  profileType: 'VirtualProfile';
  defaultProfileName: string;
}

export type OmegaProfile =
  | FixedProfile
  | PacProfile
  | SwitchProfile
  | RuleListProfile
  | VirtualProfile
  | BaseProfile;

export interface OmegaOptions {
  schemaVersion?: number;
  '-confirmDeletion'?: boolean;
  '-refreshOnProfileChange'?: boolean;
  '-startupProfileName'?: string;
  '-enableQuickSwitch'?: boolean;
  '-quickSwitchProfiles'?: string[];
  '-revertProxyChanges'?: boolean;
  '-showInspectMenu'?: boolean;
  '-showExternalProfile'?: boolean;
  '-showConditionTypes'?: number;
  '-monitorWebRequests'?: boolean;
  '-exportLegacyRuleList'?: boolean;
  '-downloadInterval'?: number;
  '-customCss'?: string;
  '-addConditionsToBottom'?: boolean;
  [key: string]: unknown;
}

export interface RequestDomainInfo {
  domain: string;
  errorCount: number;
}

export interface RequestInfo {
  errorCount: number;
  domains: RequestDomainInfo[];
  summary?: Record<string, { errorCount: number; [key: string]: unknown }>;
  [key: string]: unknown;
}

export interface PageInfo {
  url: string;
  domain?: string;
  tempRuleProfileName?: string;
  errorCount?: number;
  requestInfo?: RequestInfo;
  [key: string]: unknown;
}

export interface ThemeEntry {
  key: string;
  name?: string;
  displayName: string;
  dark?: boolean;
  [key: string]: unknown;
}

export interface OmegaTargetApi {
  options: OmegaOptions | null;
  state(name: string): Promise<unknown>;
  state(names: string[]): Promise<unknown[]>;
  state(name: string, value: unknown): Promise<unknown>;
  lastUrl(url?: string): string | undefined;
  addOptionsChangeCallback(callback: (options: OmegaOptions) => void): (() => void) | void;
  refresh<T = unknown>(args?: T): Promise<T>;
  renameProfile(fromName: string, toName: string): Promise<unknown>;
  replaceRef(fromName: string, toName: string): Promise<unknown>;
  optionsPatch(patch: unknown): Promise<unknown>;
  resetOptions(opt?: unknown): Promise<unknown>;
  getMessage(key: string, substitutions?: string | string[]): string;
  openOptions(hash?: string): Promise<void>;
  applyProfile(name: string): Promise<unknown>;
  applyProfileNoReply(name: string): void;
  addTempRule(domain: string, profileName: string, toggle?: number): Promise<unknown>;
  getTempRules(): Promise<Record<string, unknown> | undefined>;
  openTempRules(): Promise<void>;
  addCondition(condition: OmegaCondition | OmegaCondition[], profileName: string): Promise<unknown>;
  addProfile(profile: OmegaProfile): Promise<unknown>;
  setDefaultProfile(profileName: string, defaultProfileName: string): Promise<unknown>;
  getActivePageInfo(activeTabId?: number | string): Promise<PageInfo | null>;
  refreshActivePage(activeTabId?: number | string): Promise<void>;
  openManage(): void;
  openShortcutConfig(): void;
  setRequestInfoCallback(callback: (info: RequestInfo) => void): void;
}
