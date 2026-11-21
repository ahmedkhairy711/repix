import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import type { Env } from '../../config/env.validation.js';
import { PrismaClient } from '../../generated/prisma/client.js';
import { buildPgPoolConfig } from './prisma-ssl.util.js';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor(configService: ConfigService<Env, true>) {
    const connectionString = configService.get('DATABASE_URL', { infer: true });
    const caCert = configService.get('DATABASE_CA_CERT', { infer: true });
    const pool = new Pool(buildPgPoolConfig(connectionString, caCert));
    super({
      adapter: new PrismaPg(pool),
    });
    this.pool = pool;
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
    await this.pool.end();
  }
}
