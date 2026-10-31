import { Injectable } from '@nestjs/common';
import type { LanguageCode } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma, User } from '../../generated/prisma/client.js';

export interface ResolveGoogleUserParams {
  providerAccountId: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  preferredLanguage: LanguageCode;
}

export interface ResolvedGoogleUserResult {
  user: User;
  isNewUser: boolean;
  linkedExistingAccount: boolean;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmail(email: string, tx?: Prisma.TransactionClient): Promise<User | null> {
    const client = tx ?? this.prisma;
    return client.user.findUnique({
      where: { email: normalizeEmail(email) },
    });
  }

  async findById(id: string, tx?: Prisma.TransactionClient): Promise<User | null> {
    const client = tx ?? this.prisma;
    return client.user.findUnique({
      where: { id },
    });
  }

  async resolveOrCreateGoogleUser(
    params: ResolveGoogleUserParams,
    tx: Prisma.TransactionClient,
  ): Promise<ResolvedGoogleUserResult> {
    const normalizedEmail = normalizeEmail(params.email);
    const now = new Date();

    const existingOAuth = await tx.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: {
          provider: 'google',
          providerAccountId: params.providerAccountId,
        },
      },
      include: { user: true },
    });

    if (existingOAuth) {
      if (existingOAuth.user.status !== 'active') {
        return {
          user: existingOAuth.user,
          isNewUser: false,
          linkedExistingAccount: false,
        };
      }

      if (existingOAuth.email !== normalizedEmail) {
        await tx.oAuthAccount.update({
          where: { id: existingOAuth.id },
          data: { email: normalizedEmail },
        });
      }

      const updatedUser = await tx.user.update({
        where: { id: existingOAuth.user.id },
        data: {
          avatarUrl: params.avatarUrl ?? existingOAuth.user.avatarUrl,
          emailVerifiedAt: existingOAuth.user.emailVerifiedAt ?? now,
          lastSignedInAt: now,
        },
      });

      return {
        user: updatedUser,
        isNewUser: false,
        linkedExistingAccount: false,
      };
    }

    const existingUserByEmail = await tx.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUserByEmail) {
      if (existingUserByEmail.status !== 'active') {
        return {
          user: existingUserByEmail,
          isNewUser: false,
          linkedExistingAccount: false,
        };
      }

      await tx.oAuthAccount.create({
        data: {
          userId: existingUserByEmail.id,
          provider: 'google',
          providerAccountId: params.providerAccountId,
          email: normalizedEmail,
        },
      });

      const linkedUser = await tx.user.update({
        where: { id: existingUserByEmail.id },
        data: {
          avatarUrl: params.avatarUrl ?? existingUserByEmail.avatarUrl,
          emailVerifiedAt: existingUserByEmail.emailVerifiedAt ?? now,
          lastSignedInAt: now,
        },
      });

      return {
        user: linkedUser,
        isNewUser: false,
        linkedExistingAccount: true,
      };
    }

    const createdUser = await tx.user.create({
      data: {
        email: normalizedEmail,
        fullName: params.fullName.trim(),
        passwordHash: null,
        avatarUrl: params.avatarUrl,
        emailVerifiedAt: now,
        preferredLanguage: params.preferredLanguage,
        lastSignedInAt: now,
      },
    });

    await tx.oAuthAccount.create({
      data: {
        userId: createdUser.id,
        provider: 'google',
        providerAccountId: params.providerAccountId,
        email: normalizedEmail,
      },
    });

    return {
      user: createdUser,
      isNewUser: true,
      linkedExistingAccount: false,
    };
  }
}
