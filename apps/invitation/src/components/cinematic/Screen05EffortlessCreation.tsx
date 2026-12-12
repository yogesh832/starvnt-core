import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Layers,
  Lock,
  Mic,
  QrCode,
  Send,
  Share2,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import { apiRequest, type ExternalProviderStatus } from '../../lib/api';
import {
  type CampaignAttribution,
  type CinematicLocale,
  MULTILINGUAL_MARKETING,
  resolveSampleForCategory,
  trackCinematicEvent,
} from '../../data/cinematicExperienceData';
import { cinematicAudio } from '../../lib/cinematicAudio';

export interface Screen05EffortlessCreationProps {
  locale: CinematicLocale;
  selectedCategoryKey: string;
  attribution: CampaignAttribution;
  onStartGuidedCreate: (opts?: { categoryKey?: string; themeKey?: string }) => void;
  onStartAuraAi: () => void;
  onSignUpFree: () => void;
}

const ASSEMBLY_LAYERS = [
  { id: 'A', label: 'Layer A', title: 'Event Category & Luxury Theme', detail: 'Royal Bengal Maroon & Antique Gold selected' },
  { id: 'B', label: 'Layer B', title: 'Names, Date & Venue Details', detail: 'Arjun & Ishita · Sunday, 21 Feb 2027 · Kolkata' },
  { id: 'C', label: 'Layer C', title: 'Personal Photographs', detail: 'Real uploaded hero portrait & gallery frames' },
  { id: 'D', label: 'Layer D', title: 'Editorial Typography & Ornaments', detail: 'Cormorant serif + Bengali alpana gold borders' },
  { id: 'E', label: 'Layer E', title: 'Multilingual Translation', detail: 'English, বাংলা & हिन्दी kept factually consistent' },
  { id: 'F', label: 'Layer F', title: 'Interactive Guest Features', detail: 'Countdown, venue directions, calendar & RSVP' },
] as const;

export const Screen05EffortlessCreation: React.FC<Screen05EffortlessCreationProps> = ({
  locale,
  selectedCategoryKey,
  attribution,
  onStartGuidedCreate,
  onStartAuraAi,
  onSignUpFree,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeStage, setActiveStage] = useState<1 | 2 | 3>(1);
  const [activeLayerCount, setActiveLayerCount] = useState<number>(6);
  const [providers, setProviders] = useState<ExternalProviderStatus | null>(null);
  const [copiedSample, setCopiedSample] = useState(false);

  const sample = useMemo(() => resolveSampleForCategory(selectedCategoryKey), [selectedCategoryKey]);

  // Fetch real configured auth providers so Stage 01 only advertises genuine configured methods
  useEffect(() => {
    let active = true;
    apiRequest<{ providers: ExternalProviderStatus }>('/api/auth/providers').then((res) => {
      if (active && res.ok && res.data?.providers) {
        setProviders(res.data.providers);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Track How It Works section view once
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          trackCinematicEvent('how_it_works_viewed', {
            dedupeKey: 'screen05_how_it_works_viewed',
            locale,
            attribution,
          });
        }
      },
      { threshold: 0.18 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [locale, attribution]);

  const handleSelectStage = (stageNum: 1 | 2 | 3) => {
    setActiveStage(stageNum);
    cinematicAudio.playCue('stage-select');
    trackCinematicEvent('creation_stage_selected', {
      stage: `stage_0${stageNum}`,
      locale,
      attribution,
    });
  };

  const handleCopyDemoLink = () => {
    setCopiedSample(true);
    window.setTimeout(() => setCopiedSample(false), 3000);
  };

  const headline = MULTILINGUAL_MARKETING.screen05Headline[locale];
  const stageLabels = MULTILINGUAL_MARKETING.screen05Stages[locale];

  return (
    <section
      id="screen-05-how-it-works"
      ref={sectionRef}
      aria-label="Screen 05 — The Effortless Creation"
      className="relative overflow-hidden border-t border-[#C6A64F]/25 bg-[#050507] text-[#FAF6EE] py-20 sm:py-28 px-4 sm:px-6 lg:px-10"
    >
      {/* Subtle Spotlight Atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 h-[480px] w-[82vw] rounded-full opacity-25 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at 50% 25%, rgba(231, 202, 133, 0.28) 0%, rgba(114, 81, 181, 0.12) 55%, transparent 78%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="max-w-3xl">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
            <Sparkles className="w-3.5 h-3.5 text-[#C6A64F]" aria-hidden="true" />
            <span>THE EFFORTLESS CREATION · NO CODING · NO DESIGN SKILLS · ZERO COST</span>
          </div>
          <h2 className="mt-3 font-display text-4xl sm:text-6xl font-semibold leading-[1.03] text-[#FAF6EE] [text-wrap:balance]">
            <span className="block">{headline[0]}</span>
            <span className="block sv-gold-foil">{headline[1]}</span>
          </h2>
          <p className="mt-4 text-sm sm:text-base text-[#CEC6B8] max-w-2xl leading-relaxed">
            Creating something extraordinary should never feel complicated. Select any stage below to inspect how STARVNT takes you from free signup to sharing with every guest.
          </p>
        </div>

        {/* ================================================================= */}
        {/* Three Connected Black Marble & Metallic Gold Platforms            */}
        {/* ================================================================= */}
        <div className="relative mt-12">
          {/* Desktop Golden Connection Trails SVG behind the 3 platforms */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 120"
            className="hidden lg:block pointer-events-none absolute top-14 inset-x-0 w-full h-24 z-0"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="svPlatformLink" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#C6A64F" stopOpacity="0.25" />
                <stop offset="50%" stopColor="#E7CA85" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#7251B5" stopOpacity="0.5" />
              </linearGradient>
            </defs>
            <path
              d="M 180 60 C 360 10, 480 110, 600 60 C 720 10, 840 110, 1020 60"
              fill="none"
              stroke="url(#svPlatformLink)"
              strokeWidth="2"
              strokeDasharray="6 6"
            />
          </svg>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-3 gap-5">
            {(
              [
                {
                  num: 1 as const,
                  code: '01',
                  title: stageLabels[0],
                  headline: 'Create Your Free Account.',
                  desc: 'Your celebration begins with a simple, secure free signup.',
                  Icon: UserCheck,
                },
                {
                  num: 2 as const,
                  code: '02',
                  title: stageLabels[1],
                  headline: 'Your Event. Your Style.',
                  desc: 'Choose a design, add your real details & photos, or speak with Aura+ AI.',
                  Icon: Layers,
                },
                {
                  num: 3 as const,
                  code: '03',
                  title: stageLabels[2],
                  headline: 'Create Once. Share With Everyone.',
                  desc: 'Publish your live link and share via WhatsApp, QR code, or link copy.',
                  Icon: Send,
                },
              ] as const
            ).map(({ num, code, title, headline: h, desc, Icon }) => {
              const selected = activeStage === num;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleSelectStage(num)}
                  aria-pressed={selected}
                  className={`sv-black-marble text-left rounded-2xl border p-6 transition-all duration-300 cursor-pointer ${
                    selected
                      ? 'border-[#E7CA85] -translate-y-1 shadow-[0_24px_60px_-14px_rgba(198,166,79,0.28)]'
                      : 'border-[#C6A64F]/25 hover:border-[#C6A64F]/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-display text-4xl font-semibold sv-gold-foil leading-none">
                      {code}
                    </span>
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl border ${
                        selected
                          ? 'border-[#E7CA85] bg-[#C6A64F]/20 text-[#E7CA85]'
                          : 'border-[#C6A64F]/25 bg-[#0A0A10] text-[#B8AE9E]'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                  </div>

                  <div className="mt-4 text-[11px] font-semibold tracking-[0.18em] text-[#E7CA85]">
                    {title}
                  </div>
                  <h3 className="mt-1 font-display text-2xl font-semibold text-[#FAF6EE]">{h}</h3>
                  <p className="mt-2 text-xs sm:text-sm text-[#BDB5AA] leading-relaxed">{desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* ================================================================= */}
        {/* Interactive Stage Inspection Viewport (No Sequential Lock!)       */}
        {/* ================================================================= */}
        <div className="mt-7 sv-black-marble rounded-3xl border border-[#C6A64F]/35 p-6 sm:p-8 lg:p-10">
          {/* STAGE 01: AUTHENTICATION DEMONSTRATION (Honest Configured Providers) */}
          {activeStage === 1 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85]">
                  STAGE 01 · SECURE FREE ACCOUNT
                </div>
                <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
                  Create Your Free Account in Seconds.
                </h3>
                <p className="text-sm text-[#CEC6B8] leading-relaxed">
                  Every host gets a private STARVNT workspace to save drafts, upload real event media, manage guest RSVPs, and publish invitations at zero cost.
                </p>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-3 rounded-xl border border-[#C6A64F]/30 bg-[#0A0A12] px-4 py-3 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#E7CA85] shrink-0" />
                    <span>Email &amp; Password Free Registration — Active &amp; Ready</span>
                  </div>
                  {providers?.googleOAuth.configured && (
                    <div className="flex items-center gap-3 rounded-xl border border-[#C6A64F]/30 bg-[#0A0A12] px-4 py-3 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#E7CA85] shrink-0" />
                      <span>Google Sign-In — Configured</span>
                    </div>
                  )}
                  {providers?.mobileOtp.configured && (
                    <div className="flex items-center gap-3 rounded-xl border border-[#C6A64F]/30 bg-[#0A0A12] px-4 py-3 text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#E7CA85] shrink-0" />
                      <span>Mobile Phone OTP — Configured</span>
                    </div>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      trackCinematicEvent('registration_started', {
                        stage: 'screen05_stage01',
                        locale,
                        attribution,
                      });
                      onSignUpFree();
                    }}
                    className="sv-gold-button min-h-[48px] px-6 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-[0.06em] inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>SIGN UP FREE</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <p className="mt-2 text-[11px] text-[#9E9588]">
                    Opens the secure STARVNT registration page. No credentials are collected inside this preview.
                  </p>
                </div>
              </div>

              {/* Illustrative Glass Registration Card Preview */}
              <div className="lg:col-span-6">
                <div className="mx-auto max-w-md rounded-2xl border border-[#C6A64F]/35 bg-[#090910] p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#C6A64F]/20 pb-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#E7CA85]">
                      <Lock className="w-4 h-4" />
                      <span>STARVNT ACCOUNT PREVIEW</span>
                    </div>
                    <span className="text-[11px] text-[#9E9588]">Illustrative</span>
                  </div>
                  <div className="space-y-3 text-xs">
                    <div className="rounded-lg border border-[#FAF6EE]/12 bg-[#12121B] px-3.5 py-2.5 text-[#DED6C9]">
                      Host Name · Example: Arjun Sen
                    </div>
                    <div className="rounded-lg border border-[#FAF6EE]/12 bg-[#12121B] px-3.5 py-2.5 text-[#DED6C9]">
                      Email · arjun.example@starvnt.com
                    </div>
                    <div className="rounded-lg border border-[#C6A64F]/40 bg-[#C6A64F]/12 px-3.5 py-2.5 text-[#E7CA85] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Private workspace unlocked · 100% Free Forever</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 02: INVITATION ASSEMBLY ENGINE + GUIDED VS AURA+ AI PATHS */}
          {activeStage === 2 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-6 space-y-5">
                <div>
                  <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85]">
                    STAGE 02 · INVITATION ASSEMBLY ENGINE
                  </div>
                  <h3 className="mt-1 font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
                    Your Event. Your Style.
                  </h3>
                  <p className="mt-2 text-sm text-[#CEC6B8]">
                    Inspect how STARVNT layers your real event details, photographs, ornaments, and language into one cohesive digital invitation — choose either creation path:
                  </p>
                </div>

                {/* Two Equal Supported Creation Paths: Guided Builder vs Aura+ AI */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="rounded-2xl border border-[#C6A64F]/30 bg-[#0A0A12] p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#E7CA85]">
                        <SlidersHorizontal className="w-4 h-4" />
                        <span>PATH A · GUIDED BUILDER</span>
                      </div>
                      <p className="mt-2 text-xs text-[#C7BFB1] leading-relaxed">
                        Choose event · Enter details · Add photos · Choose language · Pick design · Preview · Publish.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        trackCinematicEvent('guided_builder_cta_clicked', {
                          category: selectedCategoryKey,
                          locale,
                          attribution,
                        });
                        onStartGuidedCreate({ categoryKey: selectedCategoryKey });
                      }}
                      className="mt-4 min-h-[42px] w-full rounded-xl bg-[#C6A64F] text-[#050507] text-xs font-bold hover:bg-[#E7CA85] transition cursor-pointer"
                    >
                      Personalize with Builder
                    </button>
                  </div>

                  <div className="rounded-2xl border border-[#7251B5]/45 bg-[#0E0B18] p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-semibold text-[#C9B3F5]">
                        <Mic className="w-4 h-4 text-[#9B7EE0]" />
                        <span>PATH B · AURA+ AI</span>
                      </div>
                      <p className="mt-2 text-xs text-[#D0C8DC] leading-relaxed">
                        Describe your celebration by voice or chat · Review organized details · Personalize · Publish.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        trackCinematicEvent('aura_creation_cta_clicked', {
                          category: selectedCategoryKey,
                          locale,
                          attribution,
                        });
                        onStartAuraAi();
                      }}
                      className="mt-4 min-h-[42px] w-full rounded-xl border border-[#9B7EE0]/60 bg-[#7251B5]/25 text-[#FAF6EE] text-xs font-bold hover:bg-[#7251B5]/40 transition cursor-pointer"
                    >
                      Create with Aura+ AI
                    </button>
                  </div>
                </div>
              </div>

              {/* Interactive 6-Layer Assembly Controls */}
              <div className="lg:col-span-6 space-y-3">
                <div className="flex items-center justify-between text-xs text-[#C7BFB1]">
                  <span>Toggle assembly layers ({activeLayerCount} of 6 active)</span>
                  <button
                    type="button"
                    onClick={() => setActiveLayerCount((c) => (c >= 6 ? 1 : c + 1))}
                    className="text-[#E7CA85] font-semibold hover:underline cursor-pointer"
                  >
                    Step Layer →
                  </button>
                </div>

                <div className="space-y-2">
                  {ASSEMBLY_LAYERS.map((layer, idx) => {
                    const active = idx < activeLayerCount;
                    return (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setActiveLayerCount(idx + 1)}
                        className={`w-full text-left rounded-xl border px-4 py-2.5 transition flex items-center justify-between gap-3 cursor-pointer ${
                          active
                            ? 'border-[#C6A64F]/55 bg-[#12121D] text-[#FAF6EE]'
                            : 'border-[#FAF6EE]/10 bg-[#08080E] text-[#7D766B]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-semibold text-[#E7CA85]">
                            {layer.label} · {layer.title}
                          </div>
                          <div className="text-xs opacity-85 truncate">{layer.detail}</div>
                        </div>
                        <CheckCircle2
                          className={`w-4 h-4 shrink-0 ${active ? 'text-[#E7CA85]' : 'text-[#4B463F]'}`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* STAGE 03: PUBLISHING & SHARING DEMONSTRATION */}
          {activeStage === 3 && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-6 space-y-4">
                <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85]">
                  STAGE 03 · PUBLISH &amp; SHARE
                </div>
                <h3 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
                  Create Once. Share With Everyone.
                </h3>
                <p className="text-sm text-[#CEC6B8] leading-relaxed">
                  Publish your invitation to generate a dedicated link, downloadable QR code, and WhatsApp share message. Guests view your invitation directly in any browser without installing an app or signing in.
                </p>

                {/* Clearly Labeled Demonstration Link */}
                <div className="rounded-xl border border-[#C6A64F]/35 bg-[#090910] p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[10px] font-semibold tracking-[0.16em] text-[#E7CA85]">
                      SAMPLE DEMONSTRATION LINK
                    </div>
                    <div className="font-mono-tabular text-xs sm:text-sm text-[#FAF6EE] truncate mt-0.5">
                      starvnt.com/i/{sample.sampleShareSlug}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyDemoLink}
                    className="min-h-[38px] px-3 rounded-lg border border-[#C6A64F]/40 text-xs font-semibold text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{copiedSample ? 'Sample Noted' : 'Preview Copy'}</span>
                  </button>
                </div>

                {/* Supported Sharing Methods */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  {[
                    { label: 'WhatsApp', Icon: Share2 },
                    { label: 'Copy Link', Icon: Copy },
                    { label: 'QR Code', Icon: QrCode },
                    { label: 'Native Share', Icon: Send },
                  ].map(({ label, Icon }) => (
                    <div
                      key={label}
                      className="rounded-xl border border-[#C6A64F]/20 bg-[#0B0B12] p-3 flex flex-col items-center justify-center gap-1.5 text-center text-[#DED6C9]"
                    >
                      <Icon className="w-4 h-4 text-[#E7CA85]" />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Guest Phones Receiving the Invitation */}
              <div className="lg:col-span-6">
                <div className="grid grid-cols-2 gap-3.5">
                  {[
                    { guest: 'Guest View · Kolkata', detail: 'Opens in WhatsApp browser · Zero app install' },
                    { guest: 'Guest View · Overseas', detail: 'Switches to বাংলা or English · Submits RSVP' },
                  ].map((card) => (
                    <div
                      key={card.guest}
                      className="rounded-2xl border border-[#C6A64F]/35 bg-[#090910] p-4 space-y-2"
                    >
                      <div className="text-[10px] font-semibold tracking-[0.14em] text-[#E7CA85]">
                        {card.guest}
                      </div>
                      <div
                        className="rounded-xl border p-3 text-center"
                        style={{
                          backgroundColor: sample.palette.surface,
                          borderColor: sample.palette.border,
                        }}
                      >
                        <div className="font-display text-lg font-semibold text-[#FAF6EE]">
                          {sample.hostNames[locale]}
                        </div>
                        <div className="text-[11px] text-[#E7CA85] mt-0.5">
                          {sample.eventDateDisplay[locale]}
                        </div>
                        <div className="mt-2 text-[10px] text-[#DED5C7]">
                          Venue Map · Schedule · RSVP
                        </div>
                      </div>
                      <p className="text-[11px] text-[#A9A092]">{card.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ================================================================= */}
        {/* Scene 05 — The Effortless Finale: ₹0 + START CREATING FREE        */}
        {/* ================================================================= */}
        <div className="mt-14 rounded-3xl border border-[#C6A64F]/40 bg-gradient-to-b from-[#11111A] to-[#07070C] p-8 sm:p-12 text-center">
          <div className="text-xs font-semibold tracking-[0.24em] text-[#E7CA85]">
            01 — SIGN UP FREE · 02 — PERSONALIZE · 03 — PUBLISH &amp; SHARE
          </div>
          <p className="mt-3 font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
            No Coding. No Design Skills.
          </p>

          <div className="mt-3 font-display text-7xl sm:text-8xl lg:text-9xl font-semibold sv-gold-foil leading-none font-mono-tabular">
            ₹0
          </div>

          <p className="mt-3 text-sm sm:text-base font-semibold tracking-[0.18em] text-[#E7CA85]">
            PREMIUM EXPERIENCE. ABSOLUTELY FREE.
          </p>

          <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                trackCinematicEvent('start_creating_free_clicked', {
                  stage: 'screen05_finale',
                  category: selectedCategoryKey,
                  locale,
                  attribution,
                });
                onStartGuidedCreate({ categoryKey: selectedCategoryKey });
              }}
              className="sv-gold-button min-h-[54px] px-8 py-3.5 rounded-xl font-bold text-sm tracking-[0.08em] inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap"
            >
              <span>START CREATING FREE</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <p className="mt-3 text-xs text-[#9E9588]">
            Free account required to create invitations. · Optional vendor bookings are billed separately.
          </p>
        </div>

        {/* ================================================================= */}
        {/* Screen 06 Continuity Handoff — Meet Aura+ AI Emerging Orb         */}
        {/* ================================================================= */}
        <div
          id="screen-06-aura-preview"
          className="mt-16 pt-14 border-t border-[#7251B5]/30 text-center relative"
        >
          {/* Emerging Luminous Gold & Cosmic-Violet Aura+ AI Orb */}
          <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-full blur-2xl opacity-75"
              style={{
                background:
                  'radial-gradient(circle, rgba(231, 202, 133, 0.72) 0%, rgba(114, 81, 181, 0.65) 55%, transparent 80%)',
              }}
            />
            <div
              className="relative flex h-20 w-20 items-center justify-center rounded-full border border-[#E7CA85]/60 shadow-[0_0_50px_rgba(114,81,181,0.55)]"
              style={{
                background:
                  'radial-gradient(circle at 35% 30%, #fff4cf 0%, #e7ca85 28%, #7251b5 72%, #1d1238 100%)',
              }}
            >
              <Mic className="w-7 h-7 text-[#050507]" />
            </div>
          </div>

          <p className="mt-6 text-[11px] font-semibold tracking-[0.24em] text-[#C9B3F5]">
            NEXT EXPERIENCE · POWERED BY AURA+ AI
          </p>
          <h3 className="mt-3 font-display text-3xl sm:text-5xl font-semibold text-[#FAF6EE] max-w-2xl mx-auto leading-[1.08] [text-wrap:balance]">
            What if creating an invitation was as simple as talking?
          </h3>

          {/* Static Refined Audio Waveform Visual */}
          <div className="mt-6 flex items-center justify-center gap-1.5 h-8" aria-hidden="true">
            {[14, 24, 32, 20, 36, 28, 18, 30, 22, 14].map((h, i) => (
              <span
                key={i}
                className="w-1 rounded-full"
                style={{
                  height: `${h}px`,
                  background: i % 2 === 0 ? '#E7CA85' : '#9B7EE0',
                  opacity: 0.85,
                }}
              />
            ))}
          </div>

          <div className="mt-7">
            <button
              type="button"
              onClick={() => {
                trackCinematicEvent('aura_creation_cta_clicked', {
                  stage: 'screen06_handoff',
                  locale,
                  attribution,
                });
                onStartAuraAi();
              }}
              className="min-h-[48px] px-7 py-3 rounded-xl border border-[#9B7EE0]/60 bg-[#7251B5]/20 text-xs sm:text-sm font-semibold tracking-[0.08em] text-[#FAF6EE] hover:bg-[#7251B5]/35 hover:border-[#E7CA85] transition inline-flex items-center gap-2 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#E7CA85]" />
              <span>SIGN UP &amp; TALK TO AURA+ AI — FREE</span>
              <ArrowRight className="w-4 h-4 text-[#E7CA85]" />
            </button>
            <p className="mt-2.5 text-[11px] text-[#9E9588]">
              Free account required to use Aura+ AI voice &amp; conversational invitation creation.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};
