import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAdminAuth } from '../../auth/AdminAuthContext.jsx';
import { LogoWord } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { useTheme } from '../../lib/ThemeContext.jsx';

export default function AdminLogin() {
  const { login } = useAdminAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState('');
  const mfaInput = useRef(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (mfaRequired && !busy) mfaInput.current?.focus();
  }, [busy, mfaRequired]);

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setError('');
    setPasswordVisible(false);
    setBusy(true);
    try {
      await login(form.email.trim(), form.password, mfaRequired ? mfaToken : undefined);
      navigate('/admin', { replace: true });
    } catch (err) {
      const code = err.data?.error;
      if (code === 'MFA_REQUIRED') {
        setMfaRequired(true);
        setMfaToken('');
      }
      const messages = {
        INVALID_CREDENTIALS: 'Incorrect email or password.',
        ACCOUNT_DISABLED: 'This admin account has been disabled.',
        RATE_LIMITED: 'Too many attempts. Wait a few minutes and try again.',
        MFA_REQUIRED: 'Enter a valid six-digit code from your authenticator app.',
        MFA_SETUP_REQUIRED: 'Contact your administrator to set up multifactor authentication.',
      };
      setError(messages[code] || 'Sign-in is unavailable right now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen w-full bg-[#f4f6fb] dark:bg-[#090d1a] text-ink dark:text-gray-100 flex flex-col justify-between transition-colors duration-200">
      {/* Top Navigation Bar */}
      <header className="w-full px-4 sm:px-8 py-3.5 flex items-center justify-between border-b border-gray-200/60 dark:border-gray-800/80 bg-white/70 dark:bg-[#0c1222]/80 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <LogoWord sub="Core Platform" />
          <span className="hidden sm:inline-flex items-center text-[10px] font-extrabold uppercase tracking-wider bg-primary/10 text-primary dark:bg-primary/20 dark:text-primary-soft px-2.5 py-0.5 rounded-full border border-primary/20">
            INTERNAL ADMIN
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-9 h-9 rounded-xl bg-white dark:bg-[#161d31] border border-gray-200 dark:border-gray-700/70 text-muted dark:text-gray-300 grid place-items-center hover:bg-lavender dark:hover:bg-gray-800 transition cursor-pointer shadow-xs"
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            aria-label="Toggle Theme"
          >
            <Icon name={dark ? 'sun' : 'moon'} size={15} />
          </button>

          <button
            type="button"
            onClick={() => navigate('/login')}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700/70 text-xs font-semibold text-muted dark:text-gray-300 hover:bg-lavender dark:hover:bg-gray-800 transition"
          >
            <span>Customer / Vendor Portal</span>
            <span>→</span>
          </button>
        </div>
      </header>

      {/* Main Full-Screen Center Area */}
      <main className="flex-1 flex items-center justify-center p-4 sm:p-6 md:p-8">
        <div className="w-full max-w-4xl bg-white dark:bg-[#111728] rounded-3xl border border-gray-200/90 dark:border-gray-800/90 shadow-2xl shadow-navy/5 dark:shadow-black/40 overflow-hidden grid md:grid-cols-[44%_1fr] transition-all">
          {/* Brand Left Panel */}
          <aside className="hidden md:flex relative p-9 text-white flex-col justify-between bg-linear-to-br from-[#111d42] via-[#1d3676] to-[#293a9e]">
            <div className="relative">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white/90">
                STARVNT Core OS
              </div>
            </div>

            <div className="relative my-auto py-8">
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-snug">
                Welcome to Core Platform
              </h2>
              <p className="mt-2 text-white/80 text-xs sm:text-sm leading-relaxed">
                Platform control center for event execution, verified vendor governance, settlement controls, and matching intelligence.
              </p>
            </div>
          </aside>

          {/* Form Right Panel */}
          <div className="p-6 sm:p-8 md:p-10 flex flex-col justify-center bg-white dark:bg-[#111728] transition-colors">
            <div className="w-full max-w-md mx-auto">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black text-navy dark:text-white tracking-tight">
                    Sign In to Core
                  </h1>
                  <p className="text-xs sm:text-sm text-muted dark:text-gray-400 mt-1">
                    Enter your internal staff or Super Admin credentials
                  </p>
                </div>
              </div>

              <form aria-busy={busy} onSubmit={submit} className="mt-5 space-y-4">
                <div>
                  <label htmlFor="admin-login-email" className="text-xs font-bold text-ink/80 dark:text-gray-200 block mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="admin-login-email"
                    name="username"
                    type="email"
                    autoComplete="username"
                    autoCapitalize="none"
                    disabled={busy}
                    className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#172036] px-3.5 py-2.5 text-sm text-navy dark:text-white placeholder:text-muted/60 dark:placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      setMfaRequired(false);
                      setMfaToken('');
                      setError('');
                    }}
                    required
                  />
                </div>

                <div>
                  <label htmlFor="admin-login-password" className="text-xs font-bold text-ink/80 dark:text-gray-200 block mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="admin-login-password"
                      name="password"
                      type={passwordVisible ? 'text' : 'password'}
                      autoComplete="current-password"
                      autoCapitalize="none"
                      spellCheck={false}
                      disabled={busy}
                      className="w-full min-h-11 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#172036] px-3.5 pr-20 text-sm text-navy dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                      value={form.password}
                      onChange={(e) => {
                        setForm({ ...form, password: e.target.value });
                        setMfaRequired(false);
                        setMfaToken('');
                        setError('');
                      }}
                      required
                    />
                    <button
                      type="button"
                      aria-controls="admin-login-password"
                      aria-label={passwordVisible ? 'Hide password' : 'Show password'}
                      disabled={busy}
                      onClick={() => setPasswordVisible(visible => !visible)}
                      className="absolute inset-y-0 right-0 inline-flex min-w-16 items-center justify-center gap-1 rounded-r-xl px-2.5 text-xs font-semibold text-muted hover:text-navy focus-visible:outline-2 focus-visible:outline-primary dark:hover:text-white disabled:opacity-50"
                    >
                      <Icon name={passwordVisible ? 'eyeOff' : 'eye'} size={15} />
                      {passwordVisible ? 'Hide' : 'Show'}
                    </button>
                  </div>
                </div>

                {mfaRequired && (
                  <div>
                    <label htmlFor="admin-login-code" className="text-xs font-bold text-ink/80 dark:text-gray-200 block mb-1.5">
                      Authenticator code
                    </label>
                    <input
                      id="admin-login-code"
                      ref={mfaInput}
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      disabled={busy}
                      value={mfaToken}
                      onChange={(e) => setMfaToken(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                      className="w-full rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-[#172036] px-3.5 py-2.5 text-sm text-navy dark:text-white focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                      required
                    />
                  </div>
                )}

                {error && (
                  <div role="alert" className="text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-3.5 py-2.5 animate-fadeIn">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-primary hover:bg-primary-dark text-white font-extrabold py-2.5 text-sm shadow-md shadow-primary/25 transition disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
                >
                  {busy ? (
                    <>
                      <span className="w-3.5 h-3.5 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                      <span>Verifying Credentials…</span>
                    </>
                  ) : (
                    <span>Sign In to Platform</span>
                  )}
                </button>
              </form>

              <div className="mt-6 pt-4 border-t border-gray-100 dark:border-gray-800 flex items-center justify-end text-[11px] text-muted dark:text-gray-400">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="hover:underline text-muted dark:text-gray-400 hover:text-navy dark:hover:text-white"
                >
                  Vendor Login →
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="w-full text-center py-3 text-[11px] text-muted/70 dark:text-gray-500 border-t border-gray-200/50 dark:border-gray-800/60">
        STARVNT Internal Administrative Infrastructure · Restricted Access
      </footer>
    </div>
  );
}
