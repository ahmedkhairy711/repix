import { LeadStatus } from '@repix/contracts';
import type { BadgeProps } from '@/components/ui/badge';
import {
  BoltIcon,
  CloseCircleIcon,
  CupStarIcon,
  PhoneCallingIcon,
  VerifiedCheckIcon,
} from '@/components/ui/icons';
import type { MessageKey } from '@/lib/i18n/messages';

export const LEAD_STATUS_ORDER: LeadStatus[] = [
  LeadStatus.New,
  LeadStatus.Contacted,
  LeadStatus.Qualified,
  LeadStatus.Won,
  LeadStatus.Lost,
];

export const LEAD_STATUS_KEYS: Record<LeadStatus, MessageKey> = {
  new: 'leadStatusNew',
  contacted: 'leadStatusContacted',
  qualified: 'leadStatusQualified',
  won: 'leadStatusWon',
  lost: 'leadStatusLost',
};

/** The badge always carries the status word, so color is never the only signal. */
export const LEAD_STATUS_BADGES: Record<LeadStatus, NonNullable<BadgeProps['variant']>> = {
  new: 'info',
  contacted: 'secondary',
  qualified: 'warning',
  won: 'success',
  lost: 'outline',
};

export const LEAD_STATUS_ICONS: Record<LeadStatus, typeof BoltIcon> = {
  new: BoltIcon,
  contacted: PhoneCallingIcon,
  qualified: VerifiedCheckIcon,
  won: CupStarIcon,
  lost: CloseCircleIcon,
};
