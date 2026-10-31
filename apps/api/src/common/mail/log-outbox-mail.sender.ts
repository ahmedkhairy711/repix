import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NodeEnv } from '../../config/env.validation.js';
import type { Env } from '../../config/env.validation.js';
import type { MailSender, PasswordResetMailPayload } from './mail-sender.interface.js';

@Injectable()
export class LogOutboxMailSender implements MailSender {
  private readonly logger = new Logger(LogOutboxMailSender.name);
  private readonly isTest: boolean;
  private readonly outbox: PasswordResetMailPayload[] = [];

  constructor(configService: ConfigService<Env, true>) {
    this.isTest = configService.get('NODE_ENV', { infer: true }) === NodeEnv.Test;
  }

  sendPasswordResetEmail(payload: PasswordResetMailPayload): Promise<void> {
    if (this.isTest) {
      this.outbox.push(payload);
    }
    this.logger.log(
      `Dispatched password reset instructions (ttlMinutes=${payload.expiresInMinutes}, lang=${payload.preferredLanguage})`,
    );
    return Promise.resolve();
  }

  getLatestForEmail(email: string): PasswordResetMailPayload | undefined {
    const normalized = email.trim().toLowerCase();
    for (let idx = this.outbox.length - 1; idx >= 0; idx -= 1) {
      const item = this.outbox[idx];
      if (item && item.toEmail === normalized) {
        return item;
      }
    }
    return undefined;
  }

  clearOutbox(): void {
    this.outbox.length = 0;
  }
}
