import { prisma } from './db.ts';
import type { SessionTokenPayload } from './authMiddleware.ts';

/**
 * Object-Level Event Authorization:
 * - Super Admin has platform-wide access.
 * - Event Owner has full access.
 * - Active Organization Members with matching role permission have delegated access.
 */
export async function assertEventAccess(
  eventId: string,
  user: SessionTokenPayload,
  requiredPermission: string = 'events:read'
): Promise<{ allowed: boolean; isOwner: boolean; event: { id: string; ownerId: string; organizationId: string | null; slug: string; titleEn: string } | null }> {
  const event = await prisma.event.findFirst({
    where: { id: eventId, archivedAt: null },
    select: { id: true, ownerId: true, organizationId: true, slug: true, titleEn: true },
  });
  if (!event) return { allowed: false, isOwner: false, event: null };
  if (user.role === 'SUPER_ADMIN') return { allowed: true, isOwner: true, event };
  if (event.ownerId === user.sub) return { allowed: true, isOwner: true, event };

  if (event.organizationId) {
    const membership = await prisma.membership.findFirst({
      where: {
        userId: user.sub,
        organizationId: event.organizationId,
        status: 'ACTIVE',
      },
      include: {
        role: {
          include: {
            rolePermissions: { include: { permission: true } },
          },
        },
      },
    });
    if (membership) {
      const perms = new Set(membership.role.rolePermissions.map((rp) => rp.permission.key));
      if (perms.has(requiredPermission)) {
        return { allowed: true, isOwner: false, event };
      }
    }
  }

  return { allowed: false, isOwner: false, event };
}

export async function getUserEffectivePermissions(userId: string, role: string): Promise<string[]> {
  if (role === 'SUPER_ADMIN') {
    const all = await prisma.permission.findMany({ select: { key: true } });
    return all.map((p) => p.key);
  }

  const mappedRoleKey = role === 'VENDOR' ? 'VENDOR_OWNER' : role === 'PLANNER' ? 'EVENT_PLANNER' : 'HOST_OWNER';
  const baseRole = await prisma.role.findUnique({
    where: { key: mappedRoleKey },
    include: { rolePermissions: { include: { permission: true } } },
  });

  const keys = new Set<string>();
  for (const rp of baseRole?.rolePermissions || []) {
    keys.add(rp.permission.key);
  }

  const memberships = await prisma.membership.findMany({
    where: { userId, status: 'ACTIVE' },
    include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
  });
  for (const m of memberships) {
    for (const rp of m.role.rolePermissions) {
      keys.add(rp.permission.key);
    }
  }

  return Array.from(keys).sort();
}
