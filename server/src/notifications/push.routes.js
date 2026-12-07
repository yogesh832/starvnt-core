import { Router } from "express";
import crypto from "node:crypto";
import rateLimit from "express-rate-limit";
import { config } from "../config.js";
import { requireExternalAuth } from "../external/middleware/requireExternalAuth.js";
import { activeAccountType } from "../external/models/ExternalUser.js";
import { requireAdminAuth } from "../admin/middleware/requireAdminAuth.js";
import { PushJob, PushSubscription } from "./push.models.js";
import { registration } from "./push.contract.js";
import { wakePushWorker } from "./push.worker.js";

const installationPattern = /^[0-9a-f-]{36}$/i;
const testWindow = 5 * 60 * 1000;
const pushConfigured = () => config.pushEnabled && Boolean(config.pushProjectId);

export function pushRoutes(domain) {
  const router = Router();
  router.use(domain === "admin" ? requireAdminAuth : requireExternalAuth);
  router.use(
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );
  function currentDevice(req) {
    const owner = domain === "admin" ? req.admin : req.externalUser;
    const session = domain === "admin" ? req.adminSession : req.externalSession;
    const surface = domain === "admin" ? "ADMIN" : activeAccountType(owner);
    return {
      domain, surface, ownerId: owner._id, sessionId: session._id,
      audienceId: surface === "VENDOR" ? owner.vendorOrganization : owner._id,
      installationId: req.params.installationId, projectId: config.pushProjectId,
      expiresAt: { $gt: new Date() },
    };
  }
  router.get("/devices/:installationId/status", async (req, res, next) => {
    try {
      if (!installationPattern.test(req.params.installationId)) return res.status(400).json({ error: "INVALID_INSTALLATION" });
      res.set("Cache-Control", "no-store");
      if (!pushConfigured()) return res.json({ configured: false, registered: false });
      const binding = await PushSubscription.findOne(currentDevice(req)).select("bindingId enabled").lean();
      const test = binding && await PushJob.findOne({
        subscription: binding._id, bindingId: binding.bindingId, sourceId: /^device-test:/,
        expiresAt: { $gt: new Date() },
      }).sort({ createdAt: -1 }).select("status lastError createdAt updatedAt").lean();
      res.json({
        configured: true, registered: binding?.enabled === true,
        test: test ? { status: test.status, error: test.lastError, queuedAt: test.createdAt, updatedAt: test.updatedAt } : null,
      });
    } catch (err) { next(err); }
  });
  router.post("/devices/:installationId/test", async (req, res, next) => {
    try {
      if (!pushConfigured()) return res.status(503).json({ error: "PUSH_NOT_CONFIGURED" });
      if (!installationPattern.test(req.params.installationId)) return res.status(400).json({ error: "INVALID_INSTALLATION" });
      const binding = await PushSubscription.findOne({ ...currentDevice(req), enabled: true }).select("bindingId").lean();
      if (!binding) return res.status(409).json({ error: "PUSH_DEVICE_NOT_REGISTERED" });
      const now = Date.now();
      const key = {
        subscription: binding._id, bindingId: binding.bindingId,
        sourceId: `device-test:${Math.floor(now / testWindow)}`,
      };
      let job;
      try {
        job = await PushJob.findOneAndUpdate(key, { $setOnInsert: {
          type: "device_push_test", purpose: "TRANSACTIONAL", status: "QUEUED",
          title: "STARVNT notification test", body: "Push delivery reached this installation.",
          nextAttemptAt: new Date(now), expiresAt: new Date(now + 60 * 60 * 1000),
        } }, { upsert: true, new: true }).select("status").lean();
      } catch (err) {
        if (err.code !== 11000) throw err;
        job = await PushJob.findOne(key).select("status").lean();
        if (!job) throw err;
      }
      wakePushWorker();
      res.status(202).json({ status: job.status });
    } catch (err) { next(err); }
  });
  router.post("/devices", async (req, res, next) => {
    try {
      if (!pushConfigured())
        return res.status(503).json({ error: "PUSH_NOT_CONFIGURED" });
      const owner = domain === "admin" ? req.admin : req.externalUser;
      const session =
        domain === "admin" ? req.adminSession : req.externalSession;
      const surface = domain === "admin" ? "ADMIN" : activeAccountType(owner);
      const identity = {
        domain,
        ownerId: owner._id,
        sessionId: session._id,
        surface,
        audienceId: surface === "VENDOR" ? owner.vendorOrganization : owner._id,
      };
      const input = registration(
        req.body || {},
        identity,
        config.pushProjectId,
      );
      const filter = { domain, installationId: input.installationId };
      const existing = await PushSubscription.findOne(filter).lean();
      const same =
        existing?.enabled &&
        String(existing.ownerId) === String(owner._id) &&
        String(existing.sessionId) === String(session._id) &&
        existing.surface === surface;
      const now = new Date();
      const sessionCreatedAt = session?.createdAt ? new Date(session.createdAt).getTime() : NaN;
      const freshLogin = Number.isFinite(sessionCreatedAt) && now.getTime() - sessionCreatedAt >= 0 && now.getTime() - sessionCreatedAt < 120000;
      const boundAt = freshLogin ? new Date(sessionCreatedAt - 1000) : now;
      const update = {
        ...input,
        enabled: true,
        disabledReason: "",
        lastSeenAt: now,
        expiresAt: session.expiresAt,
        ...(same
          ? {}
          : { bindingId: crypto.randomUUID(), boundAt, cursor: {} }),
      };
      // A refreshed provider token replaces the previous installation token for this domain.
      await PushSubscription.deleteMany({
        domain,
        token: input.token,
        installationId: { $ne: input.installationId },
      });
      const saved = await PushSubscription.findOneAndUpdate(
        filter,
        { $set: update },
        { upsert: true, new: true, runValidators: true },
      );
      wakePushWorker();
      res.json({ ok: true, bindingId: saved.bindingId });
    } catch (err) {
      if (err.status)
        return res.status(err.status).json({ error: err.code || "INVALID_PUSH_REGISTRATION", message: err.message });
      if (err.code === 11000)
        return res.status(409).json({ error: "PUSH_REGISTRATION_CONFLICT" });
      next(err);
    }
  });
  router.delete("/devices/:installationId", async (req, res, next) => {
    try {
      const owner = domain === "admin" ? req.admin : req.externalUser;
      await PushSubscription.updateOne(
        {
          domain,
          installationId: req.params.installationId,
          ownerId: owner._id,
          bindingId: req.body?.bindingId || "",
        },
        { $set: { enabled: false, disabledReason: "USER_DISABLED" } },
      );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });
  return router;
}
