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

export interface ApprovalNotificationMailPayload {
  toEmail: string;
  workspaceName: string;
  actionSlug: string;
  actionDisplayName: string;
  requestedBy: string;
  summaryText: string;
  approvalUrl: string;
}

export interface MailSender {
  sendWorkspaceInvitationEmail(payload: WorkspaceInvitationMailPayload): Promise<void>;
  sendApprovalNotificationEmail?(payload: ApprovalNotificationMailPayload): Promise<void>;
}
