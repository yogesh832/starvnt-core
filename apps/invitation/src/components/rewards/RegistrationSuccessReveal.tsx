import { useEffect, useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { OFFICIAL_STARVNT_OFFICE } from '../../data/welcomeRewardsData';

interface RegistrationSuccessRevealProps {
  firstName: string | null;
  onComplete: () => void;
  onSkipToFreeInvitation: () => void;
}

/**
 * Screen 01 — Registration Success Reveal (Welcome Rewards 5.0)
 * Shown strictly once immediately after confirmed new customer registration.
 * - 0.95s–1.15s golden circular verification seal + expanding champagne ring + crisp checkmark.
 * - Immediately dismissible or skippable (zero forced blocking delay).
 * - Automatically respects `prefers-reduced-motion`.
 */
export function RegistrationSuccessReveal({
  firstName,
  onComplete,
  onSkipToFreeInvitation,
}: RegistrationSuccessRevealProps) {
  const [phase, setPhase] = useState<'entering' | 'sealed' | 'exiting'>('entering');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      const quick = window.setTimeout(() => onComplete(), 450);
      return () => window.clearTimeout(quick);
    }

    const t1 = window.setTimeout(() => setPhase('sealed'), 160);
    const t2 = window.setTimeout(() => setPhase('exiting'), 1050);
    const t3 = window.setTimeout(() => onComplete(), 1320);

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter') {
        onComplete();
      }
    };
    window.addEventListener('keydown', handleKey);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
      window.removeEventListener('keydown', handleKey);
    };
  }, [onComplete]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050507] px-6 text-center transition-opacity duration-300 ${
        phase === 'exiting' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle champagne volumetric spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,rgba(231,202,133,0.2),transparent_56%),radial-gradient(circle_at_50%_85%,rgba(114,81,181,0.12),transparent_52%)]"
      />

      <div className="relative z-10 flex max-w-lg flex-col items-center space-y-6">
        <img
          src={OFFICIAL_STARVNT_OFFICE.logoSrc}
          alt="StarVnt Entertainment"
          className="h-12 w-12 rounded-xl object-cover border border-[#C6A64F]/55 shadow-lg shadow-[#C6A64F]/15"
        />

        {/* Golden Circular Verification Seal + Expanding Ring */}
        <div className="relative flex h-24 w-24 items-center justify-center">
          <span
            aria-hidden="true"
            className={`absolute inset-0 rounded-full border border-[#E7CA85]/60 transition-all duration-700 ease-out ${
              phase === 'entering' ? 'scale-75 opacity-0' : 'scale-125 opacity-0'
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute inset-1 rounded-full border border-[#C6A64F]/40 transition-transform duration-500 ${
              phase === 'entering' ? 'scale-90' : 'scale-100'
            }`}
          />
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full border-2 border-[#E7CA85] bg-gradient-to-br from-[#2B200D] via-[#131015] to-[#08070B] text-[#E7CA85] shadow-2xl shadow-[#C6A64F]/25 transition-transform duration-500 ${
              phase === 'entering' ? 'scale-75 opacity-0' : 'scale-100 opacity-100'
            }`}
          >
            <Check className="h-9 w-9 stroke-[2.5]" />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-[#E7CA85]">
            ACCOUNT CREATED SUCCESSFULLY
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#FAF6EE]">
            YOUR JOURNEY BEGINS NOW
          </h2>
          <p className="text-sm text-[#CFC7B9] leading-relaxed">
            {firstName
              ? `Welcome to the STARVNT family, ${firstName}. Preparing your 100% free digital invitation workspace and exclusive Welcome Rewards.`
              : 'Welcome to the STARVNT family. Preparing your 100% free digital invitation workspace and exclusive Welcome Rewards.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onComplete}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-5 py-2.5 text-xs font-bold tracking-wider uppercase text-[#050507] hover:brightness-110 transition cursor-pointer"
          >
            <span>Enter Welcome Rewards</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onSkipToFreeInvitation}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-4 py-2.5 text-xs font-medium text-[#CFC7B9] hover:border-[#E7CA85]/60 hover:text-[#FAF6EE] transition cursor-pointer"
          >
            <span>Skip to Free Invitation</span>
          </button>
        </div>
      </div>
    </div>
  );
}
