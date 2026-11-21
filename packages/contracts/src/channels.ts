/** Channel connection contracts (`006-channel-provider-contracts`). */

export const ChannelProviderKind = {
  WhatsApp: 'whatsapp',
  Messenger: 'messenger',
} as const;
export type ChannelProviderKind = (typeof ChannelProviderKind)[keyof typeof ChannelProviderKind];

export const ChannelStatus = {
  Connected: 'connected',
  NeedsAttention: 'needs_attention',
  Disconnected: 'disconnected',
} as const;
export type ChannelStatus = (typeof ChannelStatus)[keyof typeof ChannelStatus];

export interface ChannelDto {
  id: string;
  workspaceId: string;
  provider: ChannelProviderKind;
  externalAccountId: string;
  displayName: string;
  status: ChannelStatus;
  statusErrorCode: string | null;
  lastCheckedAt: string | null;
  connectedAt: string;
}

export interface ChannelListDto {
  items: ChannelDto[];
}

export interface ConnectChannelInputDto {
  provider: ChannelProviderKind;
  /** WhatsApp Phone Number ID or Facebook Page ID. */
  externalAccountId: string;
  displayName: string;
  /** Encrypted at rest by the API and never returned. */
  accessToken: string;
}
