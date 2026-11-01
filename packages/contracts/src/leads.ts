/** Lead contracts (`012-leads`). */
import type { ChannelProviderKind } from './channels.js';

export const LeadStatus = {
  New: 'new',
  Contacted: 'contacted',
  Qualified: 'qualified',
  Won: 'won',
  Lost: 'lost',
} as const;
export type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];

export const LeadActivityType = {
  Created: 'created',
  StatusChanged: 'status_changed',
  InterestChanged: 'interest_changed',
  NoteAdded: 'note_added',
} as const;
export type LeadActivityType = (typeof LeadActivityType)[keyof typeof LeadActivityType];

export const LEAD_INTEREST_MAX_LENGTH = 200;
export const LEAD_NOTE_MAX_LENGTH = 2000;

export interface LeadDto {
  id: string;
  status: LeadStatus;
  version: number;
  interest: string | null;
  conversationId: string;
  contact: { displayName: string | null; externalContactId: string };
  channel: { provider: ChannelProviderKind };
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LeadActivityDto {
  id: string;
  type: LeadActivityType;
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus | null;
  body: string | null;
  actorName: string | null;
  createdAt: string;
}

export interface LeadDetailDto {
  lead: LeadDto;
  /** Newest first. */
  activities: LeadActivityDto[];
}

export interface ConversationLeadDto {
  lead: LeadDetailDto | null;
}

export interface LeadListDto {
  items: LeadDto[];
}

export interface CreateLeadInput {
  interest?: string;
}

export interface UpdateLeadInput {
  status?: LeadStatus;
  /** Null clears it. */
  interest?: string | null;
  expectedVersion: number;
}

export interface AddLeadNoteInput {
  body: string;
}
