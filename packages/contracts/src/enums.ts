/**
 * Domain enums shared by API and Web.
 *
 * Values mirror the MVP scope in docs/product/execution-plan.md (§3, §4).
 * They are provisional until confirmed by the corresponding feature spec
 * (specs/NNN-*); change them through a spec, not ad hoc.
 */

/** Roles inside a tenant workspace (F02 — Tenant Membership & RBAC). */
export const TenantRole = {
  Owner: 'owner',
  Admin: 'admin',
  Agent: 'agent',
} as const;
export type TenantRole = (typeof TenantRole)[keyof typeof TenantRole];

/** Messaging channels supported by the MVP (F05, F06). */
export const ChannelProvider = {
  WhatsApp: 'whatsapp',
  Messenger: 'messenger',
} as const;
export type ChannelProvider = (typeof ChannelProvider)[keyof typeof ChannelProvider];

/** Conversation lifecycle in the Unified Inbox (F09). */
export const ConversationStatus = {
  Open: 'open',
  Pending: 'pending',
  Closed: 'closed',
} as const;
export type ConversationStatus = (typeof ConversationStatus)[keyof typeof ConversationStatus];

/** Who authored an outbound message (F09, F11). */
export const MessageSender = {
  Contact: 'contact',
  Agent: 'agent',
  Ai: 'ai',
  System: 'system',
} as const;
export type MessageSender = (typeof MessageSender)[keyof typeof MessageSender];

/** Lead pipeline status (F13). */
export const LeadStatus = {
  New: 'new',
  Contacted: 'contacted',
  Qualified: 'qualified',
  Won: 'won',
  Lost: 'lost',
} as const;
export type LeadStatus = (typeof LeadStatus)[keyof typeof LeadStatus];
