import React from 'react';
import {
  ArrowLeftRight,
  Power,
  FileCode2,
  Globe,
  HelpCircle,
  ListFilter,
  GitBranch,
  Circle,
} from 'lucide-react';
import { getProfileColor, getVirtualTarget } from '../../lib/profiles';
import type { OmegaOptions, OmegaProfile } from '../../lib/types';

export interface ProfileIconProps {
  profile?: OmegaProfile | null;
  options?: OmegaOptions | Record<string, OmegaProfile> | null;
  color?: string;
  size?: number;
  className?: string;
}

export function getProfileIconComponent(profileType?: string) {
  switch (profileType) {
    case 'DirectProfile':
      return ArrowLeftRight;
    case 'SystemProfile':
      return Power;
    case 'AutoDetectProfile':
    case 'PacProfile':
      return FileCode2;
    case 'FixedProfile':
      return Globe;
    case 'VirtualProfile':
      return HelpCircle;
    case 'SwitchProfile':
      return GitBranch;
    case 'RuleListProfile':
    case 'AutoProxyRuleListProfile':
    case 'SwitchyRuleListProfile':
      return ListFilter;
    default:
      return Circle;
  }
}

export const ProfileIcon: React.FC<ProfileIconProps> = ({
  profile,
  options,
  color,
  size = 15,
  className = '',
}) => {
  const isVirtual = profile?.profileType === 'VirtualProfile';
  const target = isVirtual ? getVirtualTarget(profile, options) : undefined;
  const resolvedType = target?.profileType ?? profile?.profileType;
  const resolvedColor = color ?? getProfileColor(profile, options);
  const Icon = getProfileIconComponent(resolvedType);

  return (
    <span
      className={['as-profile-icon', isVirtual ? 'is-virtual' : '', className].filter(Boolean).join(' ')}
      style={resolvedColor ? { color: resolvedColor } : undefined}
      aria-hidden="true"
    >
      <Icon size={size} strokeWidth={2.1} />
    </span>
  );
};
