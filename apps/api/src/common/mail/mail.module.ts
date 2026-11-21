import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NodeEnv } from '../../config/env.validation.js';
import type { Env } from '../../config/env.validation.js';
import { LogOutboxMailSender } from './log-outbox-mail.sender.js';
import { MAIL_SENDER } from './mail-sender.interface.js';
import type { MailSender } from './mail-sender.interface.js';
import { ResendMailSender } from './resend-mail.sender.js';

export function resolveMailSender(
  configService: ConfigService<Env, true>,
  logOutbox: LogOutboxMailSender,
  resend: ResendMailSender,
): MailSender {
  const nodeEnv = configService.get('NODE_ENV', { infer: true });
  const resendApiKey = configService.get('RESEND_API_KEY', { infer: true });
  if (nodeEnv !== NodeEnv.Test && resendApiKey.length > 0) {
    return resend;
  }
  return logOutbox;
}

@Module({
  providers: [
    LogOutboxMailSender,
    ResendMailSender,
    {
      provide: MAIL_SENDER,
      inject: [ConfigService, LogOutboxMailSender, ResendMailSender],
      useFactory: resolveMailSender,
    },
  ],
  exports: [MAIL_SENDER, LogOutboxMailSender],
})
export class MailModule {}
