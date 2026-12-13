import { publicOffersRoutes, customerOffersRoutes, adminOffersRoutes } from './offers/routes.js';
import { nearbyCustomerRoutes, nearbyVendorRoutes, nearbyAdminRoutes } from './locationCommerce/routes.js';
import revenueCrmRoutes from './admin/routes/revenueCrm.routes.js';
import growthProspectRoutes from './admin/routes/growthProspects.routes.js';
import growthContentRoutes from './admin/routes/growthContent.routes.js';
import { adminAgreementRoutes } from './foundation/agreement.routes.js';
import vendorCollaborationRoutes from './external/routes/eventCollaboration.routes.js';
import adminModerationRoutes from './admin/routes/eventModeration.routes.js';
import adminWorkflowRoutes from './admin/routes/bookingWorkflow.routes.js';
import vendorWorkflowRoutes from './external/routes/bookingWorkflow.routes.js';
import express from 'express';
import { customerDiscovery, adminDiscoveryRewards } from './experience/discoveryRewards.routes.js';
import { experiencePublicRoutes, experienceCustomerRoutes, experienceAdminRoutes } from './experience/routes.js';
import { foundationCustomerRoutes, foundationAdminRoutes } from './foundation/routes.js';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import crypto from 'crypto';
import { config } from './config.js';

import externalAuthRoutes from './external/routes/auth.routes.js';
import vendorRoutes from './external/routes/vendor.routes.js';
import commercialRoutes from './external/routes/commercial.routes.js';
import transactionRoutes from './external/routes/transaction.routes.js';
import portfolioRoutes from './external/routes/portfolio.routes.js';
import { publicVendorIdentityRoutes } from './external/routes/vendorIdentity.routes.js';
import { adminLearningRoutes } from './learning/routes.js';
import { adminMeetingRoutes } from './learning/meetingRoutes.js';
import aiRoutes from './external/routes/ai.routes.js';
import { requireExternalAuth, requireAccountType } from './external/middleware/requireExternalAuth.js';
import { customerRouter, auraRouter, internalRouter, webhookRouter } from './customer/routes/index.js';
import { publicEventMediaRoutes } from './customer/routes/eventMedia.routes.js';

import adminAuthRoutes from './admin/routes/auth.routes.js';
import adminAvailabilityRoutes from './admin/routes/availability.routes.js';
import adminUsersRoutes from './admin/routes/users.routes.js';
import adminPermissionsRoutes from './admin/routes/permissions.routes.js';
import adminAuditRoutes from './admin/routes/audit.routes.js';
import adminAutomationRoutes from './admin/routes/automation.routes.js';
import adminOperationsRoutes from './admin/routes/operations.routes.js';
import adminEventsRoutes from './admin/routes/events.routes.js';
import adminDisputesRoutes from './admin/routes/disputes.routes.js';
import adminPolicyRoutes from './admin/routes/policy.routes.js';
import adminSettingsRoutes from './admin/routes/settings.routes.js';
import adminReportsRoutes from './admin/routes/reports.routes.js';
import adminExternalUsersRoutes from './admin/routes/external-users.routes.js';
import adminCouponsRoutes from './admin/routes/coupons.routes.js';
import { requireAdminAuth, requirePermission } from './admin/middleware/requireAdminAuth.js';
import { metricsMiddleware, renderPrometheusMetrics } from './metrics.js';
import { pushRoutes } from './notifications/push.routes.js';
import adminProposalStudioRoutes from './proposals/routes.admin.js';
import { vendorAgreementRoutes, customerProposalRoutes, customerReferenceRoutes } from './proposals/routes.external.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigins, credentials: true }));
  app.use((req, res, next) => {
    const incoming = req.headers['x-request-id'] || req.headers['x-correlation-id'];
    req.requestId = String(incoming || crypto.randomUUID()).slice(0, 120);
    res.setHeader('X-Request-Id', req.requestId);
    next();
  });
  if (config.requestLoggingEnabled) {
    app.use((req, res, next) => {
      const started = Date.now();
      res.on('finish', () => {
        const ms = Date.now() - started;
        console.log(JSON.stringify({
          level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
          type: 'http_request',
          requestId: req.requestId,
          method: req.method,
          path: req.originalUrl.replace(/(\/api\/experience\/)[^/?]+/, '$1[redacted]'),
          status: res.statusCode,
          durationMs: ms,
          ip: req.ip,
        }));
      });
      next();
    });
  }
  // Payment webhooks need the raw body for signature checks: before express.json().
  app.use('/api/webhooks', webhookRouter);
  app.use(express.json({ limit: '100mb' }));
  app.use(express.urlencoded({ limit: '100mb', extended: true }));
  app.use(cookieParser());
  if (config.metricsEnabled) app.use(metricsMiddleware);

  app.get('/api/health', (req, res) =>
    res.json({ ok: true, domains: ['EXTERNAL', 'ADMIN'] })
  );

  if (config.enableDevTools) {
    app.all('/api/test/echo', (req, res) => {
      res.json({
        ok: true,
        timestamp: Date.now(),
        method: req.method,
        query: req.query,
        body: req.body,
        serverTime: new Date().toISOString()
      });
    });
  }

  app.get('/metrics', (req, res) => {
    if (!config.metricsEnabled) return res.status(404).json({ error: 'NOT_FOUND' });
    res.type('text/plain; version=0.0.4').send(renderPrometheusMetrics());
  });

  // ── EXTERNAL domain: single auth for Customers + Vendors ──────────────────
  app.use('/api/auth', externalAuthRoutes);
  app.use('/api/wedding-offers', publicOffersRoutes);
  app.use('/api/customer/wedding-offers', customerOffersRoutes);
  if (process.env.NODE_ENV !== 'production' || process.env.ADMIN_PANEL_ENABLED === 'true') app.use('/api/admin/wedding-offers', adminOffersRoutes);
  app.use('/api/push', pushRoutes('external'));
  // The Vendor OS image enables its authenticated admin API. Other production images default to off.
  const adminApiEnabled = process.env.NODE_ENV !== 'production' || process.env.ADMIN_PANEL_ENABLED === 'true';
  if (adminApiEnabled) app.use('/api/admin/push', pushRoutes('admin'));

  // Product-surface probes — prove domain isolation + account-type gating.
  app.get('/api/customer/me', requireExternalAuth, requireAccountType('CUSTOMER'), (req, res) => {
    res.json({ ok: true, user: req.externalUser.toSafeJSON() });
  });
  app.get('/api/vendor/me', requireExternalAuth, requireAccountType('VENDOR'), (req, res) => {
    res.json({ ok: true, user: req.externalUser.toSafeJSON() });
  });
  // Proposal Studio: customer proposals + vendor agreements (path-scoped auth).
  app.use('/api/customer', customerProposalRoutes);
  app.use('/api/customer', customerReferenceRoutes);
  app.use('/api/vendor', vendorAgreementRoutes);
  // Customer App + Aura+ (events, plan, chat)
  app.use('/api/customer', customerRouter);
  app.use('/api/event-publications', publicEventMediaRoutes);
  app.use('/api/customer', foundationCustomerRoutes);
  app.use('/api/customer', experienceCustomerRoutes);
  app.use('/api/customer', customerDiscovery);
  app.use('/api/experience', experiencePublicRoutes);
  app.use('/api/aura', auraRouter);
  app.use('/api/internal', internalRouter);

  if (adminApiEnabled) app.use('/api/admin/crm', revenueCrmRoutes);
  if (adminApiEnabled) app.use('/api/admin/growth/prospects', growthProspectRoutes);
  if (adminApiEnabled) app.use('/api/admin/growth/content', growthContentRoutes);
  app.use('/api/vendor/collaboration', vendorCollaborationRoutes);
  if (adminApiEnabled) app.use('/api/admin/collaboration', adminModerationRoutes);
  app.use('/api/vendor/workflow', vendorWorkflowRoutes);
  if (adminApiEnabled) app.use('/api/admin/workflow', adminWorkflowRoutes);
  app.use('/api/customer/nearby', nearbyCustomerRoutes);
  app.use('/api/vendor/nearby', nearbyVendorRoutes);
  if (adminApiEnabled) app.use('/api/admin/location-commerce', nearbyAdminRoutes);
  app.use('/api/vendor', vendorRoutes);
  app.use('/api/commercial', commercialRoutes);
  app.use('/api', transactionRoutes);
  app.use('/api', portfolioRoutes);
  app.use('/api', publicVendorIdentityRoutes);
  app.use('/api/ai', aiRoutes);

  // ── INTERNAL ADMIN domain: separate auth + RBAC ───────────────────────────
  if (adminApiEnabled) app.use('/api/admin/auth', adminAuthRoutes);
  if (adminApiEnabled) app.use('/api/admin/foundation', foundationAdminRoutes);
  if (adminApiEnabled) app.use('/api/admin/vendor-compliance', adminAgreementRoutes);
  if (adminApiEnabled) app.use('/api/admin/experience', experienceAdminRoutes);
  if (adminApiEnabled) app.use('/api/admin/discovery-rewards', adminDiscoveryRewards);
  if (adminApiEnabled) app.use('/api/admin/academy', adminLearningRoutes);
  if (adminApiEnabled) app.use('/api/admin/growth-meetings', adminMeetingRoutes);
  if (adminApiEnabled) app.use('/api/admin/availability', adminAvailabilityRoutes);
  if (adminApiEnabled) app.use('/api/admin/users', adminUsersRoutes);
  if (adminApiEnabled) app.use('/api/admin/permissions', adminPermissionsRoutes);
  if (adminApiEnabled) app.use('/api/admin/audit', adminAuditRoutes);
  if (adminApiEnabled) app.use('/api/admin/automation', adminAutomationRoutes);
  if (adminApiEnabled) app.use('/api/admin/operations', adminOperationsRoutes);
  if (adminApiEnabled) app.use('/api/admin/events', adminEventsRoutes);
  if (adminApiEnabled) app.use('/api/admin/disputes', adminDisputesRoutes);
  if (adminApiEnabled) app.use('/api/admin/policy', adminPolicyRoutes);
  if (process.env.NODE_ENV !== 'production') app.use('/api/admin/proposal-studio', adminProposalStudioRoutes);
  if (adminApiEnabled) app.use('/api/admin/settings', adminSettingsRoutes);
  if (adminApiEnabled) app.use('/api/admin/reports', adminReportsRoutes);
  if (adminApiEnabled) app.use('/api/admin/external-users', adminExternalUsersRoutes);
  if (adminApiEnabled) app.use('/api/admin/coupons', requireAdminAuth, adminCouponsRoutes);

  // Admin probe — requires admin session AND analytics.read (SUPER_ADMIN bypass).
  if (adminApiEnabled) app.get(
    '/api/admin/ping',
    requireAdminAuth,
    requirePermission('analytics.read'),
    (req, res) => res.json({ ok: true, admin: req.admin.toSafeJSON() })
  );

  // 404 + error handler — no stack leakage.
  app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND' }));
  app.use((err, req, res, next) => {
    if (err?.code === 'CHAT_DELIVERY_UNAVAILABLE' && err?.statusCode === 503) return res.status(503).json({ error: 'CHAT_DELIVERY_UNAVAILABLE', message: 'Not delivered right now. Please retry in a moment.' });
    console.error('[server]', err);
    const status = err.statusCode || err.status || (err.name === 'CastError' ? 404 : err.name === 'ValidationError' ? 400 : 500);
    res.status(status).json({ error: status >= 500 ? 'INTERNAL_ERROR' : err.code || 'INVALID_REQUEST', message: status >= 500 ? 'Something went wrong. Please retry.' : err.message });
  });

  return app;
}
