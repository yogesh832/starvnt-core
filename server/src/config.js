import { partnerPortalOrigin, isLegacyPartnerHost } from '../../shared/portalBranding.js';
import dotenv from "dotenv";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { VENDOR_QR_ENABLED } from "./common/vendorQrRelease.js";

// Also load the server's env file when Node is launched from the repository
// root. Existing process / working-directory settings keep their precedence.
if (process.env.STARVNT_ENV_FILE) {
  // An explicit QA environment must not inherit credentials from server/.env.
  dotenv.config({ path: resolve(process.cwd(), process.env.STARVNT_ENV_FILE) });
} else {
  dotenv.config();
  dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
}

function parseOrigins(value) {
  const origins = (value || 'http://localhost:5173').split(',').map(origin => origin.trim()).filter(Boolean);
  // Approved customer auth test deployment. Origin headers contain the host,
  // not its /test-auth path; keep this exact host even when CLIENT_ORIGINS is
  // supplied by the production server's private environment file.
  origins.push('https://starvnt-core-sp5l.vercel.app');
  for (const portal of [process.env.CUSTOMER_PORTAL_URL || 'https://starvnt-core.vercel.app', partnerPortalOrigin(process.env.VENDOR_PORTAL_URL)]) {
    try { const url = new URL(portal); if (['https:', 'http:'].includes(url.protocol)) origins.push(url.origin); } catch { /* Ignore invalid configured origins. */ }
  }
  // Include common deployment preview domains
  for (const extra of ['https://starvnt-core-sp5l.vercel.app']) {
    origins.push(extra);
  }
  return [...new Set(origins)].filter(origin => { try { return !isLegacyPartnerHost(new URL(origin).hostname); } catch { return false; } });
}

export function devToolsAllowed(env = process.env) {
  if (String(env.NODE_ENV || '').toLowerCase() === 'production') return false;
  return env.ENABLE_DEV_TOOLS === 'true' || (env.ENABLE_DEV_TOOLS !== 'false');
}

const isProduction = process.env.NODE_ENV === "production";
const cookieSecure =
  process.env.COOKIE_SECURE === undefined
    ? isProduction
    : String(process.env.COOKIE_SECURE).toLowerCase() === "true";

/**
 * ONE server, TWO identity domains.
 *
 * EXTERNAL (Customers + Vendors) and INTERNAL (Admin + Super Admin) each use:
 *   - their own database   (MONGO_URI_EXTERNAL / MONGO_URI_ADMIN)
 *   - their own JWT secret (JWT_EXTERNAL_SECRET / JWT_ADMIN_SECRET)
 *   - their own token audience + session cookie
 * so a token from one domain can never be replayed against the other.
 */
export const config = {
  vendorQrEnabled: VENDOR_QR_ENABLED,
  customerPortalUrl: process.env.CUSTOMER_PORTAL_URL || 'https://starvnt-core.vercel.app',
  vendorPortalUrl: partnerPortalOrigin(process.env.VENDOR_PORTAL_URL),
  pushEnabled: String(process.env.PUSH_ENABLED || '').toLowerCase() === 'true',
  pushProjectId: process.env.EXPO_EAS_PROJECT_ID || process.env.EXPO_PUBLIC_EAS_PROJECT_ID || '',
  expoPushAccessToken: process.env.EXPO_PUSH_ACCESS_TOKEN || '',
  pushWorkerIntervalMs: Math.max(5000, Number(process.env.PUSH_WORKER_INTERVAL_MS) || 15000),
  port: Number(process.env.PORT || 4000),
  clientOrigins: parseOrigins(process.env.CLIENT_ORIGINS),
  cookieSecure,
  cookieDomain: process.env.COOKIE_DOMAIN || "",
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS || 12),

  issuer: "starvnt",

  // ── External domain ──
  mongoUriExternal: process.env.MONGO_URI_EXTERNAL || "",
  jwtSecret: process.env.JWT_EXTERNAL_SECRET || "external-dev-only-secret",
  audience: "starvnt-external",
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || "15m",
  refreshTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS || 30),
  refreshCookieName: process.env.REFRESH_COOKIE_NAME || "starvnt_ext_rt",

  // ── Internal admin domain ──
  mongoUriAdmin: process.env.MONGO_URI_ADMIN || "",
  adminJwtSecret: process.env.JWT_ADMIN_SECRET || "admin-dev-only-secret",
  adminAudience: "starvnt-admin",
  adminAccessTokenTtl: process.env.ADMIN_ACCESS_TOKEN_TTL || "15m",
  adminRefreshTtlDays: Number(process.env.ADMIN_REFRESH_TOKEN_TTL_DAYS || 7),
  adminRefreshCookieName: process.env.ADMIN_REFRESH_COOKIE_NAME || "starvnt_admin_rt",
  adminAuthRateLimit: Number(process.env.ADMIN_AUTH_RATE_LIMIT || 10),
  // Password sign-in is the default; MFA can still be explicitly enabled.
  adminMfaRequiredForSuperAdmin: String(process.env.ADMIN_MFA_REQUIRED_FOR_SUPER_ADMIN || "").toLowerCase() === "true",
  adminMfaIssuer: process.env.ADMIN_MFA_ISSUER || "STARVNT Core",

  // ── Super admin bootstrap ──
  superAdminName: process.env.SUPER_ADMIN_NAME || "STARVNT Super Admin",
  superAdminEmail: (process.env.SUPER_ADMIN_EMAIL || "").toLowerCase(),
  superAdminPassword: process.env.SUPER_ADMIN_PASSWORD || "",

  // ── Google OAuth ──
  googleClientId: process.env.GOOGLE_CLIENT_ID || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || "",

  // ── MSG91 OTP ──
  msg91AuthKey: process.env.MSG91_AUTHKEY || "",
  msg91OtpTemplateId: process.env.MSG91_OTP_TEMPLATE_ID || "",
  msg91SenderId: process.env.MSG91_SENDER_ID || "STRVNT",
  msg91WidgetId: process.env.MSG91_WIDGET_ID || "",
  msg91WidgetToken: process.env.MSG91_WIDGET_TOKEN || "",
  msg91EmailTemplateId: process.env.MSG91_EMAIL_TEMPLATE_ID || "",
  msg91EmailFrom: process.env.MSG91_EMAIL_FROM || "no-reply@starvnt.com",

  // ── Direct SMTP Email OTP ──
  emailServerHost: process.env.EMAIL_SERVER_HOST || "",
  emailServerPort: Number(process.env.EMAIL_SERVER_PORT || 587),
  emailServerUser: process.env.EMAIL_SERVER_USER || "",
  emailServerPassword: (process.env.EMAIL_SERVER_PASSWORD || "").replace(
    /\s+/g,
    "",
  ),
  emailFrom: process.env.EMAIL_FROM || process.env.EMAIL_SERVER_USER || "",

  // ── Resend Email OTP ──
  resendApiKey: process.env.RESEND_API_KEY || process.env.RESEND_KEY || "",
  resendSenderEmail: process.env.RESEND_SENDER_EMAIL || "no-reply@starvnt.com",

  // Store-review access is limited to one external customer identity.
  appReviewEmail: (process.env.APP_REVIEW_EMAIL || "").trim().toLowerCase(),
  appReviewOtp: process.env.APP_REVIEW_OTP || "",

  // ── Production keep-alive for Render free instances ──
  keepAliveUrl:
    process.env.KEEP_ALIVE_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.BACKEND_PUBLIC_URL ||
    "",
  keepAliveIntervalMs: Number(process.env.KEEP_ALIVE_INTERVAL_MS || 10000),

  // ── GSTIN verification ──
  gstinApiKey: process.env.GSTIN_API_KEY || "",
  gstinApiBaseUrl: process.env.GSTIN_API_BASE_URL || "https://www.gstinapi.in/v1",

  // ── Corporate PAN verification ──
  panApiKey: process.env.PAN_API_KEY || process.env.GSTIN_API_KEY || "",
  panApiBaseUrl: process.env.PAN_API_BASE_URL || process.env.GSTIN_API_BASE_URL || "https://www.gstinapi.in/v1",
  panMockEnabled: process.env.PAN_MOCK_ENABLED === "true" || process.env.NODE_ENV === "test",

  // ── Bank account verification ──
  bankVerificationProvider: process.env.BANK_VERIFICATION_PROVIDER || "RAZORPAY",

  // ── Gemini & Aura+ Dual-Path Architecture ──
  geminiApiKey: process.env.GEMINI_API_KEY || "",
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  geminiThinkingLevel: process.env.GEMINI_THINKING_LEVEL || "minimal",

  auraReasoningModel: process.env.AURA_REASONING_MODEL || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  auraReasoningLevel: process.env.AURA_REASONING_LEVEL || "low",

  chatThinkingStatusDelayMs: Number(process.env.CHAT_THINKING_STATUS_DELAY_MS || 1200),
  chatStatusRotationMs: Number(process.env.CHAT_STATUS_ROTATION_MS || 2500),

  // ── Core workers / safety gates ──
  enableQaPaymentBypass: process.env.ENABLE_QA_PAYMENT_BYPASS === "true",
  outboxWorkerEnabled: process.env.OUTBOX_WORKER_ENABLED !== "false",
  eventRemindersEnabled: process.env.EVENT_REMINDERS_ENABLED !== "false",
  outboxWorkerIntervalMs: Number(process.env.OUTBOX_WORKER_INTERVAL_MS || 15000),
  reservationExpiryWorkerEnabled: process.env.RESERVATION_EXPIRY_WORKER_ENABLED !== "false",
  reservationExpiryIntervalMs: Number(process.env.RESERVATION_EXPIRY_INTERVAL_MS || 60000),
  metricsEnabled: process.env.METRICS_ENABLED !== "false",
  requestLoggingEnabled: process.env.REQUEST_LOGGING_ENABLED === undefined
    ? isProduction
    : String(process.env.REQUEST_LOGGING_ENABLED).toLowerCase() === "true",
  enableDevTools: devToolsAllowed(),

  // ── Settlement math ──
  platformCommissionPercent: Number(process.env.PLATFORM_COMMISSION_PERCENT || 10),
  tdsPercent: Number(process.env.TDS_PERCENT || 1),
  gstPercent: Number(process.env.GST_PERCENT || 18),
};
