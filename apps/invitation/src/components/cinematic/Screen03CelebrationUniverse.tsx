import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Eye, Search, Sparkles } from 'lucide-react';
import { type EventCategoryDef } from '../../lib/api';
import {
  type CampaignAttribution,
  CINEMATIC_SAMPLES,
  type CinematicLocale,
  MULTILINGUAL_MARKETING,
  REFERENCE_MEDIA,
  resolveSampleForCategory,
  trackCinematicEvent,
} from '../../data/cinematicExperienceData';
import { cinematicAudio } from '../../lib/cinematicAudio';

export interface Screen03CelebrationUniverseProps {
  locale: CinematicLocale;
  categories: EventCategoryDef[];
  selectedCategoryKey: string;
  onSelectCategory: (categoryKey: string) => void;
  onJumpToLiveDemo: (categoryKey: string) => void;
  onPrimaryCreate: (opts?: { categoryKey?: string; themeKey?: string }) => void;
  attribution: CampaignAttribution;
}

const FEATURED_WORLDS = [
  {
    key: 'wedding',
    navLabel: 'Wedding',
    audioCue: 'world-wedding' as const,
    atmosphereGradient:
      'radial-gradient(ellipse 80% 70% at 75% 25%, rgba(201, 162, 75, 0.24), transparent 62%), linear-gradient(135deg, #280711 0%, #4E1122 52%, #13040A 100%)',
    accentBorder: 'border-[#C9A24B]/45',
    badgeText: 'Royal Maroon · Antique Gold · Bengali Alpana',
    disclaimer: null,
  },
  {
    key: 'birthday',
    navLabel: 'Birthday',
    audioCue: 'world-birthday' as const,
    atmosphereGradient:
      'radial-gradient(ellipse 80% 70% at 75% 25%, rgba(244, 198, 215, 0.24), transparent 62%), linear-gradient(135deg, #1E1121 0%, #381F36 52%, #0E0911 100%)',
    accentBorder: 'border-[#F3C7D5]/40',
    badgeText: 'Champagne Gold · Festive Pastel · Kids & Adult Milestones',
    disclaimer: null,
  },
  {
    key: 'anniversary',
    navLabel: 'Anniversary',
    audioCue: 'world-anniversary' as const,
    atmosphereGradient:
      'radial-gradient(ellipse 80% 70% at 75% 25%, rgba(231, 202, 133, 0.22), transparent 62%), linear-gradient(135deg, #221016 0%, #3E1C26 52%, #0E080B 100%)',
    accentBorder: 'border-[#E7CA85]/45',
    badgeText: 'Candlelight Ivory · Blush Rose · Champagne Gold',
    disclaimer: null,
  },
  {
    key: 'corporate-event',
    navLabel: 'Corporate',
    audioCue: 'world-corporate' as const,
    atmosphereGradient:
      'radial-gradient(ellipse 80% 70% at 75% 25%, rgba(198, 166, 79, 0.2), transparent 62%), linear-gradient(135deg, #090B14 0%, #161A2C 52%, #050507 100%)',
    accentBorder: 'border-[#C6A64F]/40',
    badgeText: 'Executive Black · Metallic Gold · Conferences, Summits & Galas',
    disclaimer: 'Free offer applies to eligible digital invitation creation (event management services are separate).',
  },
] as const;

const INFINITE_CATEGORY_ORDER = [
  'engagement',
  'reception',
  'baby-shower',
  'housewarming',
  'festival',
  'private-party',
  'school-event',
  'college-event',
  'religious-ceremony',
  'rice-ceremony',
  'corporate-conference',
  'product-launch',
  'music-concert',
  'reunion',
  'custom-event',
];

export const Screen03CelebrationUniverse: React.FC<Screen03CelebrationUniverseProps> = ({
  locale,
  categories,
  selectedCategoryKey,
  onSelectCategory,
  onJumpToLiveDemo,
  onPrimaryCreate,
  attribution,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeWorldKey, setActiveWorldKey] = useState<string>(() => {
    if (FEATURED_WORLDS.some((w) => w.key === selectedCategoryKey)) return selectedCategoryKey;
    return 'wedding';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllInfinite, setShowAllInfinite] = useState(false);

  // Sync active world if campaign or user picks one of the 4 flagship worlds
  useEffect(() => {
    if (FEATURED_WORLDS.some((w) => w.key === selectedCategoryKey)) {
      setActiveWorldKey(selectedCategoryKey);
    }
  }, [selectedCategoryKey]);

  // Track section visibility once
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          trackCinematicEvent('celebration_universe_viewed', {
            dedupeKey: 'screen03_celebration_universe_viewed',
            locale,
            attribution,
          });
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [locale, attribution]);

  const activeWorld = useMemo(
    () => FEATURED_WORLDS.find((w) => w.key === activeWorldKey) || FEATURED_WORLDS[0],
    [activeWorldKey],
  );
  const activeSample = useMemo(() => resolveSampleForCategory(activeWorld.key), [activeWorld.key]);

  const infiniteCategories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return categories.filter(
        (c) =>
          c.label.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.key.toLowerCase().includes(q),
      );
    }
    if (showAllInfinite) return categories;
    const ordered = INFINITE_CATEGORY_ORDER.map((k) => categories.find((c) => c.key === k)).filter(
      (c): c is EventCategoryDef => Boolean(c),
    );
    return ordered.length > 0 ? ordered : categories.slice(0, 12);
  }, [categories, searchQuery, showAllInfinite]);

  const handleSwitchWorld = (worldKey: string, audioCue: (typeof FEATURED_WORLDS)[number]['audioCue']) => {
    setActiveWorldKey(worldKey);
    onSelectCategory(worldKey);
    cinematicAudio.playCue(audioCue);
    trackCinematicEvent('event_category_viewed', {
      category: worldKey,
      locale,
      attribution,
    });
  };

  const headlineLines = MULTILINGUAL_MARKETING.screen03Headline[locale];

  return (
    <section
      id="screen-03-universe"
      ref={sectionRef}
      aria-label="Screen 03 — The Celebration Universe"
      className="relative overflow-hidden border-t border-[#C6A64F]/20 bg-[#050507] text-[#FAF6EE] py-20 sm:py-28 px-4 sm:px-6 lg:px-10"
    >
      {/* Continuity Aura Backdrop connecting Screen 02 into Screen 03 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-[420px] w-[78vw] rounded-full opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse at 50% 40%, rgba(198, 166, 79, 0.22) 0%, rgba(114, 81, 181, 0.12) 48%, transparent 74%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-7xl">
        {/* Top Universe Header + Persistent Keyboard-Accessible Event Navigation Strip */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
              <Sparkles className="w-3.5 h-3.5 text-[#C6A64F]" aria-hidden="true" />
              <span>THE CELEBRATION UNIVERSE · POWERED BY AURA+ AI</span>
            </div>
            <h2 className="mt-3 font-display text-4xl sm:text-6xl font-semibold leading-[1.02] text-[#FAF6EE] [text-wrap:balance]">
              <span className="block">{headlineLines[0]}</span>
              <span className="block sv-gold-foil">{headlineLines[1]}</span>
            </h2>
            <p className="mt-3 text-base sm:text-lg font-semibold tracking-[0.06em] text-[#E7CA85]">
              {MULTILINGUAL_MARKETING.screen03Subhead[locale]}
            </p>
            <p className="mt-2 text-sm sm:text-base text-[#CEC6B8]">
              {MULTILINGUAL_MARKETING.screen03Supporting[locale]}
            </p>
          </div>

          {/* Persistent Event Navigation Strip: Wedding | Birthday | Anniversary | Corporate | More */}
          <nav
            aria-label="Jump to Celebration World"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#C6A64F]/25 bg-[#0A0A10] p-1.5 self-start lg:self-end"
          >
            {FEATURED_WORLDS.map((w) => {
              const isSelected = activeWorld.key === w.key;
              return (
                <button
                  key={w.key}
                  type="button"
                  onClick={() => handleSwitchWorld(w.key, w.audioCue)}
                  className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected
                      ? 'bg-[#C6A64F] text-[#050507]'
                      : 'text-[#CFC7B9] hover:text-[#FAF6EE] hover:bg-[#171722]'
                  }`}
                >
                  {w.navLabel}
                </button>
              );
            })}
            <a
              href="#infinite-celebrations-grid"
              className="min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold text-[#E7CA85] hover:bg-[#171722] transition-colors inline-flex items-center whitespace-nowrap"
            >
              More
            </a>
          </nav>
        </div>

        {/* Cinematic Event World Portal Stage (Transitions Smoothly Between Celebration Worlds) */}
        <div
          className={`mt-10 relative overflow-hidden rounded-3xl border ${activeWorld.accentBorder} transition-all duration-500`}
          style={{ background: activeWorld.atmosphereGradient }}
        >
          {/* Thin Golden & Cosmic-Violet Aura+ Connection Arc SVG */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 420"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="svAuraTrail" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#E7CA85" stopOpacity="0" />
                <stop offset="38%" stopColor="#E7CA85" stopOpacity="0.85" />
                <stop offset="68%" stopColor="#7251B5" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#C6A64F" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M -40 310 C 260 120, 620 370, 1240 110"
              fill="none"
              stroke="url(#svAuraTrail)"
              strokeWidth="1.8"
            />
            <path
              d="M -40 240 C 360 360, 740 80, 1240 260"
              fill="none"
              stroke="url(#svAuraTrail)"
              strokeWidth="1.2"
              opacity="0.7"
            />
          </svg>

          <div className="relative grid grid-cols-1 lg:grid-cols-12 gap-8 items-center p-6 sm:p-10 lg:p-12">
            {/* Left Side: Emotional World Typography & Category CTA */}
            <div className="lg:col-span-7 text-left">
              <div className="text-xs font-semibold tracking-[0.22em] text-[#E7CA85]">
                {activeSample.categoryTitle[locale]} · {activeWorld.badgeText}
              </div>

              <h3 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-semibold leading-[1.03] text-[#FAF6EE] [text-wrap:balance]">
                {activeSample.worldHeadline[locale]}
              </h3>

              <p className="mt-4 text-base sm:text-lg text-[#E6DDD0] max-w-xl leading-relaxed">
                {activeSample.worldSupporting[locale]}
              </p>

              {/* Sample Event Summary */}
              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                <div className="rounded-xl border border-[#FAF6EE]/12 bg-[#050507]/55 p-3.5">
                  <div className="text-[11px] font-semibold tracking-[0.14em] text-[#E7CA85]">
                    FEATURED DEMONSTRATION
                  </div>
                  <div className="font-display text-xl font-semibold text-[#FAF6EE] mt-0.5">
                    {activeSample.hostNames[locale]}
                  </div>
                  <div className="text-xs text-[#CEC5B7] mt-0.5">
                    {activeSample.eventDateDisplay[locale]}
                  </div>
                </div>
                <div className="rounded-xl border border-[#FAF6EE]/12 bg-[#050507]/55 p-3.5">
                  <div className="text-[11px] font-semibold tracking-[0.14em] text-[#E7CA85]">
                    INCLUDED FREE FEATURES
                  </div>
                  <div className="text-xs text-[#E4DCCF] mt-1 leading-relaxed">
                    Multilingual switching · Event schedule · Photo gallery · Venue map · Guest RSVP
                  </div>
                </div>
              </div>

              <div className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    trackCinematicEvent('event_category_selected', {
                      category: activeWorld.key,
                      templateId: activeSample.templateId,
                      locale,
                      attribution,
                    });
                    onPrimaryCreate({
                      categoryKey: activeWorld.key,
                      themeKey: activeSample.templateId,
                    });
                  }}
                  className="sv-gold-button min-h-[50px] px-6 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>{activeSample.worldCtaLabel}</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onSelectCategory(activeWorld.key);
                    onJumpToLiveDemo(activeWorld.key);
                  }}
                  className="min-h-[50px] px-5 py-3 rounded-xl border border-[#E7CA85]/45 bg-[#050507]/60 text-xs sm:text-sm font-semibold text-[#FAF6EE] hover:border-[#E7CA85] transition inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-[#E7CA85]" />
                  <span>Open Live {activeWorld.navLabel} Demo</span>
                </button>
              </div>

              <p className="mt-3 text-[11px] text-[#C5BAA8]">
                Free account required to create invitations.
                {activeWorld.disclaimer ? ` · ${activeWorld.disclaimer}` : ''}
              </p>
            </div>

            {/* Right Side: Floating Smartphone Preview Inside the Event World */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="relative w-full max-w-[300px] rounded-[2rem] border-2 border-[#C6A64F]/60 bg-[#07070B] p-2.5 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.85)]">
                <div className="mx-auto mb-2 h-1.5 w-16 rounded-full bg-[#242432]" aria-hidden="true" />
                <div
                  className="overflow-hidden rounded-[1.5rem] border p-5 text-center"
                  style={{
                    backgroundColor: activeSample.palette.surface,
                    borderColor: activeSample.palette.border,
                    color: activeSample.palette.ink,
                  }}
                >
                  <div className="text-[10px] font-semibold tracking-[0.2em] opacity-85" style={{ color: activeSample.palette.accentSoft }}>
                    {activeSample.coverKicker[locale]}
                  </div>
                  <div className="mx-auto mt-3 flex h-12 w-12 items-center justify-center rounded-full border text-sm font-display font-semibold" style={{ borderColor: activeSample.palette.accent, color: activeSample.palette.accentSoft }}>
                    {activeSample.initials}
                  </div>
                  <div className="mt-3 font-display text-3xl font-semibold leading-tight">
                    {activeSample.hostNames[locale]}
                  </div>
                  <div className="mt-1.5 text-xs font-medium" style={{ color: activeSample.palette.accentSoft }}>
                    {activeSample.eventDateDisplay[locale]}
                  </div>
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#C6A64F]/30 aspect-[4/3] bg-[#050507]">
                    <img
                      src={activeSample.heroVisualUrl}
                      alt={`${activeSample.categoryTitle.en} demonstration visual`}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <p className="mt-3 text-[11px] leading-relaxed line-clamp-2" style={{ color: activeSample.palette.muted }}>
                    {activeSample.welcomeMessage[locale]}
                  </p>
                  <button
                    type="button"
                    onClick={() => onJumpToLiveDemo(activeWorld.key)}
                    className="mt-4 w-full min-h-[40px] rounded-lg text-xs font-bold tracking-[0.06em] transition cursor-pointer"
                    style={{
                      backgroundColor: activeSample.palette.accent,
                      color: '#050507',
                    }}
                  >
                    EXPERIENCE LIVE SAMPLE
                  </button>
                </div>
              </div>
              <div className="mt-3 text-[11px] text-[#C8BEA9]">
                Fictional sample demonstration · Real builder uses your details
              </div>
            </div>
          </div>
        </div>

        {/* Four Flagship World Selector Cards (Quick Orbit Overview) */}
        <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {FEATURED_WORLDS.map((w) => {
            const sample = CINEMATIC_SAMPLES[w.key];
            const isSelected = activeWorld.key === w.key;
            return (
              <button
                key={w.key}
                type="button"
                onClick={() => handleSwitchWorld(w.key, w.audioCue)}
                className={`group text-left rounded-2xl border p-4 transition-all duration-200 cursor-pointer ${
                  isSelected
                    ? 'border-[#E7CA85] bg-[#14141F] -translate-y-0.5'
                    : 'border-[#C6A64F]/20 bg-[#0A0A10] hover:border-[#C6A64F]/60 hover:-translate-y-0.5'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold tracking-[0.16em] text-[#E7CA85]">
                    {sample.categoryTitle[locale]}
                  </span>
                  <span className="text-[11px] text-[#9E9588]">100% FREE</span>
                </div>
                <div className="mt-1.5 font-display text-xl font-semibold text-[#FAF6EE]">
                  {sample.hostNames[locale]}
                </div>
                <div className="mt-1 text-xs text-[#B5AC9D] line-clamp-2">
                  {sample.worldSupporting[locale]}
                </div>
              </button>
            );
          })}
        </div>

        {/* ================================================================= */}
        {/* Scene 06 & 08: Infinite Celebrations — All Real Builder Categories*/}
        {/* ================================================================= */}
        <div id="infinite-celebrations-grid" className="mt-16 pt-12 border-t border-[#C6A64F]/20">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-7">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
                LIFE IS FULL OF REASONS TO CELEBRATE
              </div>
              <h3 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
                Your Celebration Starts Here. <span className="sv-gold-foil">100% FREE.</span>
              </h3>
              <p className="mt-1.5 text-sm text-[#C4BBB0]">
                There is an invitation for every beautiful beginning — select any supported celebration below to preview or start creating.
              </p>
            </div>

            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-[#9E9588] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Filter supported celebration categories"
                placeholder="Search Wedding, Puja, Birthday, Gala..."
                className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#C6A64F]/30 bg-[#0D0D15] text-sm text-[#FAF6EE] placeholder:text-[#8E867B] focus:outline-none focus:border-[#E7CA85]"
              />
            </div>
          </div>

          {/* Interactive Supported Category Grid (Dynamically Loaded from /api/v1/templates) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {infiniteCategories.map((cat) => {
              const isChosen = selectedCategoryKey === cat.key;
              return (
                <div
                  key={cat.key}
                  className={`group rounded-xl border p-4 transition-all duration-200 flex flex-col justify-between min-h-[124px] ${
                    isChosen
                      ? 'border-[#E7CA85] bg-[#161522]'
                      : 'border-[#C6A64F]/20 bg-[#0B0B12] hover:border-[#C6A64F]/60'
                  }`}
                >
                  <div>
                    <div className="font-semibold text-sm text-[#FAF6EE] group-hover:text-[#E7CA85] transition-colors">
                      {cat.label}
                    </div>
                    <p className="mt-1 text-[11px] text-[#A89F92] line-clamp-2 leading-snug">
                      {cat.description}
                    </p>
                  </div>

                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        trackCinematicEvent('event_category_selected', {
                          category: cat.key,
                          locale,
                          attribution,
                        });
                        onPrimaryCreate({ categoryKey: cat.key });
                      }}
                      className="min-h-[34px] flex-1 rounded-lg bg-[#C6A64F]/15 border border-[#C6A64F]/35 px-2.5 text-[11px] font-semibold text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition cursor-pointer whitespace-nowrap"
                    >
                      Create Free
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCategory(cat.key);
                        onJumpToLiveDemo(cat.key);
                      }}
                      aria-label={`Preview ${cat.label} invitation sample`}
                      className="min-h-[34px] min-w-[34px] rounded-lg border border-[#FAF6EE]/15 text-[#CFC7B9] hover:border-[#E7CA85] hover:text-[#E7CA85] transition inline-flex items-center justify-center cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {!searchQuery && categories.length > infiniteCategories.length && (
            <div className="mt-6 text-center">
              <button
                type="button"
                onClick={() => setShowAllInfinite(true)}
                className="min-h-[44px] px-5 py-2 rounded-xl border border-[#C6A64F]/35 bg-[#0D0D15] text-xs sm:text-sm font-semibold text-[#E7CA85] hover:border-[#E7CA85] transition cursor-pointer"
              >
                Explore all {categories.length} supported event categories
              </button>
            </div>
          )}

          {/* Screen 03 Closing Conversion & Handoff Banner into Screen 04 */}
          <div className="mt-10 rounded-2xl border border-[#C6A64F]/30 bg-[#0C0C14] p-6 sm:p-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
            <div>
              <div className="text-xs font-semibold tracking-[0.2em] text-[#E7CA85]">
                NO DESIGN SKILLS REQUIRED · 100% FREE
              </div>
              <div className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
                Selected Celebration: <span className="text-[#E7CA85]">{resolveSampleForCategory(selectedCategoryKey).categoryTitle[locale]}</span>
              </div>
              <p className="mt-1 text-xs text-[#A89F92]">
                Free account required to create invitations. Or continue scrolling to experience it live below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onJumpToLiveDemo(selectedCategoryKey)}
                className="sv-gold-button min-h-[48px] px-6 py-3 rounded-xl font-bold text-xs sm:text-sm tracking-[0.06em] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>EXPERIENCE LIVE DEMO</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onPrimaryCreate({ categoryKey: selectedCategoryKey })}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-[#C6A64F]/45 bg-[#12121D] text-xs sm:text-sm font-semibold text-[#FAF6EE] hover:border-[#E7CA85] transition cursor-pointer whitespace-nowrap"
              >
                SIGN UP FREE
              </button>
            </div>
          </div>

          {/* Optional Reference Showcase Thumbnail Strip */}
          <div className="sr-only">
            <img src={REFERENCE_MEDIA.screen03Universe} alt="STARVNT Celebration Universe reference" referrerPolicy="no-referrer" />
          </div>
        </div>
      </div>
    </section>
  );
};
