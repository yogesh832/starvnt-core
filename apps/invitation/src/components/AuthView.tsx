import { appPath } from '../lib/appPath';
import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Briefcase, CheckCircle2, Crown, KeyRound, Mail, Phone, Shield, UserPlus } from 'lucide-react';
import { apiRequest, type AuthUser, type ExternalProviderStatus } from '../lib/api';
import { trackLogin, trackRegistration, trackVendorRegistration } from '../analytics/analytics';

export type AuthViewMode = 'register' | 'register-vendor' | 'login' | 'recover' | 'admin-setup';

interface AuthViewProps {
  initialMode: AuthViewMode;
  onAuthenticated: (user: AuthUser, token: string, opts?: { isNewSignup?: boolean }) => void;
  onBackHome: () => void;
}

export function AuthView({ initialMode, onAuthenticated, onBackHome }: AuthViewProps) {
  const [mode, setMode] = useState<AuthViewMode>(initialMode);
  const [providers, setProviders] = useState<ExternalProviderStatus | null>(null);
  const [superAdminSetupAvailable, setSuperAdminSetupAvailable] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [desiredSlug, setDesiredSlug] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [city, setCity] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    apiRequest<{ providers: ExternalProviderStatus; superAdminSetupAvailable: boolean }>('/api/auth/providers').then(
      (res) => {
        if (res.ok && res.data) {
          setProviders(res.data.providers);
          setSuperAdminSetupAvailable(res.data.superAdminSetupAvailable);
        }
      }
    );
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);

    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: AuthUser; emailDeliveryNote?: string }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: {
              name: name.trim(),
              email: email.trim(),
              phoneE164: phoneE164.trim() || undefined,
              desiredSlug: desiredSlug.trim() || undefined,
              password,
            },
          }
        );
        if (!res.ok || !res.data) {
          setErrorMsg(res.error?.message || 'Registration failed.');
        } else {
          trackRegistration({ method: 'email_password', account_role: res.data.user.role, source: 'auth_page' });
          onAuthenticated(res.data.user, res.data.token, { isNewSignup: true });
        }
      } else if (mode === 'register-vendor') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register-vendor', {
          method: 'POST',
          body: {
            name: name.trim(),
            email: email.trim(),
            phoneE164: phoneE164.trim() || undefined,
            businessName: businessName.trim(),
            city: city.trim(),
            password,
          },
        });
        if (!res.ok || !res.data) {
          setErrorMsg(res.error?.message || 'Vendor registration failed.');
        } else {
          trackVendorRegistration({ method: 'email_password', business_city: city.trim() || undefined });
          onAuthenticated(res.data.user, res.data.token);
        }
      } else if (mode === 'login') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
          method: 'POST',
          body: { email: email.trim(), password },
        });
        if (!res.ok || !res.data) {
          setErrorMsg(res.error?.message || 'Sign in failed.');
        } else {
          trackLogin({ method: 'email_password', account_role: res.data.user.role, source: 'auth_page' });
          onAuthenticated(res.data.user, res.data.token);
        }
      } else if (mode === 'admin-setup') {
        const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/admin-setup', {
          method: 'POST',
          body: { name: name.trim(), email: email.trim(), password },
        });
        if (!res.ok || !res.data) {
          setErrorMsg(res.error?.message || 'Super Admin claim failed.');
        } else {
          onAuthenticated(res.data.user, res.data.token);
        }
      } else if (mode === 'recover') {
        if (resetToken.trim()) {
          const res = await apiRequest<{ passwordReset: boolean }>('/api/auth/reset-password', {
            method: 'POST',
            body: { token: resetToken.trim(), newPassword },
          });
          if (!res.ok) setErrorMsg(res.error?.message || 'Password reset failed.');
          else {
            setInfoMsg('Password updated. You may now sign in with your new password.');
            setMode('login');
          }
        } else {
          const res = await apiRequest<{ message: string }>('/api/auth/forgot-password', {
            method: 'POST',
            body: { email: email.trim() },
          });
          if (!res.ok) setErrorMsg(res.error?.message || 'Recovery request failed.');
          else setInfoMsg(res.data?.message || 'Recovery instructions queued.');
        }
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleOtpCheck() {
    setErrorMsg(null);
    setInfoMsg(null);
    const res = await apiRequest('/api/auth/otp/request', { method: 'POST', body: { phoneE164 } });
    if (!res.ok) {
      setErrorMsg(res.error?.message || 'Mobile OTP provider not configured.');
    }
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#0C0B0A] px-4 py-12 text-[#FAF6EE]">
      <div className="mx-auto max-w-lg">
        <button
          type="button"
          onClick={onBackHome}
          className="mb-6 inline-flex items-center gap-1.5 text-xs font-medium text-[#A49888] transition hover:text-[#E5C77B]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to STARVNT INVITE
        </button>

        <div className="sv-card-gold p-7 shadow-2xl">
          <div className="mb-6 flex border-b border-[rgba(250,246,238,0.08)] pb-4">
            <div className="grid w-full grid-cols-4 gap-1.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`rounded-md py-2 text-center transition ${
                  mode === 'register'
                    ? 'bg-[#C9A24B] text-[#0C0B0A]'
                    : 'bg-[#1D1A17] text-[#B6AA99] hover:text-[#FAF6EE]'
                }`}
              >
                Host
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.assign('https://partner.starvnt.com/');
                }}
                className={`rounded-md py-2 text-center transition ${
                  mode === 'register-vendor'
                    ? 'bg-[#C9A24B] text-[#0C0B0A]'
                    : 'bg-[#1D1A17] text-[#B6AA99] hover:text-[#FAF6EE]'
                }`}
              >
                Partner
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`rounded-md py-2 text-center transition ${
                  mode === 'login'
                    ? 'bg-[#C9A24B] text-[#0C0B0A]'
                    : 'bg-[#1D1A17] text-[#B6AA99] hover:text-[#FAF6EE]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('recover');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className={`rounded-md py-2 text-center transition ${
                  mode === 'recover'
                    ? 'bg-[#C9A24B] text-[#0C0B0A]'
                    : 'bg-[#1D1A17] text-[#B6AA99] hover:text-[#FAF6EE]'
                }`}
              >
                Recovery
              </button>
            </div>
          </div>

          <div className="mb-6">
            <h1 className="font-editorial text-3xl text-[#FAF6EE]">
              {mode === 'register' && 'Create Your Free Account'}
              {mode === 'register-vendor' && 'Register as a Vendor Partner'}
              {mode === 'login' && 'Login & Create Your Invitation'}
              {mode === 'recover' && 'Password Recovery'}
              {mode === 'admin-setup' && 'Claim StarVnt Super Admin'}
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#A49888]">
              {mode === 'register' &&
                'Sign Up Free. Start Creating. Build 100% FREE multilingual digital invitations with Aura+ AI, curated themes, and live guest RSVPs.'}
              {mode === 'register-vendor' &&
                'Onboard your real service business, submit KYC verification, attach catalog services, and send quotations to hosts.'}
              {mode === 'login' && 'Access your STARVNT INVITE builder, Aura+ AI studio, saved invitations and guest responses.'}
              {mode === 'recover' && 'Request a recovery token or reset your password with an existing token.'}
              {mode === 'admin-setup' &&
                (superAdminSetupAvailable
                  ? 'First-run initialization: claim the single StarVnt Super Admin account. This endpoint locks permanently afterward.'
                  : 'A Super Admin account is already configured. Please use Sign In with your admin credentials.')}
            </p>
          </div>

          {errorMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-md border border-red-500/30 bg-red-950/40 p-3.5 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-md border border-emerald-500/30 bg-emerald-950/40 p-3.5 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {(mode === 'register' || mode === 'register-vendor' || mode === 'admin-setup') && (
              <div>
                <label className="sv-label" htmlFor="auth-name">
                  Full Name
                </label>
                <input
                  id="auth-name"
                  className="sv-input"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your real name"
                />
              </div>
            )}

            {mode !== 'recover' || !resetToken ? (
              <div>
                <label className="sv-label" htmlFor="auth-email">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className="sv-input"
                  required={mode !== 'recover' || !resetToken}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            ) : null}

            {mode === 'register' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="sv-label" htmlFor="auth-phone">
                    Mobile (E.164, Optional)
                  </label>
                  <input
                    id="auth-phone"
                    className="sv-input font-mono-tabular"
                    value={phoneE164}
                    onChange={(e) => setPhoneE164(e.target.value)}
                    placeholder="+9198XXXXXXXX"
                  />
                </div>
                <div>
                  <label className="sv-label" htmlFor="auth-slug">
                    Preferred URL Slug (Optional)
                  </label>
                  <input
                    id="auth-slug"
                    className="sv-input font-mono-tabular"
                    value={desiredSlug}
                    onChange={(e) => setDesiredSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="your-event-slug"
                  />
                </div>
              </div>
            )}

            {mode === 'register-vendor' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="sv-label" htmlFor="auth-biz">
                    Business / Brand Name *
                  </label>
                  <input
                    id="auth-biz"
                    className="sv-input"
                    required
                    minLength={2}
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Legal business name"
                  />
                </div>
                <div>
                  <label className="sv-label" htmlFor="auth-city">
                    Primary City *
                  </label>
                  <input
                    id="auth-city"
                    className="sv-input"
                    required
                    minLength={2}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Kolkata, Mumbai"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="sv-label" htmlFor="auth-vphone">
                    Business Contact Phone (E.164, Optional)
                  </label>
                  <input
                    id="auth-vphone"
                    className="sv-input font-mono-tabular"
                    value={phoneE164}
                    onChange={(e) => setPhoneE164(e.target.value)}
                    placeholder="+9198XXXXXXXX"
                  />
                </div>
              </div>
            )}

            {mode !== 'recover' && (
              <div>
                <label className="sv-label" htmlFor="auth-password">
                  Password (Minimum 8 Characters)
                </label>
                <input
                  id="auth-password"
                  type="password"
                  className="sv-input"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
            )}

            {mode === 'recover' && (
              <>
                <div className="border-t border-white/10 pt-3">
                  <label className="sv-label" htmlFor="auth-reset-token">
                    Have a Reset Token? (Optional)
                  </label>
                  <input
                    id="auth-reset-token"
                    className="sv-input font-mono-tabular"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste recovery token if received"
                  />
                </div>
                {resetToken.trim() && (
                  <div>
                    <label className="sv-label" htmlFor="auth-new-pass">
                      New Password
                    </label>
                    <input
                      id="auth-new-pass"
                      type="password"
                      className="sv-input"
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (8+ chars)"
                    />
                  </div>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={loading || (mode === 'admin-setup' && !superAdminSetupAvailable)}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#C9A24B] px-5 py-3 text-sm font-semibold text-[#0C0B0A] transition hover:bg-[#DFB962] disabled:opacity-50"
            >
              {mode === 'register' && <UserPlus className="h-4 w-4" />}
              {mode === 'register-vendor' && <Briefcase className="h-4 w-4" />}
              {mode === 'login' && <KeyRound className="h-4 w-4" />}
              {mode === 'recover' && <Mail className="h-4 w-4" />}
              {mode === 'admin-setup' && <Crown className="h-4 w-4" />}
              {loading
                ? 'Please wait...'
                : mode === 'register'
                  ? 'Register & Open Event Studio'
                  : mode === 'register-vendor'
                    ? 'Register & Open Vendor Portal'
                    : mode === 'login'
                      ? 'Sign In'
                      : mode === 'admin-setup'
                        ? 'Initialize StarVnt Super Admin'
                        : resetToken.trim()
                          ? 'Reset Password'
                          : 'Request Recovery Email'}
            </button>
          </form>

          {/* Honest External Auth Provider Status */}
          {(mode === 'login' || mode === 'register') && providers && (providers.googleOAuth.configured || providers.mobileOtp.configured) && (
            <div className="mt-6 border-t border-[rgba(250,246,238,0.08)] pt-5">
              <div className="mb-3 text-[11px] font-semibold tracking-[0.14em] text-[#9C9080] uppercase">
                Additional Sign-In Providers
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {providers.googleOAuth.configured ? (
                  <a
                    href={appPath('/api/auth/google')}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-[#11100E] px-3 py-2.5 text-xs font-medium text-[#FAF6EE] hover:border-[#C9A24B]"
                  >
                    Continue with Google
                  </a>
                ) : null}

                {providers.mobileOtp.configured ? (
                  <button
                    type="button"
                    onClick={handleOtpCheck}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-white/15 bg-[#11100E] px-3 py-2.5 text-xs font-medium text-[#FAF6EE] hover:border-[#C9A24B]"
                  >
                    <Phone className="h-3.5 w-3.5 text-[#C9A24B]" />
                    Continue with Mobile OTP
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {superAdminSetupAvailable && mode !== 'admin-setup' && (
            <div className="mt-5 flex items-center justify-between rounded-md border border-[rgba(201,162,75,0.25)] bg-[#1A1713] px-3.5 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-[#D8CFC2]">
                <Shield className="h-3.5 w-3.5 text-[#C9A24B]" />
                First-time platform deployment?
              </span>
              <button
                type="button"
                onClick={() => {
                  setMode('admin-setup');
                  setErrorMsg(null);
                }}
                className="font-semibold text-[#E5C77B] hover:underline"
              >
                Claim Super Admin
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
