import { useEffect, useState } from 'react';
import { Shield, SlidersHorizontal, X } from 'lucide-react';
import {
  acceptAllConsent,
  getConsentState,
  rejectOptionalConsent,
  saveConsentPreferences,
  subscribeConsent,
  subscribeConsentModalOpen,
  withdrawConsent,
  type ConsentState,
} from '../analytics/consent';

export function ConsentBanner() {
  const [consent, setConsent] = useState<ConsentState>(() => getConsentState());
  const [modalOpen, setModalOpen] = useState(false);
  const [analyticsEnabled, setAnalyticsEnabled] = useState<boolean>(consent.analytics);
  const [marketingEnabled, setMarketingEnabled] = useState<boolean>(consent.marketing);

  useEffect(() => {
    const unsubConsent = subscribeConsent((next) => {
      setConsent(next);
      setAnalyticsEnabled(next.analytics);
      setMarketingEnabled(next.marketing);
    });
    const unsubModal = subscribeConsentModalOpen(() => {
      const latest = getConsentState();
      setConsent(latest);
      setAnalyticsEnabled(latest.analytics);
      setMarketingEnabled(latest.marketing);
      setModalOpen(true);
    });
    return () => {
      unsubConsent();
      unsubModal();
    };
  }, []);

  const showBanner = consent.status === 'unset' && !modalOpen;

  function handleAcceptAll() {
    acceptAllConsent();
    setModalOpen(false);
  }

  function handleRejectOptional() {
    rejectOptionalConsent();
    setModalOpen(false);
  }

  function handleSavePreferences() {
    saveConsentPreferences({
      analytics: analyticsEnabled,
      marketing: marketingEnabled,
    });
    setModalOpen(false);
  }

  function handleWithdraw() {
    withdrawConsent();
    setModalOpen(false);
  }

  return (
    <>
      {/* Non-intrusive bottom-right consent card (positioned above mobile CTA bar on small screens) */}
      {showBanner && (
        <aside
          aria-label="Privacy and Tracking Preferences"
          className="fixed bottom-16 left-3 right-3 z-50 lg:bottom-5 lg:left-auto lg:right-5 lg:w-[420px] rounded-xl border border-[#C6A64F]/40 bg-[#0A0A10]/96 p-4 text-[#FAF6EE] shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#C6A64F]/40 bg-[#14141D] text-[#E7CA85]">
              <Shield className="h-4 w-4" />
            </span>
            <div className="space-y-1.5 text-xs">
              <div className="font-semibold tracking-wide text-[#FAF6EE]">
                Privacy &amp; Analytics Preferences
              </div>
              <p className="leading-relaxed text-[#CFC7B9]">
                STARVNT uses optional Google Tag Manager analytics and Meta Pixel conversion measurement to improve your experience. We never share private invitation text, passwords, or guest contact details.
              </p>
            </div>
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAcceptAll}
              className="flex-1 min-h-[38px] rounded-lg bg-[#C6A64F] px-3.5 py-2 text-xs font-semibold text-[#050507] hover:bg-[#E7CA85] transition cursor-pointer"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={handleRejectOptional}
              className="flex-1 min-h-[38px] rounded-lg border border-[#C6A64F]/40 bg-[#14141D] px-3.5 py-2 text-xs font-medium text-[#FAF6EE] hover:border-[#E7CA85] transition cursor-pointer"
            >
              Reject Optional
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="w-full sm:w-auto min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#E7CA85] hover:text-[#FAF6EE] transition cursor-pointer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Manage Preferences
            </button>
          </div>
        </aside>
      )}

      {/* Full Preferences & Consent Withdrawal Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="starvnt-consent-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#C6A64F]/45 bg-[#0A0A10] text-[#FAF6EE] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#C6A64F]/20 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <Shield className="h-4 w-4 text-[#E7CA85]" />
                <h2 id="starvnt-consent-modal-title" className="font-display text-lg font-semibold text-[#FAF6EE]">
                  STARVNT Privacy &amp; Cookie Settings
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close privacy settings"
                className="rounded-lg p-1.5 text-[#BDB5AA] hover:bg-white/5 hover:text-[#FAF6EE] transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 px-5 py-4 text-xs">
              <p className="leading-relaxed text-[#CFC7B9]">
                Control how StarVnt Entertainment uses optional analytics and marketing measurement. Private invitation content, guest names, emails, phone numbers, and authentication secrets are never sent to advertising platforms.
              </p>

              {/* Strictly Necessary */}
              <div className="rounded-xl border border-white/10 bg-[#12121B] p-3.5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="font-semibold text-[#FAF6EE]">Essential Account &amp; Security</div>
                  <p className="text-[11px] leading-relaxed text-[#B5AC9D]">
                    Required for secure login sessions, invitation draft autosave, and consent preferences.
                  </p>
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[#E7CA85]">Always On</span>
              </div>

              {/* Analytics (GTM) */}
              <label className="rounded-xl border border-white/10 bg-[#12121B] p-3.5 flex items-start justify-between gap-4 cursor-pointer">
                <div className="space-y-1">
                  <div className="font-semibold text-[#FAF6EE]">Analytics Measurement (Google Tag Manager)</div>
                  <p className="text-[11px] leading-relaxed text-[#B5AC9D]">
                    Measures page navigation and invitation builder funnel reliability without collecting private guest data.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={analyticsEnabled}
                  onChange={(e) => setAnalyticsEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C6A64F] cursor-pointer"
                />
              </label>

              {/* Marketing (Meta Pixel & UTM Attribution) */}
              <label className="rounded-xl border border-white/10 bg-[#12121B] p-3.5 flex items-start justify-between gap-4 cursor-pointer">
                <div className="space-y-1">
                  <div className="font-semibold text-[#FAF6EE]">Marketing &amp; Attribution (Meta Pixel)</div>
                  <p className="text-[11px] leading-relaxed text-[#B5AC9D]">
                    Enables Meta Pixel conversion events and remembers campaign UTM/click parameters across visits.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={marketingEnabled}
                  onChange={(e) => setMarketingEnabled(e.target.checked)}
                  className="mt-1 h-4 w-4 accent-[#C6A64F] cursor-pointer"
                />
              </label>

              {consent.status !== 'unset' && (
                <div className="flex items-center justify-between pt-1 text-[11px] text-[#9E9689]">
                  <span>
                    Current choice: <strong className="text-[#E7CA85] capitalize">{consent.status}</strong>
                  </span>
                  {(consent.analytics || consent.marketing) && (
                    <button
                      type="button"
                      onClick={handleWithdraw}
                      className="text-[#E7CA85] underline hover:text-[#FAF6EE] cursor-pointer"
                    >
                      Withdraw Consent
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#C6A64F]/20 bg-[#07070B] px-5 py-3.5">
              <button
                type="button"
                onClick={handleRejectOptional}
                className="min-h-[38px] rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-[#D2C9BA] hover:border-[#C6A64F]/50 hover:text-[#FAF6EE] transition cursor-pointer"
              >
                Reject Optional Tracking
              </button>
              <button
                type="button"
                onClick={handleSavePreferences}
                className="min-h-[38px] rounded-lg border border-[#C6A64F]/60 bg-[#161621] px-4 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#1E1D2B] transition cursor-pointer"
              >
                Save Preferences
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="min-h-[38px] rounded-lg bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#050507] hover:bg-[#E7CA85] transition cursor-pointer"
              >
                Accept All
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
