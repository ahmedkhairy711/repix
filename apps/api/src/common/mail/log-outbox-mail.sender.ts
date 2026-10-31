import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NodeEnv } from '../../config/env.validation.js';
import type { Env } from '../../config/env.validation.js';
import type { MailSender, WorkspaceInvitationMailPayload } from './mail-sender.interface.js';

@Injectable()
export class LogOutboxMailSender implements MailSender {
  private readonly logger = new Logger(LogOutboxMailSender.name);
  private readonly isTest: boolean;
  private readonly invitationOutbox: WorkspaceInvitationMailPayload[] = [];

  constructor(configService: ConfigService<Env, true>) {
    this.isTest = configService.get('NODE_ENV', { infer: true }) === NodeEnv.Test;
  }

  sendWorkspaceInvitationEmail(payload: WorkspaceInvitationMailPayload): Promise<void> {
    if (this.isTest) {
      this.invitationOutbox.push(payload);
    }
    this.logger.log(
      `Dispatched workspace invitation email (role=${payload.role}, ttlDays=${payload.expiresInDays}, lang=${payload.preferredLanguage})`,
    );
    return Promise.resolve();
  }

  getLatestInvitationForEmail(email: string): WorkspaceInvitationMailPayload | undefined {
    const normalized = email.trim().toLowerCase();
    for (let idx = this.invitationOutbox.length - 1; idx >= 0; idx -= 1) {
      const item = this.invitationOutbox[idx];
      if (item && item.toEmail === normalized) {
        return item;
      }
    }
    return undefined;
  }

  clearOutbox(): void {
    this.invitationOutbox.length = 0;
  }
}
