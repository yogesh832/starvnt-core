import { Router } from 'express';
import { AdminAuditLog } from '../models/AdminAuditLog.js';
import { AdminUser } from '../models/AdminUser.js';
import { AdminSession } from '../models/AdminSession.js';
import { invalidPermissions, isValidRolePreset, rolePresetPermissions } from '../constants/permissions.js';
import { hashPassword, passwordIssues } from '../../external/utils/password.js';
import { requireAdminAuth, requireRole } from '../middleware/requireAdminAuth.js';
import { recordAudit, auditContext } from '../utils/audit.js';

const router = Router();

// Every route below: authenticated SUPER_ADMIN only. Only SUPER_ADMIN can
// create/manage admins in V1 — regular admins cannot, even with permissions.
router.use(requireAdminAuth, requireRole('SUPER_ADMIN'));

// ── List admins ──────────────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const admins = await AdminUser.find({ removedAt: null }).sort({ createdAt: -1 });
    res.json({ admins: admins.map((a) => a.toSafeJSON()) });
  } catch (err) {
    next(err);
  }
});

// ── Create admin (role is forced to ADMIN — sole SUPER_ADMIN is seeded) ─────
router.post('/', async (req, res, next) => {
  try {
    const { fullName, email, password, roleKey = '', permissions = [], reason = '', idempotencyKey } =
      req.body || {};
    if (!fullName || !email || !password) {
      return res.status(400).json({ error: 'MISSING_FIELDS' });
    }
    const issues = passwordIssues(password);
    if (issues.length) return res.status(400).json({ error: 'WEAK_PASSWORD', issues });

    const normalizedRoleKey = String(roleKey || '').trim().toUpperCase();
    const assignedPermissions = normalizedRoleKey ? rolePresetPermissions(normalizedRoleKey) : permissions;
    if (normalizedRoleKey && !isValidRolePreset(normalizedRoleKey)) {
      return res.status(400).json({ error: 'INVALID_ROLE_PRESET' });
    }

    const invalid = invalidPermissions(assignedPermissions);
    if (invalid.length) return res.status(400).json({ error: 'INVALID_PERMISSIONS', invalid });

    const normalized = String(email).toLowerCase();
    if (await AdminUser.findOne({ email: normalized })) {
      return res.status(409).json({ error: 'EMAIL_IN_USE' });
    }

    const admin = await AdminUser.create({
      fullName,
      email: normalized,
      passwordHash: await hashPassword(password),
      role: 'ADMIN',
      roleKey: normalizedRoleKey,
      permissions: assignedPermissions,
      createdBy: req.admin._id,
    });

    await recordAudit({
      ...auditContext(req),
      action: 'ADMIN_CREATE',
      targetType: 'AdminUser',
      targetId: String(admin._id),
      toState: { email: admin.email, role: 'ADMIN', roleKey: normalizedRoleKey, permissions: assignedPermissions },
      reason,
      idempotencyKey,
    });

    res.status(201).json({ admin: admin.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// ── Update an admin's assigned role/permissions (from → to recorded) ─────────
router.patch('/:id/permissions', async (req, res, next) => {
  try {
    const { roleKey = '', permissions = [], reason = '', idempotencyKey } = req.body || {};
    const normalizedRoleKey = String(roleKey || '').trim().toUpperCase();
    if (normalizedRoleKey && !isValidRolePreset(normalizedRoleKey)) {
      return res.status(400).json({ error: 'INVALID_ROLE_PRESET' });
    }
    const assignedPermissions = normalizedRoleKey ? rolePresetPermissions(normalizedRoleKey) : permissions;
    if (!Array.isArray(assignedPermissions)) {
      return res.status(400).json({ error: 'PERMISSIONS_MUST_BE_ARRAY' });
    }
    const invalid = invalidPermissions(assignedPermissions);
    if (invalid.length) return res.status(400).json({ error: 'INVALID_PERMISSIONS', invalid });

    const admin = await AdminUser.findOne({ _id: req.params.id, removedAt: null });
    if (!admin) return res.status(404).json({ error: 'NOT_FOUND' });
    if (admin.role === 'SUPER_ADMIN') {
      return res.status(400).json({ error: 'CANNOT_EDIT_SUPER_ADMIN' });
    }

    const fromState = { roleKey: admin.roleKey || '', permissions: [...admin.permissions] };
    admin.roleKey = normalizedRoleKey;
    admin.permissions = assignedPermissions;
    await admin.save();

    await recordAudit({
      ...auditContext(req),
      action: 'PERMISSIONS_UPDATED',
      targetType: 'AdminUser',
      targetId: String(admin._id),
      fromState,
      toState: { roleKey: normalizedRoleKey, permissions: assignedPermissions },
      reason,
      idempotencyKey,
    });

    res.json({ admin: admin.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// ── Disable admin → invalidate ALL active sessions server-side ───────────────
router.post('/:id/disable', async (req, res, next) => {
  try {
    const admin = await AdminUser.findOne({ _id: req.params.id, removedAt: null });
    if (!admin) return res.status(404).json({ error: 'NOT_FOUND' });
    if (admin.role === 'SUPER_ADMIN') {
      return res.status(400).json({ error: 'CANNOT_DISABLE_SUPER_ADMIN' });
    }
    if (String(admin._id) === String(req.admin._id)) {
      return res.status(400).json({ error: 'CANNOT_DISABLE_SELF' });
    }
    if (admin.status === 'DISABLED') {
      return res.json({ admin: admin.toSafeJSON() }); // idempotent
    }

    const fromState = { status: admin.status };
    admin.status = 'DISABLED';
    await admin.save();
    await AdminSession.updateMany(
      { admin: admin._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );

    await recordAudit({
      ...auditContext(req),
      action: 'ADMIN_DISABLE',
      targetType: 'AdminUser',
      targetId: String(admin._id),
      fromState,
      toState: { status: 'DISABLED' },
      reason: req.body?.reason || '',
      idempotencyKey: req.body?.idempotencyKey,
    });

    res.json({ admin: admin.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// ── Re-enable admin ──────────────────────────────────────────────────────────
router.post('/:id/enable', async (req, res, next) => {
  try {
    const admin = await AdminUser.findOne({ _id: req.params.id, removedAt: null });
    if (!admin) return res.status(404).json({ error: 'NOT_FOUND' });
    if (String(admin._id) === String(req.admin._id)) {
      return res.status(400).json({ error: 'CANNOT_MODIFY_SELF' });
    }
    if (admin.status === 'ACTIVE') return res.json({ admin: admin.toSafeJSON() });

    const fromState = { status: admin.status };
    admin.status = 'ACTIVE';
    await admin.save();

    await recordAudit({
      ...auditContext(req),
      action: 'ADMIN_ENABLE',
      targetType: 'AdminUser',
      targetId: String(admin._id),
      fromState,
      toState: { status: 'ACTIVE' },
      reason: req.body?.reason || '',
      idempotencyKey: req.body?.idempotencyKey,
    });

    res.json({ admin: admin.toSafeJSON() });
  } catch (err) {
    next(err);
  }
});

// Removal retires the login and keeps the identity referenced by audit history.
router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (id === String(req.admin._id)) return res.status(400).json({ error: 'CANNOT_REMOVE_SELF' });

    const outcome = await AdminUser.db.transaction(async session => {
      const admin = await AdminUser.findById(id).session(session);
      if (!admin) return 'NOT_FOUND';
      if (admin.role === 'SUPER_ADMIN') return 'CANNOT_REMOVE_SUPER_ADMIN';
      if (admin.removedAt) return 'REMOVED';

      const removedAt = new Date();
      const fromState = { email: admin.email, role: admin.role, roleKey: admin.roleKey, status: admin.status };
      admin.removedAt = removedAt;
      admin.status = 'DISABLED';
      await admin.save({ session });
      await AdminSession.updateMany({ admin: admin._id, revokedAt: null }, { $set: { revokedAt: removedAt } }, { session });
      await AdminAuditLog.create([{
        ...auditContext(req),
        action: 'ADMIN_REMOVE',
        targetType: 'AdminUser',
        targetId: String(admin._id),
        fromState,
        toState: { status: admin.status, removedAt },
        reason: String(req.body?.reason || '').trim().slice(0, 1000),
      }], { session });
      return 'REMOVED';
    });
    if (outcome === 'NOT_FOUND') return res.status(404).json({ error: outcome });
    if (outcome !== 'REMOVED') return res.status(400).json({ error: outcome });
    return res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
