import React, { Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Eye,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { type AuthUser, type EventThemeDef } from '../../lib/api';
import { type LocalInvitationDraft } from '../../lib/localDraftStore';
import {
  type CampaignAttribution,
  type CinematicLocale,
  REFERENCE_MEDIA,
  trackCinematicEvent,
} from '../../data/cinematicExperienceData';
import { cinematicAudio } from '../../lib/cinematicAudio';

const SharedCinematicCanvas = React.lazy(() =>
  import('./SharedCinematicCanvas').then((m) => ({ default: m.SharedCinematicCanvas })),
);

export interface Screen01And02StageProps {
  user: AuthUser | null;
  locale: CinematicLocale;
  onChangeLocale: (next: CinematicLocale) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  activeCategoryKey: string;
  themes: EventThemeDef[];
  reducedMotion: boolean;
  isMobile: boolean;
  attribution: CampaignAttribution;
  localDraft: LocalInvitationDraft | null;
  onResumeDraft: () => void;
  onDeleteDraft: () => void;
  onPrimaryCreate: (opts?: { categoryKey?: string; themeKey?: string }) => void;
  onExperienceLiveDemo: (categoryKey?: string) => void;
  onExploreDesigns: () => void;
}

interface RevealCardItem {
  categoryKey: string;
  title: string;
  paletteLabel: string;
  accent: string;
  bgClass: string;
  defaultThemeKey: string;
  posterUrl: string;
}

const SUPPORTING_REVEAL_CARDS: RevealCardItem[] = [
  {
    categoryKey: 'wedding',
    title: 'Royal Wedding',
    paletteLabel: 'Maroon & Antique Gold',
    accent: '#E7CA85',
    bgClass: 'from-[#4E1122] to-[#260711]',
    defaultThemeKey: 'royal-bengal-gold',
    posterUrl: REFERENCE_MEDIA.weddingPoster,
  },
  {
    categoryKey: 'birthday',
    title: 'Birthday Celebration',
    paletteLabel: 'Festive Pastel & Gold',
    accent: '#F4C6D7',
    bgClass: 'from-[#3B2135] to-[#1D101B]',
    defaultThemeKey: 'celestial-birthday-bloom',
    posterUrl: REFERENCE_MEDIA.birthdayPoster,
  },
  {
    categoryKey: 'anniversary',
    title: 'Anniversary',
    paletteLabel: 'Ivory & Champagne Gold',
    accent: '#E7CA85',
    bgClass: 'from-[#3A281E] to-[#1D140F]',
    defaultThemeKey: 'champagne-soiree-anniversary',
    posterUrl: REFERENCE_MEDIA.anniversaryPoster,
  },
  {
    categoryKey: 'corporate-event',
    title: 'Corporate Gala',
    paletteLabel: 'Executive Black & Gold',
    accent: '#C6A64F',
    bgClass: 'from-[#171923] to-[#08090D]',
    defaultThemeKey: 'obsidian-executive-gala',
    posterUrl: REFERENCE_MEDIA.corporatePoster,
  },
];

const SCREEN02_STAGES = [
  {
    id: 'continuation',
    range: [0, 0.22],
    label: '01 · The Golden Opening',
    title: 'From a Simple Card. To an Extraordinary Experience.',
    copy: 'The champagne-gold envelope awakens and opens around its hinge as warm golden light rises from within.',
  },
  {
    id: 'transformation',
    range: [0.22, 0.56],
    label: '02 · The Digital Transformation',
    title: 'A Living Invitation Emerges.',
    copy: 'A crafted Royal Bengal wedding experience rises vertically — personalized with your names, schedule, story, and language.',
  },
  {
    id: 'universe',
    range: [0.56, 0.8],
    label: '03 · Every Event. Every Emotion.',
    title: 'Every Celebration, One Signature Craft.',
    copy: 'Royal weddings, birthdays, anniversaries, and executive galas fan out in a unified luxury invitation collection.',
  },
  {
    id: 'finale',
    range: [0.8, 1.01],
    label: '04 · Premium Experience. Zero Cost.',
    title: '100% FREE Digital Invitation Creation.',
    copy: 'AI-Powered · Premium Designs · Multilingual · Easy Sharing — unlock everything with your free STARVNT account.',
  },
] as const;

export const Screen01And02Stage: React.FC<Screen01And02StageProps> = ({
  user,
  locale,
  onChangeLocale,
  soundEnabled,
  onToggleSound,
  activeCategoryKey,
  themes,
  reducedMotion,
  isMobile,
  attribution,
  localDraft,
  onResumeDraft,
  onDeleteDraft,
  onPrimaryCreate,
  onExperienceLiveDemo,
  onExploreDesigns,
}) => {
  const screen02Ref = useRef<HTMLDivElement | null>(null);
  const revealProgressRef = useRef<number>(reducedMotion ? 0.92 : 0);
  const [revealPercent, setRevealPercent] = useState<number>(reducedMotion ? 92 : 0);
  const lastAudioBucketRef = useRef<number>(0);

  // Scroll-driven normalized timeline for Screen 02 (forward & reverse, zero scroll hijacking)
  useEffect(() => {
    if (reducedMotion) {
      revealProgressRef.current = 0.95;
      setRevealPercent(95);
      return;
    }

    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const el = screen02Ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      // Progress starts at 0 when Screen 02 top enters viewport bottom/mid, hits 1 near Screen 02 bottom
      const totalTravel = Math.max(rect.height - vh * 0.45, 1);
      const traveled = vh * 0.55 - rect.top;
      const p = Math.max(0, Math.min(1, traveled / totalTravel));
      revealProgressRef.current = p;

      const pct = Math.round(p * 100);
      setRevealPercent((prev) => (Math.abs(prev - pct) >= 2 ? pct : prev));

      if (p > 0.12) {
        trackCinematicEvent('product_reveal_viewed', {
          dedupeKey: 'screen02_product_reveal_viewed',
          locale,
          attribution,
        });
      }

      // Optional user-enabled audio milestones (only on forward progression)
      const bucket = p > 0.72 ? 3 : p > 0.42 ? 2 : p > 0.18 ? 1 : 0;
      if (bucket > lastAudioBucketRef.current) {
        if (bucket === 1) cinematicAudio.playCue('envelope-open');
        if (bucket === 2) cinematicAudio.playCue('phone-rise');
        if (bucket === 3) cinematicAudio.playCue('aura-signature');
      }
      lastAudioBucketRef.current = bucket;
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [reducedMotion, locale, attribution]);

  const activeStageIndex = (() => {
    const p = revealPercent / 100;
    const idx = SCREEN02_STAGES.findIndex((s) => p >= s.range[0] && p < s.range[1]);
    return idx >= 0 ? idx : SCREEN02_STAGES.length - 1;
  })();

  const resolveThemeKeyForCard = (card: RevealCardItem): string => {
    const familyTarget =
      card.categoryKey === 'wedding'
        ? 'WEDDING'
        : card.categoryKey === 'birthday'
          ? 'BIRTHDAY'
          : card.categoryKey === 'anniversary'
            ? 'ANNIVERSARY'
            : 'CORPORATE';
    const liveMatch = themes.find((t) => t.family === familyTarget);
    return liveMatch?.key || card.defaultThemeKey;
  };

  return (
    <div className="relative bg-[#050507] text-[#FAF6EE]">
      {/* Persistent Sticky WebGL Stage shared continuously across Screen 01 & Screen 02 */}
      <div className="pointer-events-none sticky top-0 z-0 h-screen w-full overflow-hidden sv-cinematic-bg">
        {/* Volumetric Champagne-Gold Top Spotlight */}
        <div
          aria-hidden="true"
          className="absolute -top-24 right-[10%] h-[78vh] w-[55vw] rounded-full opacity-45 blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse at 50% 15%, rgba(231, 202, 133, 0.34) 0%, rgba(198, 166, 79, 0.12) 45%, transparent 74%)',
          }}
        />
        {/* Subtle Cosmic-Violet Aura+ AI Glow */}
        <div
          aria-hidden="true"
          className="absolute bottom-[12%] right-[16%] h-[42vh] w-[38vw] rounded-full opacity-30 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(114, 81, 181, 0.32) 0%, rgba(114, 81, 181, 0.05) 55%, transparent 75%)',
          }}
        />

        {/* Monumental Metallic FREE Reveal behind Smartphone in Screen 02 Scene 06 */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-[14%] lg:left-[44%] flex justify-center pointer-events-none transition-opacity duration-500"
          style={{
            opacity: Math.max(0, Math.min(0.95, (revealPercent - 62) / 28)),
            transform: `translateY(${Math.max(0, (100 - revealPercent) * 0.45)}px)`,
          }}
        >
          <span className="font-display text-[22vw] sm:text-[15vw] lg:text-[12vw] font-semibold tracking-[0.06em] leading-none sv-gold-foil select-none">
            FREE
          </span>
        </div>

        {/* Single Persistent 3D Envelope -> Smartphone -> Cards WebGL Canvas (Async Chunk with Instant Static Poster) */}
        <div className="absolute inset-0">
          <Suspense
            fallback={
              <img
                src={REFERENCE_MEDIA.screen01Hero}
                alt="STARVNT INVITE metallic champagne-gold envelope"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-right opacity-80"
              />
            }
          >
            <SharedCinematicCanvas
              revealProgressRef={revealProgressRef}
              activeCategoryKey={activeCategoryKey}
              reducedMotion={reducedMotion}
              isMobile={isMobile}
            />
          </Suspense>
        </div>

        {/* Measured Readability Scrim on Left Half for Crisp 4.5:1+ HTML Contrast */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050507]/92 via-[#050507]/58 to-transparent lg:via-[#050507]/45"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#050507] to-transparent"
        />
        <div aria-hidden="true" className="absolute inset-0 sv-film-grain" />
      </div>

      {/* ===================================================================== */}
      {/* SCREEN 01 — THE GOLDEN BEGINNING (Overlays Top of Sticky 3D Stage)    */}
      {/* ===================================================================== */}
      <section
        id="screen-01-hero"
        aria-label="STARVNT INVITE — The Golden Beginning"
        className="relative z-10 -mt-[100vh] min-h-screen flex flex-col justify-between pt-20 pb-8 px-4 sm:px-6 lg:px-10"
      >
        {/* Subtle Discreet Utility Strip: Language + Optional Sound Control (Off by default) */}
        <div className="mx-auto w-full max-w-7xl flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
            <Sparkles className="w-3.5 h-3.5 text-[#C6A64F] shrink-0" aria-hidden="true" />
            <span>THE FUTURE OF INVITATIONS IS HERE</span>
          </div>

          <div className="flex items-center gap-2">
            <div
              role="group"
              aria-label="Marketing Language"
              className="inline-flex items-center rounded-lg border border-[#C6A64F]/25 bg-[#0A0A0F]/85 p-0.5 text-xs"
            >
              {(
                [
                  { id: 'en', label: 'EN' },
                  { id: 'bn', label: 'বাংলা' },
                  { id: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeLocale(item.id)}
                  className={`min-h-[32px] px-2.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    locale === item.id
                      ? 'bg-[#C6A64F] text-[#050507] font-semibold'
                      : 'text-[#C8BFA8] hover:text-[#FAF6EE]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={soundEnabled}
              aria-label={soundEnabled ? 'Mute cinematic ambient audio' : 'Enable optional cinematic ambient audio'}
              className="min-h-[36px] px-3 rounded-lg border border-[#C6A64F]/25 bg-[#0A0A0F]/85 text-xs font-medium text-[#E7CA85] hover:border-[#E7CA85]/60 transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              <span>{soundEnabled ? 'Sound On' : 'Sound Off'}</span>
            </button>
          </div>
        </div>

        {/* Main Hero Composition — Immediate HTML Visibility, Zero Delay */}
        <div className="mx-auto w-full max-w-7xl my-auto py-8 lg:py-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* Mobile visual window showing 3D envelope breathing space above headline */}
            <div className="lg:hidden h-[240px] sm:h-[290px] w-full pointer-events-none" aria-hidden="true" />

            {/* Left Column: Real Semantic HTML Marketing Typography & Conversion CTAs */}
            <div className="lg:col-span-6 xl:col-span-6 text-left">
              <h1 className="font-display font-semibold tracking-tight text-[#FAF6EE] leading-[0.98] [text-wrap:balance]">
                <span className="block text-5xl sm:text-6xl xl:text-[4.65rem]">
                  Beautiful
                </span>
                <span className="block text-5xl sm:text-6xl xl:text-[4.65rem]">
                  Beginnings.
                </span>
                <span className="block mt-2 text-6xl sm:text-7xl xl:text-[5.6rem] tracking-[-0.01em] sv-gold-sweep-once">
                  100% FREE.
                </span>
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[#E6DFD3] max-w-lg leading-relaxed">
                Create beautiful, AI-powered digital invitations for every celebration.
              </p>

              <p className="mt-2 font-display italic text-lg sm:text-xl text-[#E7CA85]">
                Your Event. Your Language. Your Style.
              </p>

              {/* Primary Conversion CTA + Microcopy + Secondary CTA */}
              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  onClick={() => {
                    trackCinematicEvent('create_free_invitation_clicked', {
                      stage: 'screen01_hero',
                      locale,
                      attribution,
                    });
                    onPrimaryCreate();
                  }}
                  className="sv-gold-button min-h-[54px] px-7 py-3.5 rounded-xl font-bold text-sm sm:text-[15px] tracking-[0.06em] inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E7CA85]"
                >
                  <span>{user ? 'CREATE FREE INVITATION' : 'SIGN UP & CREATE FREE'}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>

              <p className="mt-2.5 text-xs text-[#AEA596]">
                Free account required to create invitations.
              </p>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => {
                    trackCinematicEvent('invitation_preview_opened', {
                      stage: 'screen01_secondary_cta',
                      locale,
                      attribution,
                    });
                    onExperienceLiveDemo('wedding');
                  }}
                  className="group inline-flex items-center gap-2 border-b border-[#C6A64F]/60 pb-1.5 text-xs sm:text-sm font-semibold tracking-[0.12em] text-[#E7CA85] hover:border-[#FAF6EE] hover:text-[#FAF6EE] transition-colors cursor-pointer"
                >
                  <span>EXPERIENCE A LIVE INVITATION</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              </div>

              {/* Authenticated User Draft Resume Card (Preserves Real User Draft Continuity) */}
              {user && localDraft && (
                <div className="mt-7 rounded-xl border border-[#C6A64F]/35 bg-[#0E0E16]/90 p-4 max-w-lg">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold tracking-[0.14em] text-[#E7CA85]">
                        CONTINUE YOUR DRAFT · STEP {localDraft.step} OF 7
                      </div>
                      <div className="font-display text-lg font-semibold text-[#FAF6EE] truncate">
                        {localDraft.titleEn.trim() || 'Untitled Invitation Draft'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={onResumeDraft}
                        className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#C6A64F] text-[#050507] text-xs font-bold hover:bg-[#E7CA85] transition inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Resume</span>
                      </button>
                      <button
                        type="button"
                        onClick={onDeleteDraft}
                        aria-label="Delete saved local draft"
                        className="min-h-[40px] min-w-[40px] rounded-lg border border-[#FAF6EE]/15 text-[#F0A0A0] hover:bg-[#3A161D] transition inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Clean Visual Window for the 3D Champagne-Gold Envelope */}
            <div className="hidden lg:block lg:col-span-6" aria-hidden="true" />
          </div>
        </div>

        {/* Bottom Brand Signature & Scroll Indicator */}
        <div className="mx-auto w-full max-w-7xl flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-[#C6A64F]/15 pt-4">
          <div className="text-center sm:text-left">
            <div className="text-[11px] font-semibold tracking-[0.16em] text-[#E7CA85]">
              DON&apos;T JUST INVITE. CREATE AN EXPERIENCE.
            </div>
            <div className="text-[11px] text-[#9A9184] mt-0.5">
              Powered by Aura+ AI · An Experience by STARVNT Entertainment
            </div>
          </div>

          <a
            href="#screen-02-reveal"
            className="inline-flex flex-col items-center gap-1 text-[11px] font-semibold tracking-[0.22em] text-[#C6A64F] hover:text-[#FAF6EE] transition-colors"
          >
            <span>SCROLL TO DISCOVER</span>
            <ChevronDown className="w-4 h-4" />
          </a>

          <div className="hidden sm:block text-[11px] text-[#8F8679] text-right">
            Zero Coding · Zero Design Skills · Free Account
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SCREEN 02 — THE GRAND PRODUCT REVEAL (Drives Same Persistent 3D Scene)*/}
      {/* ===================================================================== */}
      <section
        id="screen-02-reveal"
        ref={screen02Ref}
        aria-label="Screen 02 — The Grand Product Reveal"
        className="relative z-10 min-h-[210vh] px-4 sm:px-6 lg:px-10 pt-20 pb-24"
      >
        <div className="mx-auto w-full max-w-7xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            {/* Left Narrative Column: Sticky on Desktop while 3D Envelope Opens & Phone Emerges */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
                  THE EVOLUTION OF INVITATIONS
                </p>
                <h2 className="mt-3 font-display text-4xl sm:text-5xl xl:text-[3.4rem] font-semibold leading-[1.04] text-[#FAF6EE] [text-wrap:balance]">
                  From a Simple Card.{' '}
                  <span className="block text-[#E7CA85]">To an Extraordinary Experience.</span>
                </h2>
                <p className="mt-4 text-sm sm:text-base text-[#D7CFC2] leading-relaxed max-w-md">
                  Beautiful digital invitations, personalized for your celebration. Watch a classic gold envelope open into a living, interactive smartphone experience.
                </p>
              </div>

              {/* Scroll-Synchronized Narrative Milestones (Interactive jump or natural scroll) */}
              <div className="space-y-2.5 border-t border-[#C6A64F]/20 pt-5">
                {SCREEN02_STAGES.map((stage, idx) => {
                  const isActive = idx === activeStageIndex;
                  return (
                    <div
                      key={stage.id}
                      className={`rounded-xl border px-4 py-3 transition-colors duration-300 ${
                        isActive
                          ? 'border-[#C6A64F]/65 bg-[#0F0F17]/92'
                          : 'border-[#FAF6EE]/10 bg-[#09090F]/72 opacity-75'
                      }`}
                    >
                      <div className="text-[11px] font-semibold tracking-[0.14em] text-[#E7CA85]">
                        {stage.label}
                      </div>
                      <div className="font-display text-lg font-semibold text-[#FAF6EE] mt-0.5">
                        {stage.title}
                      </div>
                      {isActive && (
                        <p className="mt-1 text-xs text-[#CEC6B8] leading-relaxed">{stage.copy}</p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Verified FREE Value Proposition & Conversion CTAs */}
              <div className="rounded-2xl border border-[#C6A64F]/35 bg-[#0B0B12]/92 p-5">
                <div className="text-xs font-semibold tracking-[0.2em] text-[#E7CA85]">
                  PREMIUM EXPERIENCE. ZERO COST.
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#D5CEC2]">
                  <span>AI-Powered</span>
                  <span aria-hidden="true" className="text-[#C6A64F]">·</span>
                  <span>Premium Designs</span>
                  <span aria-hidden="true" className="text-[#C6A64F]">·</span>
                  <span>Multilingual</span>
                  <span aria-hidden="true" className="text-[#C6A64F]">·</span>
                  <span>Easy Sharing</span>
                </div>

                <div className="mt-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      trackCinematicEvent('create_free_invitation_clicked', {
                        stage: 'screen02_reveal',
                        locale,
                        attribution,
                      });
                      onPrimaryCreate();
                    }}
                    className="sv-gold-button min-h-[48px] px-6 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>CREATE YOURS — 100% FREE</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={onExploreDesigns}
                    className="min-h-[48px] px-4 py-3 rounded-xl border border-[#C6A64F]/40 bg-[#12121B] text-xs font-semibold tracking-[0.08em] text-[#E7CA85] hover:border-[#E7CA85] hover:text-[#FAF6EE] transition inline-flex items-center justify-center cursor-pointer whitespace-nowrap"
                  >
                    EXPLORE INVITATION DESIGNS
                  </button>
                </div>

                <p className="mt-2.5 text-[11px] text-[#9E9588]">
                  Free account required to create invitations. · Powered by Aura+ AI
                </p>
              </div>
            </div>

            {/* Right Column: Clear Space for 3D Smartphone & Cards + Accessible Interactive Template Strip */}
            <div className="lg:col-span-7 flex flex-col justify-end lg:min-h-[175vh]">
              {/* Accessible HTML Floating Invitation Cards Collection (Appears cleanly at Screen 02 Finale / Screen 03 Handoff) */}
              <div className="mt-auto rounded-2xl border border-[#C6A64F]/30 bg-[#08080E]/92 p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-4">
                  <div>
                    <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85]">
                      EVERY EVENT. EVERY EMOTION.
                    </div>
                    <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE] mt-0.5">
                      Explore Signature Invitation Worlds
                    </h3>
                  </div>
                  <span className="text-xs text-[#B5AC9E]">
                    Interactive sample demonstration · Arjun &amp; Ishita
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {SUPPORTING_REVEAL_CARDS.map((card) => {
                    const resolvedThemeKey = resolveThemeKeyForCard(card);
                    return (
                      <div
                        key={card.categoryKey}
                        className={`group relative overflow-hidden rounded-xl border border-[#C6A64F]/25 bg-gradient-to-br ${card.bgClass} p-4 transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#E7CA85]/70`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-[11px] font-medium text-[#E7CA85]">
                              {card.paletteLabel}
                            </div>
                            <div className="font-display text-xl font-semibold text-[#FAF6EE] mt-0.5">
                              {card.title}
                            </div>
                          </div>
                          <div className="h-14 w-11 shrink-0 overflow-hidden rounded-lg border border-[#C6A64F]/40 bg-[#050507]">
                            <img
                              src={card.posterUrl}
                              alt={`${card.title} invitation preview`}
                              loading="lazy"
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              trackCinematicEvent('invitation_preview_opened', {
                                category: card.categoryKey,
                                templateId: resolvedThemeKey,
                                locale,
                                attribution,
                              });
                              onExperienceLiveDemo(card.categoryKey);
                            }}
                            className="min-h-[38px] flex-1 rounded-lg border border-[#FAF6EE]/20 bg-[#050507]/65 px-3 py-1.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] transition inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5 text-[#E7CA85]" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              trackCinematicEvent('template_selected', {
                                category: card.categoryKey,
                                templateId: resolvedThemeKey,
                                locale,
                                attribution,
                              });
                              onPrimaryCreate({
                                categoryKey: card.categoryKey,
                                themeKey: resolvedThemeKey,
                              });
                            }}
                            className="min-h-[38px] flex-1 rounded-lg bg-[#C6A64F] px-3 py-1.5 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] transition inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                          >
                            <span>Use This Design</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
