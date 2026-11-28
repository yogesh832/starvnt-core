import rateLimit from 'express-rate-limit';
import { customerLiveUpdates } from './liveUpdates.routes.js';
import { handleRazorpayBankWebhook } from '../../external/services/razorpayBankVerification.service.js';
import { readCustomerFeedback, saveCustomerFeedback } from '../../common/customerFeedback.service.js';
import { profilePictureRoutes } from './profilePicture.routes.js';
import { eventCircleRoutes } from './eventCircle.routes.js';
import { eventMediaRoutes } from './eventMedia.routes.js';
import { bookingWorkflowRoutes } from './bookingWorkflow.routes.js';
import { notificationPreferencesRoutes } from '../../notifications/preferences.routes.js';
import express, { Router } from 'express';
import { requireCustomer } from '../middleware/requireCustomer.js';
import { requireInternal, requireInternalPermission as ip } from '../middleware/requireInternal.js';
import { asyncHandler as h, jsonErrorHandler } from '../utils/http.js';
import * as c from '../controllers/customer.controller.js';
import * as a from '../controllers/aura.controller.js';
import * as i from '../controllers/internal.controller.js';

/** /api/customer/* — Customer App API. Every route is customer-authenticated. */
export const customerRouter = Router();
customerRouter.use(requireCustomer);
const locationSearchLimiter = rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });
customerRouter.get('/locations/search', locationSearchLimiter, h(c.searchLocations));
customerRouter.use(eventCircleRoutes);
customerRouter.use(eventMediaRoutes);
customerRouter.use(bookingWorkflowRoutes);
customerRouter.use(profilePictureRoutes);
customerRouter.use(notificationPreferencesRoutes('CUSTOMER'));
customerRouter.get('/feedback', h(async (req, res) => {
  res.json({ ok: true, feedback: await readCustomerFeedback(req.externalUser._id, req.query) });
}));
customerRouter.post('/feedback', h(async (req, res) => {
  res.json({ ok: true, feedback: await saveCustomerFeedback(req.externalUser._id, req.body || {}) });
}));
customerRouter.get('/profile', h(c.getProfile));
customerRouter.patch('/profile', h(c.patchProfile));
customerRouter.get('/home', h(c.home));
customerRouter.get('/plan-options', h(c.planOptions));
customerRouter.get('/updates', h(c.updates));
customerRouter.get('/messages/live', customerLiveUpdates);
customerRouter.get('/messages/threads/:threadId', h(c.readThreadMessages));
customerRouter.post('/messages/threads/:threadId', h(c.postThreadMessage));
customerRouter.get('/notifications', h(c.notifications));
customerRouter.post('/notifications/read-all', h(c.readAll));
customerRouter.post('/notifications/:id/read', h(c.readOne));
customerRouter.get('/documents', h(c.documents));
customerRouter.post('/documents/contracts', h(c.createContractDocument));
customerRouter.get('/documents/:documentId/download', h(c.downloadDocument));
customerRouter.get('/favorites', h(c.favorites));
customerRouter.post('/favorites', h(c.saveFavorite));
customerRouter.delete('/favorites/:favoriteId', h(c.removeFavorite));

customerRouter.get('/events', h(c.listEvents));
customerRouter.post('/event-drafts', h(c.createPlanningDraft));
customerRouter.get('/events/:id/planning-draft', h(c.getPlanningDraft));
customerRouter.put('/events/:id/planning-draft', h(c.savePlanningDraft));
customerRouter.post('/events', h(c.createEvent));
customerRouter.get('/events/:id', h(c.getEvent));
customerRouter.patch('/events/:id', h(c.patchEvent));
customerRouter.delete('/events/:id', h(c.deleteEvent));
customerRouter.post('/events/:id/confirm', h(c.confirmEvent));
customerRouter.get('/events/:id/dashboard', h(c.dashboard));
customerRouter.get('/events/:id/financial-truth', h(c.financialTruth));
customerRouter.get('/events/:id/history', h(c.history));

customerRouter.get('/events/:id/requirements', h(c.listRequirements));
customerRouter.post('/events/:id/requirements/:category/confirm', h(c.confirmRequirement));
customerRouter.patch('/events/:id/requirements/:category', h(c.patchRequirement));
customerRouter.post('/events/:id/requirements/:category/select', h(c.selectOption));

customerRouter.get('/events/:id/services', h(c.services));
customerRouter.get('/events/:id/services/compare', h(c.compare));
customerRouter.get('/events/:id/services/:serviceId', h(c.serviceDetail));

customerRouter.get('/events/:id/quotes', h(c.listQuotes));
customerRouter.post('/events/:id/vendor-quote-requests', h(c.requestVendorQuotes));
customerRouter.post('/events/:id/quotes', h(c.createQuote));
customerRouter.get('/quotes/:quoteId', h(c.getQuote));
customerRouter.post('/quotes/:quoteId/accept', h(c.acceptQuote));

customerRouter.get('/events/:id/reservations', h(c.bookings));
customerRouter.get('/events/:id/bookings', h(c.bookings));
customerRouter.post('/bookings/:id/verify-completion', h(c.verifyBookingCompletion));
customerRouter.delete('/bookings/:id', h(c.cancelBooking));
customerRouter.post('/events/:id/reservations/:rid/coupon-preview', h(c.previewCoupon));
customerRouter.post('/events/:id/reservations/:rid/pay', h(c.pay));
if (process.env.ENABLE_QA_PAYMENT_BYPASS === 'true' && process.env.NODE_ENV !== 'production') {
  customerRouter.post('/events/:id/reservations/:rid/dev-success-payment', h(c.devVerifyReservationPayment));
}
customerRouter.post('/events/:id/payments/:pid/checkout-complete', h(c.checkoutComplete));
customerRouter.post('/events/:id/payments/:pid/reconcile', h(c.reconcilePayment));
customerRouter.get('/events/:id/event-day', h(c.eventDay));

customerRouter.get('/events/:id/circle', h(c.circle));
customerRouter.get('/events/:id/messages', h(c.listMessages));
customerRouter.post('/events/:id/messages', h(c.postMessage));
customerRouter.use(jsonErrorHandler);

/** /api/aura/* — Aura+ chat. */
export const auraRouter = Router();
auraRouter.use(requireCustomer);
auraRouter.get('/sessions/:sid', h(a.getSession));
auraRouter.post('/chat', h(a.chat));
auraRouter.use(jsonErrorHandler);

/** /api/internal/* — ops + admin simulation, x-internal-key only. */
export const internalRouter = Router();
internalRouter.use(requireInternal);
internalRouter.post('/ops/payments/:id/verify', ip('payments.approve'), h(i.verifyPayment));
internalRouter.post('/ops/events/:id/messages', ip('operations.manage'), h(i.message));
internalRouter.post('/ops/bookings/:id/execution', ip('execution.update'), h(i.execution));
internalRouter.post('/ops/events/:id/complete', ip('execution.manage'), h(i.complete));
internalRouter.post('/admin/simulate-vendor-cancellation', ip('bookings.cancel'), h(i.simulateVendorCancellation));
internalRouter.post('/admin/reset', ip('settings.update'), h(i.reset));
internalRouter.use(jsonErrorHandler);

/**
 * /api/webhooks/* — mounted BEFORE express.json(): the signature is
 * computed over the raw body.
 */
export const webhookRouter = Router();
webhookRouter.post('/razorpay', express.raw({ type: '*/*', limit: '1mb' }), h(i.razorpayWebhook));
webhookRouter.post('/razorpayx', express.raw({ type: '*/*', limit: '1mb' }), h(async (req, res) => res.json(await handleRazorpayBankWebhook(req.body, req.headers))));
webhookRouter.use(jsonErrorHandler);
