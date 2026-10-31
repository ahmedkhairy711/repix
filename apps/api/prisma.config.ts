import { defineConfig } from 'prisma/config';

const DEFAULT_DATABASE_URL = 'postgresql://repix:repix@localhost:5433/repix?schema=public';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
  },
});
