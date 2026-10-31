import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthErrorCode } from '@repix/contracts';
import type { ForgotPasswordResponseDto, ResetPasswordResponseDto } from '@repix/contracts';
import {
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
} from '../../common/crypto/crypto.util.js';
import { MAIL_SENDER } from '../../common/mail/mail-sender.interface.js';
import type { MailSender } from '../../common/mail/mail-sender.interface.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Env } from '../../config/env.validation.js';
import { AuditAction, AuditService } from '../audit/audit.service.js';
import { UsersService } from '../users/users.service.js';
import type { ResetPasswordDto } from './dto/password-reset.dto.js';
import { SessionsService } from './sessions.service.js';

const INVALID_RESET_PAYLOAD = {
  code: AuthErrorCode.ResetTokenInvalid,
  message: 'This password recovery link is invalid or has expired.',
} as const;

@Injectable()
export class PasswordResetService {
  private readonly resetTtlMinutes: number;
  private readonly webAppUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
    private readonly auditService: AuditService,
    @Inject(MAIL_SENDER) private readonly mailSender: MailSender,
    configService: ConfigService<Env, true>,
  ) {
    this.resetTtlMinutes = configService.get('PASSWORD_RESET_TTL_MINUTES', { infer: true });
    this.webAppUrl = configService.get('WEB_APP_URL', { infer: true }).replace(/\/+$/g, '');
  }

  async requestPasswordReset(
    email: string,
    requestId: string | null,
  ): Promise<ForgotPasswordResponseDto> {
    const user = await this.usersService.findByEmail(email);

    await this.auditService.record({
      action: AuditAction.AuthPasswordResetRequested,
      outcome: 'success',
      actorUserId: user ? user.id : null,
      targetType: 'user',
      targetId: user ? user.id : null,
      requestId,
    });

    if (!user || user.status !== 'active') {
      return { accepted: true };
    }

    const rawToken = generateOpaqueToken();
    const tokenHash = hashOpaqueToken(rawToken);
    const expiresAt = new Date(Date.now() + this.resetTtlMinutes * 60_000);

    await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          consumedAt: null,
        },
        data: {
          consumedAt: new Date(),
        },
      });

      await tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    await this.mailSender.sendPasswordResetEmail({
      toEmail: user.email,
      fullName: user.fullName,
      resetUrl: `${this.webAppUrl}/reset-password?token=${encodeURIComponent(rawToken)}`,
      rawToken,
      expiresInMinutes: this.resetTtlMinutes,
      preferredLanguage: user.preferredLanguage,
    });

    return { accepted: true };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    requestId: string | null,
  ): Promise<ResetPasswordResponseDto> {
    const tokenHash = hashOpaqueToken(dto.token.trim());
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.consumedAt !== null ||
      record.expiresAt.getTime() <= Date.now() ||
      record.user.status !== 'active'
    ) {
      await this.auditService.record({
        action: AuditAction.AuthPasswordResetRejected,
        outcome: 'denied',
        actorUserId: record ? record.userId : null,
        targetType: 'password_reset_token',
        targetId: record ? record.id : null,
        requestId,
      });
      throw new BadRequestException(INVALID_RESET_PAYLOAD);
    }

    const newPasswordHash = await hashPassword(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.passwordResetToken.updateMany({
        where: {
          id: record.id,
          consumedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: {
          consumedAt: new Date(),
        },
      });

      if (updated.count !== 1) {
        throw new BadRequestException(INVALID_RESET_PAYLOAD);
      }

      await this.usersService.updatePasswordHash(record.userId, newPasswordHash, tx);
      const revokedSessionsCount = await this.sessionsService.revokeAllForUser(record.userId, tx);

      await this.auditService.record(
        {
          action: AuditAction.AuthPasswordResetCompleted,
          outcome: 'success',
          actorUserId: record.userId,
          targetType: 'user',
          targetId: record.userId,
          requestId,
          metadata: { revokedSessionsCount },
        },
        tx,
      );
    });

    return { reset: true };
  }
}
