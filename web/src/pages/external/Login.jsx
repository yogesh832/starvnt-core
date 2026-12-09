import { showsStaffSignIn } from '../../lib/adminPortal.js';
import { loadAuthScript } from '../../lib/authScripts.js';
import vendorAuthPhoto from '../../assets/images/vendor-auth-photo-1200.webp';
import { portalLoginUrl } from '../../lib/portalAccess.js';
import VendorCategoryPicker from "../../components/VendorCategoryPicker.jsx";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useExternalAuth } from "../../auth/ExternalAuthContext.jsx";
import { useTheme } from "../../lib/ThemeContext.jsx";
import PublicNavbar from "../../components/PublicNavbar.jsx";
import PublicFooter from "../../components/PublicFooter.jsx";
import { LogoWord } from "../../components/ui.jsx";
import { DEV_SHORTCUTS_ENABLED } from "../../lib/devShortcuts.js";
import { useSignupDocuments } from "../../lib/useSignupDocuments.js";

const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  "1009726530856-34nc725qvptbshmfbrtpjcis8j3pu1iq.apps.googleusercontent.com";
const MSG91_WIDGET_ID =
  import.meta.env.VITE_MSG91_WIDGET_ID || "366967656c57323638313136";
const MSG91_WIDGET_TOKEN =
  import.meta.env.VITE_MSG91_WIDGET_TOKEN || "567508TgmtIu2qfrl6a9e4925P1";

/**
 * Main branch EXTERNAL Authentication:
 * Exposes the vendor auth surface with 3 independent authentication methods:
 * 1. Google OAuth / One-Tap Login
 * 2. Mobile Phone + OTP (MSG91 widget)
 * 3. Email & Password
 */
export default function ExternalLogin() {
  const {
    login,
    register,
    loginWithGoogle,
    sendEmailOtp,
    verifyEmailOtp,
    setPassword,
    sendOtp,
    loginWithOtp,
    loginWithWidgetOtp,
    user,
  } = useExternalAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get("next") || "";

  const isRegisterPath =
    window.location.pathname === "/signup" ||
    window.location.pathname === "/register" ||
    params.get("mode") === "register";

  const [mode, setMode] = useState(isRegisterPath ? "register" : "login");
  const accountType = "VENDOR";
  const [documentsRevision, setDocumentsRevision] = useState(0);
  const [acceptedVersions, setAcceptedVersions] = useState('');
  const signupDocuments = useSignupDocuments(mode === 'register' ? accountType : null, documentsRevision);
  const documentReferences = signupDocuments.documents?.map(({ kind, version, hash }) => ({ kind, version, hash })) || [];
  const currentVersions = documentReferences.length ? JSON.stringify(documentReferences) : '';
  const signupAcceptance = mode === 'register' && currentVersions && acceptedVersions === currentVersions
    ? { accepted: true, documents: documentReferences }
    : undefined;

  function requireSignupDocuments() {
    if (mode !== 'register') return;
    if (signupDocuments.loading || signupDocuments.error || (signupDocuments.required && documentReferences.length !== 2)) {
      throw new Error('Signup documents are unavailable. Reload them before continuing.');
    }
    if (signupDocuments.required && !signupAcceptance) {
      throw new Error('Review and accept the signup documents before continuing.');
    }
  }

  function refreshChangedDocuments(error) {
    if (error.data?.error !== 'SIGNUP_DOCUMENTS_CHANGED') return;
    setAcceptedVersions('');
    setDocumentsRevision(revision => revision + 1);
  }

  // Auth Method: 'GOOGLE' | 'PHONE' | 'EMAIL'
  const [authMethod, setAuthMethod] = useState("EMAIL");

  // Form State
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    password: "",
    phone: "",
    otp: "",
    businessName: "",
    category: "",
    city: "",
  });

  // Phone OTP States
  const [otpSent, setOtpSent] = useState(false);
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailDeliveryNotice, setEmailDeliveryNotice] = useState("");
  const [emailOtpVerified, setEmailOtpVerified] = useState(false);
  const [passwordSetupRequired, setPasswordSetupRequired] = useState(false);
  const [timer, setTimer] = useState(0);

  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [mismatch, setPortalMismatch] = useState(null);
  const [busy, setBusy] = useState(false);
  const googleBtnRef = useRef(null);
  function clearLoginError() {
    setError('');
    setPortalMismatch(null);
  }


  function getDefaultPath(type) {
    return type === "VENDOR" ? "/vendor" : "/customer";
  }

  function isRouteWithin(path, base) {
    return path === base || path.startsWith(`${base}/`) || path.startsWith(`${base}?`);
  }

  function getSafeNextPath(type) {
    if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
      return getDefaultPath(type);
    }
    if (type === "VENDOR" && isRouteWithin(nextPath, "/vendor")) return nextPath;
    if (type === "CUSTOMER" && isRouteWithin(nextPath, "/customer")) return nextPath;
    return getDefaultPath(type);
  }

  function redirectAfterAuth(authUser) {
    navigate(getSafeNextPath(authUser.accountType), { replace: true });
  }

  useEffect(() => {
    if (user) {
      const explicitAs = (params.get("as") || params.get("role") || params.get("type") || "").toUpperCase();
      const targetFromNext = nextPath.startsWith("/customer") ? "CUSTOMER" : nextPath.startsWith("/vendor") ? "VENDOR" : null;
      const desiredTarget = explicitAs || targetFromNext;
      // If user came specifically wanting a different accountType than what is currently active, don't auto-redirect them away immediately
      if (desiredTarget && user.accountType !== desiredTarget) {
        return;
      }
      redirectAfterAuth(user);
    }
  }, [user, nextPath, params]);

  // OTP Countdown Timer
  useEffect(() => {
    let interval = null;
    if (timer > 0) {
      interval = setInterval(() => setTimer((t) => t - 1), 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  const googleCredentialHandler = useRef(handleGoogleCredentialResponse);
  googleCredentialHandler.current = handleGoogleCredentialResponse;

  // Initialize Google Identity Services
  useEffect(() => {
    if (authMethod !== "GOOGLE") return;
    let cancelled = false;

    function initGoogle() {
      if (window.google?.accounts?.id) {
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: response => googleCredentialHandler.current(response),
          auto_select: false,
        });

        if (googleBtnRef.current) {
          window.google.accounts.id.renderButton(googleBtnRef.current, {
            theme: "outline",
            size: "large",
            width: "100%",
            text: mode === "login" ? "signin_with" : "signup_with",
            shape: "rectangular",
          });
        }
      }
    }

    loadAuthScript('google').then(() => {
      if (!cancelled) initGoogle();
    }).catch(error => { if (!cancelled) setError(error.message); });
    return () => { cancelled = true; };
  }, [authMethod, mode, accountType]);

  useEffect(() => {
    if (authMethod !== 'PHONE') return;
    let cancelled = false;
    loadAuthScript('phone').catch(error => { if (!cancelled) setError(error.message); });
    return () => { cancelled = true; };
  }, [authMethod]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // ── Handler 1: Email & Password ───────────────────────────────────────────
  async function handleEmailSubmit(e) {
    e.preventDefault();
    clearLoginError();
    setBusy(true);
    try {
      requireSignupDocuments();
      if (!emailOtpSent) {
        const otpRes = await sendEmailOtp(form.email, {
          mode,
          authMode: mode,
          accountType,
          fullName:
            mode === "register" ? form.fullName?.trim() || undefined : undefined,
          businessName:
            mode === "register" && accountType === "VENDOR"
              ? form.businessName?.trim() || undefined
              : undefined,
          brandName:
            mode === "register" && accountType === "VENDOR"
              ? form.businessName?.trim() || undefined
              : undefined,
          category:
            mode === "register" && accountType === "VENDOR"
              ? form.category?.trim() || undefined
              : undefined,
          city:
            mode === "register" && accountType === "VENDOR"
              ? form.city?.trim() || undefined
              : undefined,
        });
        setEmailDeliveryNotice(otpRes?.message || "OTP requested. Inbox delivery is not confirmed. Check Spam or request a new code if it does not arrive.");
        setPasswordSetupRequired(Boolean(otpRes?.requiresPasswordSetup));
        setEmailOtpSent(true);
        return;
      }

      if (!emailOtpVerified) {
        setError("Verify the email OTP before continuing.");
        return;
      }

      const u =
        mode === "login" && passwordSetupRequired
          ? await setPassword(form.email, form.otp, form.password, accountType)
          : mode === "login"
          ? await login(form.email, form.password, accountType)
          : await register({
              fullName: form.fullName,
              email: form.email,
              phone: form.phone,
              password: form.password,
              accountType,
              signupAcceptance,
              businessName:
                accountType === "VENDOR" ? form.businessName : undefined,
              brandName:
                accountType === "VENDOR" ? form.businessName : undefined,
              category: accountType === "VENDOR" ? form.category : undefined,
              city: accountType === "VENDOR" ? form.city : undefined,
            });
      redirectAfterAuth(u);
    } catch (err) {
      refreshChangedDocuments(err);
      setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
      const map = {
        INVALID_CREDENTIALS: "Incorrect email or password.",
        ACCOUNT_TYPE_MISMATCH:
          err.data?.message || "Choose the Customer or Partner tab for this account and try again.",
        EMAIL_IN_USE: "That email is already registered. Choose the matching Customer or Partner tab to sign in.",
        WEAK_PASSWORD: "Password needs 8+ chars with a letter and a number.",
        BUSINESS_NAME_REQUIRED: "Please add your brand / business name.",
        RATE_LIMITED: "Too many attempts — wait a few minutes and retry.",
        EMAIL_ACCOUNT_NOT_FOUND:
          "No account found with this email. Please create an account first.",
        EMAIL_LOGIN_NOT_AVAILABLE:
          "This email is linked to another sign-in method. Verify your email to set a password.",
        EMAIL_PASSWORD_NOT_SET:
          "This email is linked with Google. Verify your email here to create a password.",
        EMAIL_OTP_PASSWORD_REQUIRED:
          "Verify your email and enter a password to continue.",
        EMAIL_OTP_NOT_CONFIGURED:
          "Email OTP is not configured yet. Please contact support.",
        RESEND_EMAIL_SEND_FAILED:
          "Email delivery failed. Please check the verified Resend domain and try again.",
        EMAIL_OTP_SEND_FAILED:
          "Email delivery failed. Please try again in a moment.",
        SMTP_EMAIL_AUTH_FAILED:
          "Email delivery login failed. Please check the mail provider settings.",
      };
      setError(
        err.data?.message || map[err.data?.error] ||
          err.message ||
          "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleEmailOtpVerify(e) {
    e.preventDefault();
    if (!form.otp || form.otp.trim().length !== 6) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    clearLoginError();
    setBusy(true);
    try {
      await verifyEmailOtp(form.email, form.otp);
      setEmailOtpVerified(true);
      clearLoginError();
    } catch (err) {
      setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
      const map = {
        INVALID_OTP: "Invalid OTP code. Please check and retry.",
        OTP_EXPIRED_OR_NOT_FOUND: "OTP expired. Please request a new one.",
        TOO_MANY_ATTEMPTS: "Too many failed attempts. Request a new OTP.",
      };
      setError(
        map[err.data?.error] || err.message || "Email verification failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  // ── Handler 2: Google Authentication ──────────────────────────────────────
  async function handleGoogleCredentialResponse(response) {
    if (!response?.credential) return;
    clearLoginError();
    setBusy(true);
    try {
      requireSignupDocuments();
      const u = await loginWithGoogle(response.credential, {
        accountType,
        signupAcceptance,
        businessName:
          mode === "register" && form.businessName?.trim()
            ? form.businessName.trim()
            : undefined,
        brandName:
          mode === "register" && form.businessName?.trim()
            ? form.businessName.trim()
            : undefined,
        category:
          mode === "register" && form.category?.trim()
            ? form.category.trim()
            : undefined,
        city:
          mode === "register" && form.city?.trim()
            ? form.city.trim()
            : undefined,
      });
      redirectAfterAuth(u);
    } catch (err) {
      refreshChangedDocuments(err);
      setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
      setError(
        err.data?.error === "ACCOUNT_TYPE_MISMATCH"
          ? err.data?.message || "Choose the Customer or Partner tab for this account and try again."
          : err.message || err.data?.error || "Google sign-in failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function triggerGoogleDirect() {
    try { await loadAuthScript('google'); }
    catch (error) { setError(error.message); return; }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    } else {
      setError("Google Sign-In SDK is loading. Please try again in a moment.");
    }
  }

  // ── Handler 3: MSG91 OTP Widget ───────────────────────────────────────────
  async function openMsg91Widget(phoneParam) {
    clearLoginError();
    const targetPhone = phoneParam || form.phone;
    const cleanDigits = targetPhone
      ? String(targetPhone).replace(/\D/g, "")
      : "";
    const identifier = cleanDigits
      ? cleanDigits.startsWith("91") && cleanDigits.length === 12
        ? cleanDigits
        : `91${cleanDigits.slice(-10)}`
      : "";

    setBusy(true);
    try { await loadAuthScript('phone'); }
    catch (error) { setError(error.message); setBusy(false); return; }
    if (!window.initSendOTP) {
      setBusy(false);
      setError("MSG91 OTP widget is still loading. Please try again.");
      return;
    }

    setBusy(true);
    try {
      requireSignupDocuments();
      window.initSendOTP({
        widgetId: MSG91_WIDGET_ID,
        tokenAuth: MSG91_WIDGET_TOKEN,
        identifier,
        success: async (data) => {
          setBusy(true);
          try {
            const accessToken =
              typeof data === "string"
                ? data
                : data?.["access-token"] ||
                  data?.accessToken ||
                  data?.token ||
                  data?.message ||
                  JSON.stringify(data);
            const verifiedIdentifier =
              data?.identifier ||
              data?.data?.identifier ||
              data?.mobile ||
              data?.data?.mobile ||
              identifier;
            const cleanPhone = verifiedIdentifier
              ? String(verifiedIdentifier).replace(/[^\d+]/g, "")
              : "";
            const phone = cleanPhone
              ? cleanPhone.startsWith("+")
                ? cleanPhone
                : `+${cleanPhone}`
              : undefined;

            const u = await loginWithWidgetOtp(accessToken, {
              accountType,
              signupAcceptance,
              phone,
              fullName: form.fullName?.trim() || undefined,
              businessName: form.businessName?.trim() || undefined,
              brandName: form.businessName?.trim() || undefined,
              category: form.category?.trim() || undefined,
              city: form.city?.trim() || undefined,
            });
            redirectAfterAuth(u);
          } catch (err) {
            refreshChangedDocuments(err);
            setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
            setError(
              err.data?.error === "ACCOUNT_TYPE_MISMATCH"
                ? err.data?.message || "Choose the Customer or Partner tab for this account and try again."
                : err.message || err.data?.error || "OTP verification failed.",
            );
          } finally {
            setBusy(false);
          }
        },
        failure: (err) => {
          setBusy(false);
          if (err && (err.message || err.error)) {
            setError(err.message || err.error || "OTP verification cancelled.");
          }
        },
      });
    } catch (err) {
      setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
      setBusy(false);
      setError(err.message || "Failed to open MSG91 OTP widget.");
    }
  }

  async function handleSendOtp(e) {
    if (e) e.preventDefault();
    if (!form.phone || form.phone.trim().length < 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }

    openMsg91Widget(form.phone);
  }

  async function handleVerifyOtp(e) {
    e.preventDefault();
    if (!form.otp || form.otp.trim().length < 4) {
      setError("Please enter the verification code.");
      return;
    }
    clearLoginError();
    setBusy(true);
    try {
      requireSignupDocuments();
      const u = await loginWithOtp(form.phone, form.otp, {
        accountType,
        signupAcceptance,
        fullName: form.fullName?.trim() || undefined,
        businessName:
          mode === "register" && form.businessName?.trim()
            ? form.businessName.trim()
            : undefined,
        brandName:
          mode === "register" && form.businessName?.trim()
            ? form.businessName.trim()
            : undefined,
        category:
          mode === "register" && form.category?.trim()
            ? form.category.trim()
            : undefined,
        city:
          mode === "register" && form.city?.trim()
            ? form.city.trim()
            : undefined,
      });
      redirectAfterAuth(u);
    } catch (err) {
      refreshChangedDocuments(err);
      setPortalMismatch(err.data?.error === 'ACCOUNT_TYPE_MISMATCH' ? err.data : null);
      const map = {
        INVALID_OTP: "Invalid OTP code. Please check and retry.",
        OTP_EXPIRED_OR_NOT_FOUND: "OTP expired. Please request a new one.",
        TOO_MANY_ATTEMPTS: "Too many failed attempts. Request a new OTP.",
        ACCOUNT_TYPE_MISMATCH:
          err.data?.message || "Choose the Customer or Partner tab for this account and try again.",
      };
      setError(
        map[err.data?.error] || err.message || "OTP verification failed.",
      );
    } finally {
      setBusy(false);
    }
  }

  const inputCls =
    "w-full rounded-xl border border-gray-200/90 bg-gray-50/40 px-4 py-2.5 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary transition";

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#efeaff] via-lavender to-white flex flex-col justify-between relative dark:from-navy dark:via-navy-deep dark:to-navy">
      {/* Integrated Navigation Bar matching Landing */}
      <PublicNavbar activePage="login" onPlanClick={() => navigate("/")} />

      {/* Main Container */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-4xl lg:max-w-5xl bg-white rounded-3xl sm:rounded-[32px] border border-gray-100/90 shadow-2xl shadow-primary/10 overflow-hidden grid md:grid-cols-[42%_1fr]">
          {/* Left: Brand & Luxury Visual Panel */}
          <aside
            className="auth-photo-panel relative p-7 sm:p-9 text-white flex flex-col justify-between overflow-hidden min-h-[300px] md:min-h-[620px] transition-all duration-700"
            style={{
              backgroundImage: `linear-gradient(to bottom, var(--auth-photo-top, rgba(14, 19, 48, 0.92)) 0%, var(--auth-photo-mid, rgba(14, 19, 48, 0.65)) 45%, var(--auth-photo-clear, rgba(14, 19, 48, 0.40)) 70%, var(--auth-photo-bottom, rgba(14, 19, 48, 0.94)) 100%), url('${
                accountType === "VENDOR"
                  ? vendorAuthPhoto
                  : "https://images.unsplash.com/photo-1519225421980-715cb0215aed?auto=format&fit=crop&w=1600&q=85"
              }')`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          >
            {/* Top Brand Logo */}
            <div className="relative z-10 flex items-center justify-between">
              <LogoWord
                light={true}
                sub={
                  accountType === "VENDOR" ? "Partner OS" : "Events. Simplified."
                }
              />
              <span className="text-[11px] font-bold text-white/90 bg-white/15 backdrop-blur-md px-3 py-1 rounded-full border border-white/20">
                {accountType === "VENDOR" ? "Studio OS" : "Host & Client"}
              </span>
            </div>

            {/* Center Content */}
            <div className="relative z-10 my-auto py-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-[11px] font-medium tracking-wide uppercase text-white/90 mb-4">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>
                  {accountType === "VENDOR"
                    ? "Event Studio Operating System"
                    : "Event Coordination Platform"}
                </span>
              </div>

              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-snug">
                {mode === "login"
                  ? accountType === "VENDOR"
                    ? "Welcome back to Partner OS."
                    : "Welcome back."
                  : accountType === "VENDOR"
                    ? "Scale your Event Studio."
                    : "Join STARVNT."}
              </h2>

              <p className="mt-2.5 text-white/85 text-xs sm:text-sm leading-relaxed max-w-sm">
                {accountType === "VENDOR"
                  ? "Manage client enquiries, send quotes, and review booking and payment records."
                  : "Sign in to plan your event, review partner quotes, and manage booking details."}
              </p>

              {/* Trust highlights */}
              <div className="mt-6 space-y-2.5 hidden sm:block">
                <div className="flex items-center gap-3 text-xs text-white/90 bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10">
                  <svg
                    className="w-4 h-4 text-emerald-400 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>
                    <b className="font-semibold text-white">Payment status tracking</b>{" "}
                    after provider confirmation
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-white/90 bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10">
                  <svg
                    className="w-4 h-4 text-emerald-400 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>
                    {accountType === "VENDOR" ? (
                      <>
                        <b className="font-semibold text-white">
                          Client Requests
                        </b>{" "}
                        with submitted event details
                      </>
                    ) : (
                      <>
                        <b className="font-semibold text-white">
                          Partner profiles and services
                        </b>{" "}
                        for your event
                      </>
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs text-white/90 bg-white/10 backdrop-blur-md px-3.5 py-2.5 rounded-xl border border-white/10">
                  <svg
                    className="w-4 h-4 text-emerald-400 shrink-0"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                  <span>
                    <b className="font-semibold text-white">
                      Zero Hidden Charges
                    </b>{" "}
                    · Verified reviews only
                  </span>
                </div>
              </div>
            </div>

            {/* Script Overlay Quote */}
            <div className="relative z-10 pt-4 border-t border-white/15">
              <p className="text-sm font-serif italic text-white/90 drop-shadow-sm">
                "Beautiful events create happier people."
              </p>
              <span className="text-[10px] uppercase tracking-widest text-white/70 font-bold mt-0.5 block">
                — STARVNT
              </span>
            </div>
          </aside>

          {/* Right: Auth Form Panel */}
          <main className="p-6 sm:p-10 flex flex-col justify-center bg-white">
            <div className="w-full">
              {/* Developer POV Test Login Workbench Banner Button */}
              {DEV_SHORTCUTS_ENABLED && <>
              <div className="mb-5 p-3.5 rounded-2xl bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 border border-purple-500/40 text-white flex items-center justify-between gap-3 shadow-lg shadow-purple-950/30">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-300 grid place-items-center font-bold text-sm shrink-0 border border-purple-400/30">
                    ⚡
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white flex items-center gap-1.5 flex-wrap">
                      <span>Dev POV 1-Click Test Login</span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/30 text-emerald-300 font-mono font-bold">15 Vendors + 4 Admins</span>
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">Bypass login for testing & QA</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/auth-test')}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-slate-950 font-black text-xs transition shrink-0 cursor-pointer shadow-sm flex items-center gap-1"
                >
                  <span>Open /auth-test</span>
                  <span>→</span>
                </button>
              </div>
              </>}
              {/* Persona Switcher: Customer vs Vendor */}
              <div className="flex items-center justify-between pb-4 border-b border-gray-100 gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-navy tracking-tight">
                    {mode === "login"
                      ? `${accountType === 'VENDOR' ? 'Partner' : 'Customer'} Sign in`
                      : `Create ${accountType === 'VENDOR' ? 'Partner' : 'Customer'} Account`}
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    {accountType === 'VENDOR' ? 'For your business and partner services' : 'Plan and manage your events'}
                  </p>
                </div>

              </div>

              {/* 3 Authentication Option Tabs */}
              <div className="mt-4 grid grid-cols-3 gap-1.5 p-1 bg-lavender/80 rounded-2xl border border-gray-200/50">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod("EMAIL");
                    clearLoginError();
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    authMethod === "EMAIL"
                      ? "bg-white text-navy shadow-xs border border-gray-200/80 font-bold"
                      : "text-ink/80 dark:text-gray-300 hover:text-navy hover:bg-white/40"
                  }`}
                >
                  <svg
                    className="w-3.5 h-3.5 text-muted shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                      d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                    />
                  </svg>
                  <span>Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod("PHONE");
                    clearLoginError();
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    authMethod === "PHONE"
                      ? "bg-white text-navy shadow-xs border border-gray-200/80 font-bold"
                      : "text-ink/80 dark:text-gray-300 hover:text-navy hover:bg-white/40"
                  }`}
                >
                  <svg
                    className="w-3.5 h-3.5 text-muted shrink-0"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.8"
                      d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"
                    />
                  </svg>
                  <span>Mobile OTP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod("GOOGLE");
                    clearLoginError();
                  }}
                  className={`py-2 px-2 text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    authMethod === "GOOGLE"
                      ? "bg-white text-navy shadow-xs border border-gray-200/80 font-bold"
                      : "text-ink/80 dark:text-gray-300 hover:text-navy hover:bg-white/40"
                  }`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    className="shrink-0"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27a7.22 7.22 0 0 1 0-4.54V6.58H1.25a11.98 11.98 0 0 0 0 10.84l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                  <span>Google</span>
                </button>
              </div>

              {/* Error Banner */}
              {authMethod === "EMAIL" && emailOtpSent && !emailOtpVerified && emailDeliveryNotice && <p role="status" className="mb-3 rounded-xl bg-primary/10 p-3 text-sm text-ink dark:text-slate-200">{emailDeliveryNotice}</p>}
              {(error || mismatch) && (
                <div role="alert" className="mt-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5 flex items-start gap-2 animate-fade">
                  <svg
                    className="w-4 h-4 text-rose-500 shrink-0 mt-0.5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <div><span>{mismatch?.message || error}</span>{mismatch && <a className="block mt-2 font-bold underline" href={portalLoginUrl(mismatch.accountType)}>Go to {mismatch.accountType === 'VENDOR' ? 'partner' : 'customer'} dashboard login →</a>}</div>
                </div>
              )}

              {mode === 'register' && <div className="my-3 space-y-2 text-sm text-ink">
                {signupDocuments.loading && <p role="status">Loading signup documents…</p>}
                {(signupDocuments.error || (signupDocuments.required && documentReferences.length !== 2)) &&
                  <button type="button" className="underline" onClick={() => setDocumentsRevision(value => value + 1)}>Signup documents unavailable. Retry</button>}
                {signupDocuments.required && documentReferences.length === 2 && <>
                  <div className="flex flex-wrap gap-4">
                    <a className="underline" href="/terms?for=vendor" target="_blank" rel="noreferrer">Partner Terms</a>
                    <a className="underline" href="/privacy?for=vendor" target="_blank" rel="noreferrer">Privacy Policy</a>
                  </div>
                  <label className="flex min-h-11 items-center gap-2">
                    <input type="checkbox" checked={Boolean(signupAcceptance)} onChange={event => setAcceptedVersions(event.target.checked ? currentVersions : '')} />
                    I accept the Terms and acknowledge the Privacy Policy.
                  </label>
                </>}
              </div>}

              {/* ───────── OPTION 1: EMAIL & PASSWORD ───────── */}
              {authMethod === "EMAIL" && (
                <div className="mt-4 space-y-3">
                  {!emailOtpSent ? (
                    <form onSubmit={handleEmailSubmit} className="space-y-3">
                      {mode === "register" && (
                        <div>
                          <label className="block text-xs font-semibold text-ink/80 mb-1">
                            Full name
                          </label>
                          <input
                            className={inputCls}
                            placeholder="Aarav Mehta"
                            value={form.fullName}
                            onChange={set("fullName")}
                            required
                          />
                        </div>
                      )}

                      {mode === "register" && accountType === "VENDOR" && (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-ink/80 mb-1">
                              Brand name
                            </label>
                            <input
                              className={inputCls}
                              placeholder="CineMandap Studios"
                              value={form.businessName}
                              onChange={set("businessName")}
                              required
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-ink/80 mb-1">
                                Category
                              </label>
                              <VendorCategoryPicker value={form.category} onChange={(category) => setForm((current) => ({ ...current, category }))} className={inputCls} required />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-ink/80 mb-1">
                                City
                              </label>
                              <input
                                className={inputCls}
                                placeholder="e.g. Mumbai, Kolkata..."
                                value={form.city}
                                onChange={set("city")}
                                required
                              />
                            </div>
                          </div>
                        </>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          Email address
                        </label>
                        <input
                          type="email"
                          className={inputCls}
                          placeholder="you@example.com"
                          value={form.email}
                          onChange={set("email")}
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-navy hover:bg-navy/90 text-white font-bold py-2.5 text-sm shadow-md transition disabled:opacity-60 cursor-pointer mt-2"
                      >
                        {busy ? "Sending OTP..." : "Send OTP to Email"}
                      </button>
                    </form>
                  ) : !emailOtpVerified ? (
                    <form
                      onSubmit={handleEmailOtpVerify}
                      className="space-y-4 animate-fade-up"
                    >
                      <div className="p-3 bg-lavender rounded-xl border border-primary/20 flex items-center justify-between">
                        <div className="text-xs">
                          <span className="text-muted">OTP requested for: </span>
                          <b className="text-navy">{form.email}</b>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEmailOtpSent(false);
                            setEmailOtpVerified(false);
                            setPasswordSetupRequired(false);
                            setForm({ ...form, otp: "" });
                            clearLoginError();
                          }}
                          className="text-[11px] font-bold text-primary hover:underline"
                        >
                          Change
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          6-Digit Verification Code
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          className={`${inputCls} tracking-widest text-center text-lg font-extrabold text-navy`}
                          placeholder="------"
                          value={form.otp}
                          onChange={set("otp")}
                          required
                          autoFocus
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
                      >
                        {busy ? "Verifying OTP..." : "Verify Email"}
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={handleEmailSubmit}
                      className="space-y-3 animate-fade-up"
                    >
                      <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-xs text-emerald-800">
                        {mode === "login"
                          ? passwordSetupRequired
                            ? "Email verified. Set a password to link email sign-in with this account."
                            : "Email verified. Verify your password to access your account."
                          : "Email verified. Set your password to create your account."}
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          {mode === "login" ? "Account password" : "Password"}
                        </label>
                        <div className="relative">
                          <input
                            type={showPw ? "text" : "password"}
                            className={inputCls}
                            placeholder={
                              mode === "login"
                                ? passwordSetupRequired
                                  ? "Create a password"
                                  : "Enter your password"
                                : "8+ characters, letter and number"
                            }
                            value={form.password}
                            onChange={set("password")}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPw(!showPw)}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted"
                          >
                            {showPw ? "Hide" : "Show"}
                          </button>
                        </div>
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-navy hover:bg-navy/90 text-white font-bold py-2.5 text-sm shadow-md transition disabled:opacity-60 cursor-pointer"
                      >
                        {busy
                          ? "Continuing..."
                          : mode === "login" && passwordSetupRequired
                            ? "Set Password & Sign In"
                            : mode === "login"
                            ? "Continue Sign In"
                            : "Create Account"}
                      </button>

                      {mode === "login" && (
                        <div className="mt-4 pt-3 border-t border-gray-100">
                          <div className="flex items-center justify-between text-[11px] mb-2">
                            <span className="font-bold text-muted">Quick-Fill Demo Account:</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: "📸 Photography", email: "vendor@starvnt.com", type: "VENDOR" },
                              { label: "🍽️ Catering", email: "catering@starvnt.com", type: "VENDOR" },
                              { label: "🌸 Decor", email: "decor@starvnt.com", type: "VENDOR" },
                              { label: "🏰 Venue", email: "venue@starvnt.com", type: "VENDOR" },
                              { label: "🎵 Sound", email: "dj@starvnt.com", type: "VENDOR" },
                              { label: "💄 Makeup", email: "makeup@starvnt.com", type: "VENDOR" },
                              { label: "👤 Customer", email: "customer@starvnt.com", type: "CUSTOMER" },
                            ].map((item) => (
                              <button
                                key={item.email}
                                type="button"
                                onClick={() => {
                                  setAccountType(item.type);
                                  setForm((prev) => ({
                                    ...prev,
                                    email: item.email,
                                    password: "Password123",
                                  }));
                                  clearLoginError();
                                }}
                                className="px-2 py-1 text-[11px] rounded-lg bg-gray-100 hover:bg-indigo-50 hover:text-primary text-navy font-medium transition cursor-pointer border border-gray-200/60"
                              >
                                {item.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </form>
                  )}
                </div>
              )}

              {authMethod === "PHONE" && (
                <div className="mt-4 space-y-3.5">
                  {!otpSent ? (
                    <form onSubmit={handleSendOtp} className="space-y-3">
                      {mode === "register" && (
                        <div>
                          <label className="block text-xs font-semibold text-ink/80 mb-1">
                            Full name
                          </label>
                          <input
                            className={inputCls}
                            placeholder="Aarav Mehta"
                            value={form.fullName}
                            onChange={set("fullName")}
                            required
                          />
                        </div>
                      )}

                      {mode === "register" && accountType === "VENDOR" && (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-ink/80 mb-1">
                              Brand name
                            </label>
                            <input
                              className={inputCls}
                              placeholder="CineMandap Studios"
                              value={form.businessName}
                              onChange={set("businessName")}
                              required
                            />
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-xs font-semibold text-ink/80 mb-1">
                                Category
                              </label>
                              <VendorCategoryPicker value={form.category} onChange={(category) => setForm((current) => ({ ...current, category }))} className={inputCls} required />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-ink/80 mb-1">
                                City
                              </label>
                              <input
                                className={inputCls}
                                placeholder="e.g. Mumbai, Kolkata..."
                                value={form.city}
                                onChange={set("city")}
                              />
                            </div>
                          </div>
                        </>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          Mobile Number
                        </label>
                        <div className="flex gap-2">
                          <span className="px-3 py-2.5 bg-gray-100 border border-gray-200 rounded-xl text-xs font-bold text-navy grid place-items-center">
                            +91
                          </span>
                          <input
                            type="tel"
                            className={inputCls}
                            placeholder="98765 43210"
                            value={form.phone}
                            onChange={set("phone")}
                            required
                            autoFocus
                          />
                        </div>
                        <p className="text-[10px] text-muted mt-1">
                          We'll send a 6-digit OTP code to verify your phone.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-primary hover:bg-primary-dark active:scale-[0.99] text-white font-bold py-2.5 text-sm shadow-md shadow-primary/25 transition disabled:opacity-60 cursor-pointer"
                      >
                        {busy ? "Opening MSG91..." : "Continue with Mobile OTP"}
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={handleVerifyOtp}
                      className="space-y-3 animate-fade"
                    >
                      <div className="p-3 bg-lavender/50 rounded-2xl border border-primary/20 flex items-center justify-between">
                        <div className="text-xs">
                          <span className="text-muted">OTP requested for: </span>
                          <b className="text-navy">{form.phone}</b>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setForm({ ...form, otp: "" });
                            clearLoginError();
                          }}
                          className="text-[11px] font-bold text-primary hover:underline"
                        >
                          Change
                        </button>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          6-Digit Verification Code
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          className={`${inputCls} tracking-widest text-center text-lg font-extrabold text-navy`}
                          placeholder="••••••"
                          value={form.otp}
                          onChange={set("otp")}
                          required
                          autoFocus
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="w-full rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 text-sm shadow-md shadow-emerald-600/25 transition disabled:opacity-60 cursor-pointer"
                      >
                        {busy
                          ? "Verifying OTP…"
                          : `Verify & Sign In as ${accountType === "VENDOR" ? "Partner" : "Customer"}`}
                      </button>

                      <div className="flex justify-between items-center text-xs text-muted pt-1">
                        <span>Didn't receive code?</span>
                        {timer > 0 ? (
                          <span className="font-semibold text-muted">
                            Resend in {timer}s
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendOtp}
                            className="font-bold text-primary hover:underline"
                          >
                            Resend OTP
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>
              )}

              {/* ───────── OPTION 3: GOOGLE ONE-TAP / OAUTH ───────── */}
              {authMethod === "GOOGLE" && (
                <div className="mt-4 space-y-4 animate-fade">
                  {mode === "register" && accountType === "VENDOR" && (
                    <div className="space-y-3 p-3 bg-gray-50 rounded-2xl border border-gray-200/80 mb-3">
                      <div className="text-xs font-bold text-navy">
                        Partner Registration Details:
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-ink/80 mb-1">
                          Brand name
                        </label>
                        <input
                          className={inputCls}
                          placeholder="CineMandap Studios"
                          value={form.businessName}
                          onChange={set("businessName")}
                          required
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-ink/80 mb-1">
                            Category
                          </label>
                          <VendorCategoryPicker value={form.category} onChange={(category) => setForm((current) => ({ ...current, category }))} className={inputCls} required />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-ink/80 mb-1">
                            City
                          </label>
                          <input
                            className={inputCls}
                            placeholder="e.g. Mumbai, Kolkata..."
                            value={form.city}
                            onChange={set("city")}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <p className="text-xs text-muted text-center">
                    Sign in instantly using your verified Google account. We
                    will link your credentials securely with zero password
                    needed.
                  </p>

                  {/* Google GSI official rendered button container */}
                  <div
                    ref={googleBtnRef}
                    className="w-full flex justify-center min-h-[44px]"
                  />

                  <button
                    type="button"
                    onClick={triggerGoogleDirect}
                    disabled={busy}
                    className="w-full rounded-xl border border-gray-200 py-2.5 px-4 text-xs font-bold text-navy hover:bg-lavender transition flex items-center justify-center gap-2.5 shadow-xs"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.27a7.22 7.22 0 0 1 0-4.54V6.58H1.25a11.98 11.98 0 0 0 0 10.84l4.03-3.15z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                      />
                    </svg>
                    {busy
                      ? "Authenticating…"
                      : `Continue with Google as ${accountType === "VENDOR" ? "Partner" : "Customer"}`}
                  </button>
                </div>
              )}

              {/* Bottom Toggle between Login & Register */}
              <div className="mt-6 pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-muted">
                <div className="flex items-center gap-1.5">
                  <span>
                    {mode === "login"
                      ? "New to STARVNT?"
                      : "Already have an account?"}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === "login" ? "register" : "login");
                      clearLoginError();
                      setOtpSent(false);
                      setEmailOtpSent(false);
                      setEmailOtpVerified(false);
                      setPasswordSetupRequired(false);
                    }}
                    className="text-primary hover:underline font-bold cursor-pointer"
                  >
                    {mode === "login"
                      ? "Create an account →"
                      : "Sign in here →"}
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] text-muted">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                  <span>Payment status follows provider confirmation</span>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      {mode === 'login' && showsStaffSignIn(window.location.hostname) && (
        <div className="mx-auto w-full max-w-md px-4 pb-5 text-center">
          <a href="/admin/login" className="text-sm font-semibold text-primary hover:underline">Staff sign-in</a>
        </div>
      )}

      {/* Integrated Public Footer with Trust Strip */}
      <PublicFooter showTrustStrip={true} />
    </div>
  );
}
