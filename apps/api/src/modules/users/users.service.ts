import { ConflictException, Injectable } from '@nestjs/common';
import { AuthErrorCode } from '@repix/contracts';
import type { LanguageCode } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { Prisma } from '../../generated/prisma/client.js';
import type { User } from '../../generated/prisma/client.js';

export interface CreateUserParams {
  email: string;
  fullName: string;
  passwordHash: string;
  preferredLanguage: LanguageCode;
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

  async createUser(params: CreateUserParams, tx?: Prisma.TransactionClient): Promise<User> {
    const client = tx ?? this.prisma;
    try {
      return await client.user.create({
        data: {
          email: normalizeEmail(params.email),
          fullName: params.fullName.trim(),
          passwordHash: params.passwordHash,
          preferredLanguage: params.preferredLanguage,
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          code: AuthErrorCode.EmailAlreadyRegistered,
          message: 'An account with this email address already exists.',
        });
      }
      throw error;
    }
  }

  async updateLastSignedInAt(userId: string, tx?: Prisma.TransactionClient): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({
      where: { id: userId },
      data: { lastSignedInAt: new Date() },
    });
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
    tx?: Prisma.TransactionClient,
  ): Promise<void> {
    const client = tx ?? this.prisma;
    await client.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }
}
