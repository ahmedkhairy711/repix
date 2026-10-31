import { Module } from '@nestjs/common';
import { LogOutboxMailSender } from './log-outbox-mail.sender.js';
import { MAIL_SENDER } from './mail-sender.interface.js';

@Module({
  providers: [
    LogOutboxMailSender,
    {
      provide: MAIL_SENDER,
      useExisting: LogOutboxMailSender,
    },
  ],
  exports: [MAIL_SENDER, LogOutboxMailSender],
})
export class MailModule {}
