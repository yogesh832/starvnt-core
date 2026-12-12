import 'dotenv/config';
import { ensureDatabaseReady } from '../src/server/dbBootstrap.ts';
import { prisma } from '../src/server/db.ts';
try {
  await ensureDatabaseReady();
  console.log('Invitation MongoDB collections, indexes and platform metadata are ready.');
} catch (error) {
  console.error('Invitation database preparation failed:', error instanceof Error ? error.name : 'DatabaseError');
  process.exitCode = 1;
} finally { await prisma.$disconnect(); }
