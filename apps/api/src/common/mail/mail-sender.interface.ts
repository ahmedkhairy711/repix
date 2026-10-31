import type { LanguageCode } from '@repix/contracts';

export const MAIL_SENDER = Symbol('MAIL_SENDER');

export interface PasswordResetMailPayload {
  toEmail: string;
  fullName: string;
  resetUrl: string;
  rawToken: string;
  expiresInMinutes: number;
  preferredLanguage: LanguageCode;
}

export interface MailSender {
  sendPasswordResetEmail(payload: PasswordResetMailPayload): Promise<void>;
}
