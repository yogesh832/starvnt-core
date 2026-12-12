import 'dotenv/config';
import { runSeed } from '../prisma/seed.ts';
import { prisma } from '../src/server/db.ts';
try { await runSeed(); console.log('Invitation platform metadata seeded.'); }
finally { await prisma.$disconnect(); }
