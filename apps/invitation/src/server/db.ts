import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { mongoQueryArgs, retryMongoTransaction } from './mongoCompatibility.ts';

if (!/^mongodb(?:\+srv)?:\/\//.test(process.env.DATABASE_URL || '')) {
  throw new Error('DATABASE_URL must be a MongoDB connection string. SQLite fallback is disabled.');
}

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function createMongoClient(): PrismaClient {
  const client = new PrismaClient({ log: ['error'] }).$extends({
    query: { $allModels: { async $allOperations({ model, args, query }) {
      return query(mongoQueryArgs(args, model) as typeof args);
    } } },
  });
  return new Proxy(client, {
    get(target, property, receiver) {
      if (property === '$transaction') return (...args: any[]) => {
        const run = () => (target.$transaction as Function).apply(target, args);
        return typeof args[0] === 'function' ? retryMongoTransaction(run) : run();
      };
      return Reflect.get(target, property, receiver);
    },
  }) as unknown as PrismaClient;
}

export const prisma = globalForPrisma.prisma ?? createMongoClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
