import type { LanguageCode, TenantRole } from '@repix/contracts';

export const MAIL_SENDER = Symbol('MAIL_SENDER');

export interface WorkspaceInvitationMailPayload {
  toEmail: string;
  workspaceName: string;
  invitedByName: string;
  role: TenantRole;
  inviteUrl: string;
  rawToken: string;
  expiresInDays: number;
  preferredLanguage: LanguageCode;
}

export interface MailSender {
  sendWorkspaceInvitationEmail(payload: WorkspaceInvitationMailPayload): Promise<void>;
}
