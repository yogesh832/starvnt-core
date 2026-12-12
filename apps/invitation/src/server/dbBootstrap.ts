import { prisma } from './db.ts';
import { ensureInvitationIndexes } from './mongoIndexes.ts';
import { runSeed } from '../../prisma/seed.ts';

/** Prepare only invitation collections. No SQL migrations or database resets. */
export async function ensureDatabaseReady(): Promise<void> {
  await prisma.$connect();
  await prisma.$runCommandRaw({ ping: 1 });
  await ensureInvitationIndexes();
  const [themes, roles, campaigns] = await Promise.all([
    prisma.weddingTheme.count(), prisma.role.count(), prisma.rewardCampaign.count(),
  ]);
  if (!themes || !roles || !campaigns) await runSeed();
}
