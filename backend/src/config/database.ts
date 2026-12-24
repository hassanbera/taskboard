import { PrismaClient } from '../generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';
import { env } from './env.js';
export const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: env.DATABASE_URL,
    // Timestamps travel as UTC wall-clock text; keep the session zone in step with that.
    options: '-c TimeZone=UTC',
    connectionTimeoutMillis: 5000,
    max: 10,
  }),
});
