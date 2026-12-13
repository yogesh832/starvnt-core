import { findPhoneIdentity, recordVerifiedIdentity, identityConflict } from '../../foundation/identity.service.js';
import { rejectPortalMismatch, portalMismatch, requestedSurface } from '../services/portalPolicy.js';
import { vendorCategoryError } from '../../common/vendorCategories.js';
import { Router } from "express";
import { nativeAuthTransport } from "../../common/nativeAuthTransport.js";
import {
  normalizeEmail,
  consumeVerifiedEmailOtp,
  sendEmailOtp,
  verifyEmailOtp,
} from "../services/emailOtp.service.js";
import rateLimit from "express-rate-limit";
import { config } from "../../config.js";
import { ExternalUser, userRoles } from "../models/ExternalUser.js";
import { VendorOrganization } from "../models/VendorOrganization.js";
import { ExternalSession } from "../models/ExternalSession.js";
import {
  hashPassword,
  verifyPassword,
  passwordIssues,
} from "../utils/password.js";
import {
  signExternalAccessToken,
  generateRefreshToken,
  hashRefreshToken,
} from "../utils/tokens.js";
import { requireExternalAuth } from "../middleware/requireExternalAuth.js";
import { verifyGoogleIdToken } from "../services/googleAuth.service.js";
import {
  sendMobileOtp,
  verifyMobileOtp,
  verifyWidgetAccessToken,
  normalizePhone,
} from "../services/otp.service.js";
import { checkSignupAcceptance, signupDocuments } from "../../foundation/signupDocuments.js";
import { notifyCustomer, notifyVendor } from "../../notifications/notification.service.js";

const router = Router();
router.use(nativeAuthTransport(config.refreshCookieName));
router.use((req, res, next) => {
  if (req.body?.accountType && !['CUSTOMER', 'VENDOR'].includes(req.body.accountType)) return res.status(400).json({ error: 'INVALID_ACCOUNT_TYPE' });
  if (req.get('x-starvnt-surface') && !['CUSTOMER', 'VENDOR'].includes(req.get('x-starvnt-surface'))) return res.status(400).json({ error: 'INVALID_SURFACE' });
  const surface = requestedSurface(req);
  if (surface && req.body && req.method === 'POST') req.body.accountType = surface;
  next();
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "RATE_LIMITED" },
});

router.get("/signup-documents", (req, res) => {
  const result = signupDocuments(req.query.accountType);
  if (!result) return res.status(400).json({ error: "INVALID_ACCOUNT_TYPE" });
  return res.set("Cache-Control", "no-store").json(result);
});

async function createSignupAccount(req, fields) {
  const acceptance = checkSignupAcceptance(fields.accountType, req.body?.signupAcceptance);
  if (acceptance.error) {
    throw Object.assign(new Error(acceptance.message), {
      status: acceptance.status,
      code: acceptance.error,
    });
  }
  return ExternalUser.create({ ...fields, signupAcceptance: acceptance.record });
}

function refreshCookieOptions() {
  return {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: config.cookieSecure ? "none" : "lax",
    maxAge: config.refreshTtlDays * 24 * 60 * 60 * 1000,
    path: "/api/auth",
    ...(config.cookieDomain ? { domain: config.cookieDomain } : {}),
  };
}

function clearRefreshCookie(res) {
  const { maxAge, ...options } = refreshCookieOptions();
  res.clearCookie(config.refreshCookieName, options);
}

// ── Reseed Real Vendors Trigger (Testing & QA Playground) ───────────────────

// ── Dev Single-Click Auth Endpoint (Testing & QA Playground) ────────────────
router.post("/dev-auth", async (req, res, next) => {
  try {
    if (!config.enableDevTools) {
      return res.status(404).json({ error: "NOT_FOUND" });
    }
    const { accountType = "VENDOR", email: requestedEmail, blankProfile = false } = req.body || {};
    const targetType = String(accountType).toUpperCase() === "CUSTOMER" ? "CUSTOMER" : "VENDOR";
    const email = requestedEmail
      ? String(requestedEmail).toLowerCase()
      : targetType === "VENDOR"
      ? "vendor@starvnt.com"
      : "customer@starvnt.com";

    let user = await ExternalUser.findOne({ email });
    // Quick sign-in creates only the requested development identity. It must
    // never reseed the shared vendor catalog as a side effect of a login.
    if (!user) {
      user = await ExternalUser.create({
        sourceAttribution: { entryPoint: "AUTH_API", authenticationMethod: req.path, capturedAt: new Date() },
        email,
        phone: targetType === "VENDOR" ? "+919876543210" : "+919876543211",
        fullName: targetType === "VENDOR" ? "Dev Test Vendor" : "Dev Test Customer",
        accountType: targetType,
        roles: [targetType],
        passwordHash: await hashPassword("Password123!"),
      });
    }

    if (rejectPortalMismatch(req, res, user)) return;
    grantRole(user, targetType);
    user.accountType = targetType;
    await user.save();

    if (targetType === "VENDOR") {
      if (blankProfile === true && !user.vendorOrganization && !await VendorOrganization.exists({ owner: user._id })) {
        const org = await VendorOrganization.create({
          businessName: `${user.fullName}'s Studio`,
          owner: user._id,
        ownerIdentityKey: user._id,
          category: '',
          location: '',
          workingHours: null,
          status: 'PENDING',
          activationState: 'REGISTERED',
          isProfileCompleted: false,
          isCommerciallyActive: false,
        });
        user.vendorOrganization = org._id;
        await user.save();
      } else await ensureVendorOrganization(user, {
        businessName: "Dev StarVnt Studio",
        category: "Photography",
        city: "Kapkote"
      });
    }

    const { session, refreshToken } = await createSession(user, req, targetType);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());

    const tokens = issueTokens(user, session);
    res.json({
      ok: true,
      accessToken: tokens.accessToken,
      user: user.toSafeJSON(),
      accountType: targetType,
      redirectTo: targetType === "VENDOR" ? "/vendor" : "/customer"
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

router.post("/reseed", async (req, res, next) => {
  try {
    if (!config.enableDevTools) {
      return res.status(404).json({ error: "NOT_FOUND" });
    }
    const { seedRealVendors } = await import("../../../scripts/seed-real-vendors.js");
    await seedRealVendors();
    res.json({ ok: true, message: "Real vendors re-seeded successfully!" });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

function normalizePrimaryCategory(category) {
  if (category === undefined || category === null || category === "") return { value: "" };
  if (Array.isArray(category)) return { error: "PRIMARY_CATEGORY_SINGLE_ONLY" };
  const value = String(category).trim();
  const error = vendorCategoryError(value);
  if (error) return { error };
  if (/[|;]+/.test(value) || value.split(",").filter(Boolean).length > 1) {
    return { error: "PRIMARY_CATEGORY_SINGLE_ONLY" };
  }
  return { value };
}

/**
 * Creates a refresh session acting as `accountType` (the DB-owned product surface).
 * Also marks the in-memory user so toSafeJSON() reports that surface.
 */
async function createSession(user, req, accountType = user.accountType) {
  if (req.verifiedIdentity) {
    const { kind, value, method } = req.verifiedIdentity;
    await recordVerifiedIdentity(user, kind, value, method);
    if (method === "GOOGLE") await recordVerifiedIdentity(user, "GOOGLE", user.googleId, "GOOGLE");
  }
  const refreshToken = generateRefreshToken();
  const expiresAt = new Date(
    Date.now() + config.refreshTtlDays * 24 * 60 * 60 * 1000,
  );
  const session = await ExternalSession.create({
    user: user._id,
    refreshTokenHash: hashRefreshToken(refreshToken),
    ip: req.ip,
    userAgent: req.headers["user-agent"] || "",
    expiresAt,
    accountType,
  });
  user.$locals.activeAccountType = accountType;
  return { session, refreshToken };
}

async function startInteractiveSession(user, req, accountType = user.accountType) {
  const { session, refreshToken } = await createSession(user, req, accountType);
  const firstName = String(user.name || "").trim().split(/\s+/)[0];
  const nameSuffix = firstName ? `, ${firstName}` : "";
  try {
    if (accountType === "VENDOR" && user.vendorOrganization) {
      await notifyVendor({
        vendorId: user.vendorOrganization,
        type: "SYSTEM",
        priority: "HIGH",
        templateId: "welcome_vendor",
        variables: { name_suffix: nameSuffix },
        link: "/vendor/dashboard",
        idempotencyKey: `welcome:vendor:${session._id}`,
      });
    } else if (accountType === "CUSTOMER") {
      await notifyCustomer({
        customerId: user._id,
        type: "system",
        priority: "HIGH",
        templateId: "welcome_customer",
        variables: { name_suffix: nameSuffix },
        actionUrl: "/customer",
        idempotencyKey: `welcome:customer:${session._id}`,
      });
    }
  } catch (err) {
    console.warn("[auth:welcome-notification]", err?.message || err);
  }
  return { session, refreshToken };
}

function issueTokens(user, session) {
  return {
    accessToken: signExternalAccessToken(
      user,
      session._id,
      session.accountType || user.accountType,
    ),
  };
}

// ── One auth domain, DB-owned account surface ───────────────────────────────
// New signups use the selected Customer/Vendor tab. Existing identities always
// sign in with their primary DB accountType, so a wrong tab cannot convert a
// customer into a vendor or create vendor records during login.

function resolveExistingAccountType(user) {
  return user.accountType || userRoles(user)[0] || "CUSTOMER";
}

function grantRole(user, role) {
  const roles = userRoles(user);
  if (!roles.includes(role)) roles.push(role);
  user.roles = roles;
}

/** Give the user the chosen role (vendors also need an organization). */
async function prepareAccountType(user, accountType, vendorDetails) {
  if (accountType === "VENDOR") {
    await ensureVendorOrganization(user, vendorDetails);
  } else {
    grantRole(user, "CUSTOMER");
  }
}

async function ensureVendorOrganization(
  user,
  { businessName, brandName, category, city, location } = {},
) {
  if (!user) return;
  if (!user.vendorOrganization) {
    let org = await VendorOrganization.findOne({ owner: user._id });
    if (!org) {
      const defaultName = user.fullName || "Vendor";
      const resolvedBusinessName =
        businessName?.trim() || brandName?.trim() || `${defaultName}'s Studio`;
      const normalizedCategory = normalizePrimaryCategory(category);
      if (normalizedCategory.error) {
        const err = new Error(normalizedCategory.error);
        err.status = 400;
        throw err;
      }
      const resolvedCategory = normalizedCategory.value || "Cinematic Production";
      const resolvedLocation = city?.trim() || location?.trim() || "";
      const hasExplicitBrand = Boolean(
        businessName?.trim() || brandName?.trim(),
      );
      const hasExplicitLoc = Boolean(resolvedLocation);
      const isProfileCompleted = Boolean(
        hasExplicitBrand && resolvedCategory && hasExplicitLoc,
      );

      org = await VendorOrganization.create({
        businessName: resolvedBusinessName,
        category: resolvedCategory,
        location: resolvedLocation,
        owner: user._id,
        ownerIdentityKey: user._id,
        status: "PENDING",
        activationState: "REGISTERED",
        isCommerciallyActive: false,
        isProfileCompleted,
      });
    }
    user.vendorOrganization = org._id;
  }
  // Adds the vendor role; the primary accountType is left as it was.
  grantRole(user, "VENDOR");
  await user.save();
}

// ── Register (single external auth: CUSTOMER or VENDOR) ─────────────────────
router.post("/register", authLimiter, async (req, res, next) => {
  try {
    const {
      fullName,
      email,
      phone,
      password,
      accountType,
      businessName,
      brandName,
      category,
      location,
      city,
    } = req.body || {};

    const resolvedBusinessName = businessName || brandName;

    if (!fullName || !email || !password) {
      return res.status(400).json({ error: "MISSING_FIELDS" });
    }
    if (!["CUSTOMER", "VENDOR"].includes(accountType)) {
      return res.status(400).json({ error: "INVALID_ACCOUNT_TYPE" });
    }
    const issues = passwordIssues(password);
    if (issues.length)
      return res.status(400).json({ error: "WEAK_PASSWORD", issues });
    if (accountType === "VENDOR" && !resolvedBusinessName) {
      return res.status(400).json({ error: "BUSINESS_NAME_REQUIRED" });
    }
    const normalizedCategory = normalizePrimaryCategory(category);
    if (normalizedCategory.error) {
      return res.status(400).json({ error: normalizedCategory.error });
    }

    const exists = await ExternalUser.findOne({
      email: String(email).toLowerCase(),
    });
    if (exists && rejectPortalMismatch(req, res, exists)) return;
    if (exists) return res.status(409).json({ error: "EMAIL_IN_USE" });

    const normalizedPhone = phone ? normalizePhone(phone) : undefined;
    if (normalizedPhone && await findPhoneIdentity(normalizedPhone)) throw identityConflict();

    const user = await createSignupAccount(req, {
        sourceAttribution: { entryPoint: "AUTH_API", authenticationMethod: req.path, capturedAt: new Date() },
      fullName,
      email,
      phone: normalizedPhone,
      passwordHash: await hashPassword(password),
      accountType,
      roles: [accountType],
    });

    if (accountType === "VENDOR") {
      const resolvedLocation = city || location || "";
      const resolvedCategory = normalizedCategory.value || "Cinematic Production";
      const hasExplicitBrand = Boolean(
        resolvedBusinessName && resolvedBusinessName.trim(),
      );
      const hasExplicitLoc = Boolean(
        resolvedLocation && resolvedLocation.trim(),
      );
      const isProfileCompleted = Boolean(
        hasExplicitBrand && resolvedCategory && hasExplicitLoc,
      );

      const org = await VendorOrganization.create({
        businessName: resolvedBusinessName,
        category: resolvedCategory,
        location: resolvedLocation,
        owner: user._id,
        ownerIdentityKey: user._id,
        status: "PENDING",
        activationState: "REGISTERED",
        isCommerciallyActive: false,
        isProfileCompleted,
      });
      user.vendorOrganization = org._id;
      await user.save();
    }

    const { session, refreshToken } = await startInteractiveSession(user, req);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res
      .status(201)
      .json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Login ────────────────────────────────────────────────────────────────────
router.post("/login", authLimiter, async (req, res, next) => {
  try {
    const {
      email,
      password,
      accountType,
      businessName,
      brandName,
      category,
      city,
      location,
    } = req.body || {};
    if (!email || !password)
      return res.status(400).json({ error: "MISSING_FIELDS" });
    const normalizedCategory = normalizePrimaryCategory(category);
    if (normalizedCategory.error) {
      return res.status(400).json({ error: normalizedCategory.error });
    }

    const user = await ExternalUser.findOne({
      email: String(email).toLowerCase(),
    }).select("+passwordHash");
    // Uniform failure — no account enumeration.
    if (!user) {
      return res.status(401).json({ error: "INVALID_CREDENTIALS" });
    }
    if (!user.passwordHash) {
      return res.status(409).json({
        error: "EMAIL_PASSWORD_NOT_SET",
        authProvider: user.authProvider,
      });
    }
    if (typeof user.passwordHash === "string" && user.passwordHash) {
      if (!(await verifyPassword(password, user.passwordHash))) {
        return res.status(401).json({ error: "INVALID_CREDENTIALS" });
      }
    } else {
      return res.status(401).json({ error: "INVALID_CREDENTIALS" });
    }
    if (user.status !== "ACTIVE") {
      return res.status(401).json({ error: "ACCOUNT_DISABLED" });
    }

    if (rejectPortalMismatch(req, res, user)) return;
    const signInAs = resolveExistingAccountType(user);
    await prepareAccountType(user, signInAs, {
      businessName,
      brandName,
      category: normalizedCategory.value,
      city,
      location,
    });

    user.lastLoginAt = new Date();
    await user.save();

    const { session, refreshToken } = await startInteractiveSession(user, req, signInAs);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Google OAuth / One-Tap Login (Customer & Vendor) ────────────────────────
router.post("/google", authLimiter, async (req, res, next) => {
  try {
    const {
      credential,
      accountType,
      businessName,
      brandName,
      category,
      city,
      location,
    } = req.body || {};
    if (!credential) {
      return res.status(400).json({ error: "MISSING_GOOGLE_CREDENTIAL" });
    }
    const normalizedCategory = normalizePrimaryCategory(category);
    if (normalizedCategory.error) {
      return res.status(400).json({ error: normalizedCategory.error });
    }

    const googleUser = await verifyGoogleIdToken(credential);
    req.verifiedIdentity = { kind: "EMAIL", value: googleUser.email, method: googleUser.trustSource === "TEST_GOOGLE_TOKEN" ? "DEVELOPMENT_GOOGLE" : "GOOGLE" };
    const matches = await ExternalUser.find({ $or: [{ email: googleUser.email }, { googleId: googleUser.googleId }] }).limit(2);
    if (matches.length > 1 || (matches[0]?.googleId && matches[0].googleId !== googleUser.googleId)) throw identityConflict();
    let user = matches[0];

    let signInAs;
    if (user) {
      if (user.status !== "ACTIVE") return res.status(401).json({ error: "ACCOUNT_DISABLED" });
      if (rejectPortalMismatch(req, res, user)) return;
      if (!user.googleId) user.googleId = googleUser.googleId;
      if (!user.avatarUrl && googleUser.avatarUrl)
        user.avatarUrl = googleUser.avatarUrl;
      signInAs = resolveExistingAccountType(user);
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      const targetAccountType =
        accountType === "VENDOR" ? "VENDOR" : "CUSTOMER";
      signInAs = targetAccountType;
      user = await createSignupAccount(req, {
        sourceAttribution: { entryPoint: "AUTH_API", authenticationMethod: req.path, capturedAt: new Date() },
        fullName: googleUser.fullName,
        email: googleUser.email,
        googleId: googleUser.googleId,
        avatarUrl: googleUser.avatarUrl,
        accountType: targetAccountType,
        roles: [targetAccountType],
        authProvider: "GOOGLE",
        status: "ACTIVE",
        lastLoginAt: new Date(),
      });

      if (targetAccountType === "VENDOR") {
        const hasExplicitBrand = Boolean(
          businessName?.trim() || brandName?.trim(),
        );
        const hasExplicitCity = Boolean(city?.trim() || location?.trim());
        const isProfileCompleted = Boolean(
          hasExplicitBrand && normalizedCategory.value && hasExplicitCity,
        );

        const resolvedBusinessName = hasExplicitBrand
          ? (businessName || brandName).trim()
          : `${googleUser.fullName}'s Studio`;
        const resolvedCategory = normalizedCategory.value || "Cinematic Production";
        const resolvedLocation = hasExplicitCity
          ? (city || location).trim()
          : "";

        const org = await VendorOrganization.create({
          businessName: resolvedBusinessName,
          category: resolvedCategory,
          location: resolvedLocation,
          owner: user._id,
        ownerIdentityKey: user._id,
          status: "PENDING",
          activationState: "REGISTERED",
          isCommerciallyActive: false,
          isProfileCompleted,
        });
        user.vendorOrganization = org._id;
        await user.save();
      }
    }

    if (user.status !== "ACTIVE") {
      return res.status(401).json({ error: "ACCOUNT_DISABLED" });
    }

    const { session, refreshToken } = await startInteractiveSession(user, req, signInAs);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (
      err.message === "INVALID_GOOGLE_TOKEN" ||
      err.message === "MISSING_GOOGLE_CREDENTIAL" ||
      err.message === "GOOGLE_AUDIENCE_MISMATCH" ||
      err.message === "GOOGLE_EMAIL_NOT_VERIFIED"
    ) {
      return res.status(400).json({ error: err.message });
    }
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Email OTP: Send OTP (Customer & Vendor) ─────────────────────────────────
router.post("/otp/email/send", authLimiter, async (req, res, next) => {
  try {
    const {
      email,
      mode,
      authMode,
      accountType,
      fullName,
      businessName,
      brandName,
      category,
      city,
      location,
    } = req.body || {};
    if (!email) {
      return res.status(400).json({ error: "EMAIL_REQUIRED" });
    }

    const intent =
      mode === "register" ||
      authMode === "register" ||
      Boolean(
        fullName ||
          businessName ||
          brandName ||
          category ||
          city ||
          location,
      )
        ? "register"
        : "login";

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !normalizedEmail.includes("@")) {
      return res.status(400).json({ error: "INVALID_EMAIL_ADDRESS" });
    }

    const existingUser = await ExternalUser.findOne({
      email: normalizedEmail,
    }).select("+passwordHash");

    if (existingUser && rejectPortalMismatch(req, res, existingUser)) return;

    if (intent === "login") {
      if (!existingUser) {
        return res.status(404).json({ error: "EMAIL_ACCOUNT_NOT_FOUND" });
      }
    }

    if (intent === "register" && existingUser) {
      return res.status(409).json({
        error: existingUser.passwordHash
          ? "EMAIL_IN_USE"
          : "EMAIL_LOGIN_NOT_AVAILABLE",
        authProvider: existingUser.authProvider,
      });
    }

    const requiresPasswordSetup = Boolean(
      intent === "login" && existingUser && !existingUser.passwordHash,
    );
    const result = await sendEmailOtp(
      normalizedEmail,
      requiresPasswordSetup ? "forgot" : intent,
    );
    return res.json({
      ok: true,
      email: result.email,
      expiresInSeconds: result.expiresInSeconds,
      requiresPasswordSetup,
      authProvider: existingUser?.authProvider,
      delivery: result.delivery,
      message: result.message,
    });
  } catch (err) {
    if (err.message === "INVALID_EMAIL_ADDRESS") {
      return res.status(400).json({ error: "INVALID_EMAIL_ADDRESS" });
    }
    const emailErrors = {
      EMAIL_OTP_RECIPIENT_REJECTED: [502, 'The email provider rejected this recipient. Check your email address or use another address.'],
      EMAIL_OTP_PROVIDER_UNAVAILABLE: [503, 'The email provider could not be reached. Please try again shortly.'],
      EMAIL_OTP_NOT_CONFIGURED: [503, 'Email verification is unavailable because the sender is not configured. Please contact support.'],
      SMTP_EMAIL_NOT_CONFIGURED: [503, 'Email verification is unavailable because the sender is not configured. Please contact support.'],
      SMTP_EMAIL_AUTH_FAILED: [502, 'The email provider rejected the sender login. Please contact support.'],
    };
    if (emailErrors[err.message]) {
      const [status, message] = emailErrors[err.message];
      return res.status(status).json({ error: err.message, message });
    }

    if (err.message.startsWith("RESEND_EMAIL_SEND_FAILED")) {
      return res.status(502).json({ error: "RESEND_EMAIL_SEND_FAILED", message: "The email provider rejected the send request. Please contact support to check the sender domain, permissions or sending quota." });
    }
    if (
      err.message.startsWith("EMAIL_OTP_SEND_FAILED") ||
      err.message.startsWith("SMTP_EMAIL_SEND_FAILED")
    ) {
      return res.status(502).json({ error: "EMAIL_OTP_SEND_FAILED", message: "The email provider did not accept the OTP request. Please try again shortly." });
    }
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Set Password / Link Email Password Login ────────────────────────────────
router.post("/password/set", authLimiter, async (req, res, next) => {
  try {
    const { email, otp, password, accountType } = req.body || {};
    if (!email || !otp || !password) {
      return res.status(400).json({ error: "EMAIL_OTP_PASSWORD_REQUIRED" });
    }
    if (config.appReviewEmail && normalizeEmail(email) === config.appReviewEmail) {
      return res.status(403).json({ error: "REVIEW_ACCOUNT_PASSWORD_RESET_DISABLED" });
    }

    const issues = passwordIssues(password);
    if (issues.length) {
      return res.status(400).json({ error: "WEAK_PASSWORD", issues });
    }

    const verification = await consumeVerifiedEmailOtp(email, otp);
    if (!verification.valid) {
      return res.status(400).json({ error: verification.reason || "INVALID_OTP" });
    }

    const user = await ExternalUser.findOne({ email: normalizeEmail(verification.email) }).select("+passwordHash");
    if (!user) {
      return res.status(404).json({ error: "EMAIL_ACCOUNT_NOT_FOUND" });
    }
    if (user.status !== "ACTIVE") {
      return res.status(401).json({ error: "ACCOUNT_DISABLED" });
    }

    if (rejectPortalMismatch(req, res, user)) return;
    req.verifiedIdentity = { kind: "EMAIL", value: normalizeEmail(verification.email), method: "EMAIL_OTP" };
    user.passwordHash = await hashPassword(password);
    user.authProvider = user.googleId ? "GOOGLE" : user.phone ? "PHONE" : "EMAIL";
    const signInAs = resolveExistingAccountType(user);
    await prepareAccountType(user, signInAs);
    user.lastLoginAt = new Date();
    await user.save();

    const { session, refreshToken } = await startInteractiveSession(user, req, signInAs);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Email OTP: Verify OTP before password authentication ────────────────────
router.post("/otp/email/verify", authLimiter, async (req, res, next) => {
  try {
    const { email, otp } = req.body || {};
    if (!email || !otp) {
      return res.status(400).json({ error: "EMAIL_AND_OTP_REQUIRED" });
    }

    const verification = await verifyEmailOtp(email, otp);
    if (!verification.valid) {
      return res
        .status(400)
        .json({ error: verification.reason || "INVALID_OTP" });
    }

    const user = await ExternalUser.findOne({ email: normalizeEmail(verification.email) });
    if (user && rejectPortalMismatch(req, res, user)) return;
    if (user && user.status === "ACTIVE") await recordVerifiedIdentity(user, "EMAIL", normalizeEmail(verification.email), "EMAIL_OTP");
    return res.json({ ok: true, verified: true, email: verification.email });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Mobile Phone OTP: Request OTP (Customer & Vendor) ───────────────────────
router.post("/otp/send", authLimiter, async (req, res, next) => {
  try {
    const { phone } = req.body || {};
    if (!phone) {
      return res.status(400).json({ error: "PHONE_NUMBER_REQUIRED" });
    }

    const existingUser = await ExternalUser.findOne({ phone: normalizePhone(phone) });
    if (existingUser && rejectPortalMismatch(req, res, existingUser)) return;
    const result = await sendMobileOtp(phone);
    return res.json({
      ok: true,
      phone: result.phone,
      expiresInSeconds: result.expiresInSeconds,
      message: "OTP sent successfully",
    });
  } catch (err) {
    if (err.message === "INVALID_PHONE_NUMBER") {
      return res.status(400).json({ error: "INVALID_PHONE_NUMBER" });
    }
    if (err.message === "MSG91_OTP_NOT_CONFIGURED") {
      return res.status(503).json({ error: "MSG91_OTP_NOT_CONFIGURED" });
    }
    if (
      err.message === "MSG91_OTP_SEND_FAILED" ||
      err.message.startsWith("MSG91_OTP_PROVIDER_UNAVAILABLE")
    ) {
      return res.status(502).json({ error: "MSG91_OTP_SEND_FAILED" });
    }
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Mobile Phone OTP: Verify OTP & Sign In / Register ───────────────────────
router.post("/otp/verify", authLimiter, async (req, res, next) => {
  try {
    const {
      phone,
      otp,
      accountType,
      fullName,
      businessName,
      brandName,
      category,
      city,
      location,
    } = req.body || {};
    if (!phone || !otp) {
      return res.status(400).json({ error: "PHONE_AND_OTP_REQUIRED" });
    }
    const normalizedCategory = normalizePrimaryCategory(category);
    if (normalizedCategory.error) {
      return res.status(400).json({ error: normalizedCategory.error });
    }

    const verification = await verifyMobileOtp(phone, otp);
    if (!verification.valid) {
      return res
        .status(400)
        .json({ error: verification.reason || "INVALID_OTP" });
    }

    const normalizedPhone = verification.phone;
    req.verifiedIdentity = { kind: "PHONE", value: normalizedPhone, method: verification.trustSource === "DEVELOPMENT_OTP" ? "DEVELOPMENT_OTP" : "MOBILE_OTP" };
    let user = await findPhoneIdentity(normalizedPhone);

    let signInAs;
    if (user) {
      if (user.status !== "ACTIVE") return res.status(401).json({ error: "ACCOUNT_DISABLED" });
      if (rejectPortalMismatch(req, res, user)) return;
      signInAs = resolveExistingAccountType(user);
      await prepareAccountType(user, signInAs, {
        businessName,
        brandName,
        category: normalizedCategory.value,
        city,
        location,
      });
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      const targetAccountType =
        accountType === "VENDOR" ? "VENDOR" : "CUSTOMER";
      signInAs = targetAccountType;
      const cleanDigits = normalizedPhone.replace(/\D/g, "");
      const defaultName =
        fullName ||
        (targetAccountType === "VENDOR"
          ? businessName || brandName || `Vendor ${cleanDigits.slice(-4)}`
          : `Customer ${cleanDigits.slice(-4)}`);

      user = await createSignupAccount(req, {
        sourceAttribution: { entryPoint: "AUTH_API", authenticationMethod: req.path, capturedAt: new Date() },
        fullName: defaultName,
        email: `${cleanDigits}@phone.starvnt.com`,
        phone: normalizedPhone,
        accountType: targetAccountType,
        roles: [targetAccountType],
        authProvider: "PHONE",
        status: "ACTIVE",
        lastLoginAt: new Date(),
      });

      if (targetAccountType === "VENDOR") {
        const hasExplicitBrand = Boolean(
          businessName?.trim() || brandName?.trim(),
        );
        const hasExplicitCity = Boolean(city?.trim());
        const isProfileCompleted = Boolean(
          hasExplicitBrand && normalizedCategory.value && hasExplicitCity,
        );

        const resolvedBusinessName = hasExplicitBrand
          ? (businessName || brandName).trim()
          : `${defaultName} Studios`;
        const resolvedCategory = normalizedCategory.value || "Cinematic Production";
        const resolvedLocation = hasExplicitCity ? city.trim() : "";

        const org = await VendorOrganization.create({
          businessName: resolvedBusinessName,
          category: resolvedCategory,
          location: resolvedLocation,
          owner: user._id,
        ownerIdentityKey: user._id,
          status: "PENDING",
          activationState: "REGISTERED",
          isCommerciallyActive: false,
          isProfileCompleted,
        });
        user.vendorOrganization = org._id;
        await user.save();
      }
    }

    if (user.status !== "ACTIVE") {
      return res.status(401).json({ error: "ACCOUNT_DISABLED" });
    }

    const { session, refreshToken } = await startInteractiveSession(user, req, signInAs);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── MSG91 OTP Widget: Verify Access Token & Sign In / Register ─────────────
router.post("/otp/widget-verify", authLimiter, async (req, res, next) => {
  try {
    const {
      accessToken,
      phone,
      accountType,
      fullName,
      businessName,
      brandName,
      category,
      city,
      location,
    } = req.body || {};
    if (!accessToken) {
      return res.status(400).json({ error: "MISSING_WIDGET_ACCESS_TOKEN" });
    }
    const normalizedCategory = normalizePrimaryCategory(category);
    if (normalizedCategory.error) {
      return res.status(400).json({ error: normalizedCategory.error });
    }

    const verification = await verifyWidgetAccessToken(accessToken);
    const normalizedPhone = verification?.valid && verification.phone;

    if (!normalizedPhone) {
      return res.status(400).json({ error: "INVALID_WIDGET_TOKEN" });
    }

    req.verifiedIdentity = { kind: "PHONE", value: normalizedPhone, method: verification.trustSource === "DEVELOPMENT_WIDGET" ? "DEVELOPMENT_WIDGET" : "MSG91_WIDGET" };
    let user = await findPhoneIdentity(normalizedPhone);

    let signInAs;
    if (user) {
      if (user.status !== "ACTIVE") return res.status(401).json({ error: "ACCOUNT_DISABLED" });
      if (rejectPortalMismatch(req, res, user)) return;
      signInAs = resolveExistingAccountType(user);
      await prepareAccountType(user, signInAs, {
        businessName,
        brandName,
        category: normalizedCategory.value,
        city,
        location,
      });
      user.lastLoginAt = new Date();
      await user.save();
    } else {
      const targetAccountType =
        accountType === "VENDOR" ? "VENDOR" : "CUSTOMER";
      signInAs = targetAccountType;
      const cleanDigits = normalizedPhone.replace(/\D/g, "");
      const defaultName =
        fullName ||
        (targetAccountType === "VENDOR"
          ? businessName || brandName || `Vendor ${cleanDigits.slice(-4)}`
          : `Customer ${cleanDigits.slice(-4)}`);

      user = await createSignupAccount(req, {
        sourceAttribution: { entryPoint: "AUTH_API", authenticationMethod: req.path, capturedAt: new Date() },
        fullName: defaultName,
        email: `${cleanDigits}@phone.starvnt.com`,
        phone: normalizedPhone,
        accountType: targetAccountType,
        roles: [targetAccountType],
        authProvider: "PHONE",
        status: "ACTIVE",
        lastLoginAt: new Date(),
      });

      if (targetAccountType === "VENDOR") {
        const hasExplicitBrand = Boolean(
          businessName?.trim() || brandName?.trim(),
        );
        const hasExplicitCity = Boolean(city?.trim());
        const isProfileCompleted = Boolean(
          hasExplicitBrand && normalizedCategory.value && hasExplicitCity,
        );

        const resolvedBusinessName = hasExplicitBrand
          ? (businessName || brandName).trim()
          : `${defaultName} Studios`;
        const resolvedCategory = normalizedCategory.value || "Cinematic Production";
        const resolvedLocation = hasExplicitCity ? city.trim() : "";

        const org = await VendorOrganization.create({
          businessName: resolvedBusinessName,
          category: resolvedCategory,
          location: resolvedLocation,
          owner: user._id,
        ownerIdentityKey: user._id,
          status: "PENDING",
          activationState: "REGISTERED",
          isCommerciallyActive: false,
          isProfileCompleted,
        });
        user.vendorOrganization = org._id;
        await user.save();
      }
    }

    if (user.status !== "ACTIVE") {
      return res.status(401).json({ error: "ACCOUNT_DISABLED" });
    }

    const { session, refreshToken } = await startInteractiveSession(user, req, signInAs);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (
      err.message === "INVALID_WIDGET_TOKEN" ||
      err.message === "MISSING_ACCESS_TOKEN"
    ) {
      return res.status(400).json({ error: err.message });
    }
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Refresh (rotation) ──────────────────────────────────────────────────────
router.post("/refresh", async (req, res, next) => {
  try {
    const token = req.cookies?.[config.refreshCookieName];
    if (!token)
      return res.status(200).json({ ok: false, error: "NO_REFRESH_TOKEN" });

    const session = await ExternalSession.findOne({
      refreshTokenHash: hashRefreshToken(token),
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      clearRefreshCookie(res);
      return res.status(200).json({ ok: false, error: "SESSION_INVALID" });
    }

    const user = await ExternalUser.findById(session.user);
    if (!user || user.status !== "ACTIVE") {
      clearRefreshCookie(res);
      return res
        .status(200)
        .json({ ok: false, error: "ACCOUNT_DISABLED_OR_MISSING" });
    }

    if (rejectPortalMismatch(req, res, user)) return;

    // Rotate only after checking the requested portal against the DB identity.
    session.revokedAt = new Date();
    await session.save();
    const fresh = await createSession(user, req, resolveExistingAccountType(user));
    res.cookie(
      config.refreshCookieName,
      fresh.refreshToken,
      refreshCookieOptions(),
    );
    return res.json({
      ...issueTokens(user, fresh.session),
      user: user.toSafeJSON(),
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Confirm the identity's existing surface without converting the account ──
router.post("/switch-surface", requireExternalAuth, async (req, res, next) => {
  try {
    const { targetSurface } = req.body || {};
    if (!["CUSTOMER", "VENDOR"].includes(targetSurface)) {
      return res.status(400).json({ error: "INVALID_SURFACE" });
    }
    const user = req.externalUser;
    const accountType = resolveExistingAccountType(user);
    if (targetSurface !== accountType) {
      return res.status(403).json(portalMismatch(accountType));
    }

    const { session, refreshToken } = await createSession(user, req, targetSurface);
    res.cookie(config.refreshCookieName, refreshToken, refreshCookieOptions());
    return res.json({ ...issueTokens(user, session), user: user.toSafeJSON() });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Logout ───────────────────────────────────────────────────────────────────
router.post("/logout", async (req, res, next) => {
  try {
    const token = req.cookies?.[config.refreshCookieName];
    if (token) {
      await ExternalSession.updateOne(
        { refreshTokenHash: hashRefreshToken(token), revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
    }
    clearRefreshCookie(res);
    return res.json({ ok: true });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "IDENTITY_REVIEW_REQUIRED" });
    next(err);
  }
});

// ── Me ───────────────────────────────────────────────────────────────────────
router.get("/me", requireExternalAuth, (req, res) => {
  res.json({ user: req.externalUser.toSafeJSON() });
});

export default router;
