import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import type {
  ApprovalNotificationMailPayload,
  MailSender,
  WorkspaceInvitationMailPayload,
} from './mail-sender.interface.js';
import {
  renderApprovalNotificationEmail,
  renderWorkspaceInvitationEmail,
} from './mail-templates.js';

const MAIL_REQUEST_TIMEOUT_MS = 10_000;

interface ResendSendRequest {
  from: string;
  to: [string];
  subject: string;
  html: string;
  text: string;
}

@Injectable()
export class ResendMailSender implements MailSender {
  private readonly logger = new Logger(ResendMailSender.name);
  private readonly apiKey: string;
  private readonly fromAddress: string;
  private readonly apiUrl: string;

  constructor(configService: ConfigService<Env, true>) {
    this.apiKey = configService.get('RESEND_API_KEY', { infer: true });
    this.fromAddress = configService.get('MAIL_FROM', { infer: true });
    this.apiUrl = configService.get('RESEND_API_URL', { infer: true });
  }

  async sendWorkspaceInvitationEmail(payload: WorkspaceInvitationMailPayload): Promise<void> {
    const rendered = renderWorkspaceInvitationEmail(payload);
    await this.dispatchEmail('workspace_invitation', {
      from: this.fromAddress,
      to: [payload.toEmail],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    this.logger.log(
      `Sent workspace invitation email via Resend (role=${payload.role}, ttlDays=${payload.expiresInDays}, lang=${payload.preferredLanguage})`,
    );
  }

  async sendApprovalNotificationEmail(payload: ApprovalNotificationMailPayload): Promise<void> {
    const rendered = renderApprovalNotificationEmail(payload);
    await this.dispatchEmail('tier2_approval', {
      from: this.fromAddress,
      to: [payload.toEmail],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    this.logger.log(`Sent Tier 2 approval notification via Resend (action=${payload.actionSlug})`);
  }

  private async dispatchEmail(kind: string, body: ResendSendRequest): Promise<void> {
    if (this.apiKey.length === 0) {
      throw new Error('RESEND_API_KEY is not configured');
    }

    const response = await fetch(this.apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(MAIL_REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      this.logger.error(
        `Resend API rejected transactional email (kind=${kind}, status=${response.status})`,
      );
      throw new Error(`Transactional email delivery failed (${kind}, status=${response.status})`);
    }
  }
}
