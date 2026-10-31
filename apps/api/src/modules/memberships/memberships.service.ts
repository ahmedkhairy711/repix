import { Injectable } from '@nestjs/common';
import type { WorkspaceSummaryDto } from '@repix/contracts';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type { Prisma, TenantMember } from '../../generated/prisma/client.js';

@Injectable()
export class MembershipsService {
  constructor(private readonly prisma: PrismaService) {}

  async createOwnerMembership(
    params: { tenantId: string; userId: string },
    tx?: Prisma.TransactionClient,
  ): Promise<TenantMember> {
    const client = tx ?? this.prisma;
    return client.tenantMember.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        role: 'owner',
        status: 'active',
      },
    });
  }

  async listActiveWorkspaceSummariesForUser(
    userId: string,
    tx?: Prisma.TransactionClient,
  ): Promise<WorkspaceSummaryDto[]> {
    const client = tx ?? this.prisma;
    const rows = await client.tenantMember.findMany({
      where: {
        userId,
        status: 'active',
        tenant: {
          status: 'active',
        },
      },
      include: {
        tenant: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    return rows.map((row) => ({
      id: row.tenant.id,
      name: row.tenant.name,
      slug: row.tenant.slug,
      defaultLanguage: row.tenant.defaultLanguage,
      timezone: row.tenant.timezone,
      role: row.role,
    }));
  }
}
