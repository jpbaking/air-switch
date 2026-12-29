import type { OmegaCondition, OmegaOptions, OmegaProfile } from './types';

/** An address of the ip-address package. */
export interface ParsedIp {
  v4: boolean;
  isInSubnet(subnet: ParsedIp): boolean;
}

export interface OmegaPacGlobal {
  Profiles: {
    builtinProfiles: Record<string, OmegaProfile>;
    formatByType: Record<string, string>;
    byName(name: string, options: OmegaOptions | null | undefined): OmegaProfile | undefined;
    byKey(key: string, options: OmegaOptions | null | undefined): OmegaProfile | undefined;
    nameAsKey(name: string): string;
    create(spec: Partial<OmegaProfile>): OmegaProfile;
    each(
      options: OmegaOptions | null | undefined,
      cb: (key: string, profile: OmegaProfile) => void
    ): void;
    referencedBySet(
      profileOrName: OmegaProfile | string,
      options: OmegaOptions | null | undefined
    ): Record<string, string>;
    validResultProfilesFor(
      profile: OmegaProfile,
      options: OmegaOptions | null | undefined
    ): OmegaProfile[];
    match(profile: OmegaProfile, request: unknown): unknown;
    updateRevision(profile: OmegaProfile): void;
    isIncludable(profile: OmegaProfile): boolean;
    isInclusive(profile: OmegaProfile): boolean;
  };
  Conditions: {
    fromStr(str: string): OmegaCondition | null;
    str(condition: OmegaCondition): string;
    parseIp(str: string): ParsedIp | null;
    requestFromUrl(url: string): unknown;
  };
  RuleList: Record<
    string,
    {
      parse(text: string, matchProfileName?: string, defaultProfileName?: string): any[];
      compose(rules: any[], options?: Record<string, unknown>): string;
    }
  >;
  PacGenerator: {
    script(
      options: OmegaOptions,
      profileName: string,
      opts?: { profileNotFound?: (name: string) => string }
    ): { print_to_string(opts?: { beautify?: boolean; comments?: boolean }): string };
    ascii(str: string): string;
  };
}

declare global {
  interface Window {
    OmegaPac?: OmegaPacGlobal;
  }
}

export function getOmegaPac(): OmegaPacGlobal | undefined {
  if (typeof window !== 'undefined' && window.OmegaPac) {
    return window.OmegaPac;
  }
  return undefined;
}
