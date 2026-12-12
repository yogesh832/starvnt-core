import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe2,
  Heart,
  Home,
  Image as ImageIcon,
  MapPin,
  Maximize2,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type CampaignAttribution,
  CINEMATIC_SAMPLES,
  type CinematicLocale,
  type CinematicSampleInvitation,
  resolveSampleForCategory,
  trackCinematicEvent,
} from '../../data/cinematicExperienceData';
import { cinematicAudio } from '../../lib/cinematicAudio';

export interface Screen04LiveInvitationDemoProps {
  selectedCategoryKey: string;
  onSelectCategory: (categoryKey: string) => void;
  locale: CinematicLocale;
  onChangeLocale: (locale: CinematicLocale) => void;
  reducedMotion: boolean;
  attribution: CampaignAttribution;
  onPrimaryCreate: (opts?: { categoryKey?: string; themeKey?: string }) => void;
}

type DemoSectionTab = 'home' | 'events' | 'gallery' | 'rsvp' | 'venue';

interface CountdownParts {
  completed: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

function computeCountdown(isoUtc: string): CountdownParts {
  const target = new Date(isoUtc).getTime();
  const diff = target - Date.now();
  if (Number.isNaN(target) || diff <= 0) {
    return { completed: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { completed: false, days, hours, minutes, seconds };
}

const FEATURE_SPOTLIGHTS: Array<{
  id: string;
  label: string;
  title: string;
  desc: string;
  targetTab: DemoSectionTab;
}> = [
  {
    id: 'memories',
    label: 'YOUR MEMORIES',
    title: 'Personal photographs & stories',
    desc: 'Curate real engagement, family, or milestone photos alongside your personal welcome story.',
    targetTab: 'gallery',
  },
  {
    id: 'celebration',
    label: 'YOUR CELEBRATION',
    title: 'Event schedule & live countdown',
    desc: 'Present every ceremony, timing, dress code, and live countdown in Asia/Kolkata or your timezone.',
    targetTab: 'events',
  },
  {
    id: 'language',
    label: 'YOUR LANGUAGE',
    title: 'Multilingual invitation experience',
    desc: 'Guests switch seamlessly between English, বাংলা, and हिन्दी while dates and venues stay exact.',
    targetTab: 'home',
  },
  {
    id: 'guests',
    label: 'YOUR GUESTS',
    title: 'Supported RSVP functionality',
    desc: 'Guests confirm attendance and party size effortlessly on published invitations without creating an account.',
    targetTab: 'rsvp',
  },
  {
    id: 'connection',
    label: 'YOUR CONNECTION',
    title: 'Digital sharing & venue directions',
    desc: 'Share your published link on WhatsApp with one-tap venue directions and calendar save.',
    targetTab: 'venue',
  },
];

const DEMO_CATEGORIES = [
  { key: 'wedding', label: 'Royal Wedding' },
  { key: 'birthday', label: 'Birthday' },
  { key: 'anniversary', label: 'Anniversary' },
  { key: 'corporate-event', label: 'Corporate' },
  { key: 'engagement', label: 'Engagement' },
  { key: 'baby-shower', label: 'Baby Shower' },
];

/** Reusable Bengali Alpana decorative corner ornament SVG */
const AlpanaCornerSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 80 80" fill="none" aria-hidden="true" className={className}>
    <path
      d="M6 74 V26 C6 15 15 6 26 6 H74"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M14 64 V28 C14 20 20 14 28 14 H64"
      stroke="currentColor"
      strokeWidth="0.9"
      strokeOpacity="0.65"
    />
    <circle cx="24" cy="24" r="4" stroke="currentColor" strokeWidth="1.2" />
    <circle cx="24" cy="24" r="1.4" fill="currentColor" />
    <path
      d="M36 14 Q42 22 48 14 M14 36 Q22 42 14 48"
      stroke="currentColor"
      strokeWidth="1"
      strokeOpacity="0.7"
    />
  </svg>
);

export const Screen04LiveInvitationDemo: React.FC<Screen04LiveInvitationDemoProps> = ({
  selectedCategoryKey,
  onSelectCategory,
  locale,
  onChangeLocale,
  reducedMotion,
  attribution,
  onPrimaryCreate,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const sample: CinematicSampleInvitation = useMemo(
    () => resolveSampleForCategory(selectedCategoryKey),
    [selectedCategoryKey],
  );

  // Doors start closed on first view (unless reducedMotion), never replay once opened for the same sample
  const [openedSampleIds, setOpenedSampleIds] = useState<Record<string, boolean>>({});
  const [doorsAnimating, setDoorsAnimating] = useState(false);
  const [activeTab, setActiveTab] = useState<DemoSectionTab>('home');
  const [rsvpChoice, setRsvpChoice] = useState<'accept' | 'decline' | null>(null);
  const [rsvpGuests, setRsvpGuests] = useState<number>(2);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const [calendarFeedback, setCalendarFeedback] = useState<string | null>(null);
  const [fullModalOpen, setFullModalOpen] = useState(false);
  const [countdown, setCountdown] = useState<CountdownParts>(() => computeCountdown(sample.startIsoUtc));

  const isOpened = reducedMotion || Boolean(openedSampleIds[sample.sampleId]);

  useEffect(() => {
    setCountdown(computeCountdown(sample.startIsoUtc));
    const timer = window.setInterval(() => {
      setCountdown(computeCountdown(sample.startIsoUtc));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sample.startIsoUtc]);

  // Reset simulated RSVP cleanly when switching to a different event sample
  useEffect(() => {
    setRsvpChoice(null);
    setRsvpGuests(2);
    setShareFeedback(null);
    setCalendarFeedback(null);
  }, [sample.sampleId]);

  // Track section visibility once
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          trackCinematicEvent('live_demo_viewed', {
            dedupeKey: 'screen04_live_demo_viewed',
            category: sample.eventCategoryKey,
            locale,
            attribution,
          });
        }
      },
      { threshold: 0.18 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [sample.eventCategoryKey, locale, attribution]);

  const handleOpenInvitation = (skip = false) => {
    if (isOpened) return;
    trackCinematicEvent('sample_invitation_opened', {
      category: sample.eventCategoryKey,
      templateId: sample.templateId,
      locale,
      attribution,
    });
    if (skip || reducedMotion) {
      setOpenedSampleIds((prev) => ({ ...prev, [sample.sampleId]: true }));
      return;
    }
    cinematicAudio.playCue('door-open');
    setDoorsAnimating(true);
    window.setTimeout(() => {
      setOpenedSampleIds((prev) => ({ ...prev, [sample.sampleId]: true }));
      setDoorsAnimating(false);
    }, 1200);
  };

  const handleSelectTab = (tab: DemoSectionTab) => {
    if (!isOpened) {
      setOpenedSampleIds((prev) => ({ ...prev, [sample.sampleId]: true }));
    }
    setActiveTab(tab);
    trackCinematicEvent('demo_section_viewed', {
      category: sample.eventCategoryKey,
      stage: tab,
      locale,
      attribution,
    });
  };

  const handleLocaleSwitch = (nextLoc: CinematicLocale) => {
    onChangeLocale(nextLoc);
    trackCinematicEvent('demo_language_changed', {
      category: sample.eventCategoryKey,
      locale: nextLoc,
      attribution,
    });
  };

  const handleDemoRsvp = (choice: 'accept' | 'decline') => {
    setRsvpChoice(choice);
    trackCinematicEvent('demo_rsvp_interaction', {
      category: sample.eventCategoryKey,
      stage: choice,
      locale,
      attribution,
    });
  };

  const handlePreviewShare = () => {
    setShareFeedback(`Sample link preview: starvnt.com/i/${sample.sampleShareSlug} (Sign up free to publish your real link)`);
    window.setTimeout(() => setShareFeedback(null), 5000);
  };

  const handlePreviewCalendar = () => {
    setCalendarFeedback(`Calendar preview ready for ${sample.eventDateDisplay[locale]} (${sample.timezone})`);
    window.setTimeout(() => setCalendarFeedback(null), 5000);
  };

  const renderInvitationExperience = (isModal = false) => (
    <div
      className={`relative overflow-hidden flex flex-col ${
        isModal
          ? 'w-full max-w-md mx-auto rounded-3xl border-2 border-[#C6A64F]/60 min-h-[600px] max-h-[84vh]'
          : 'w-full rounded-[1.75rem] border border-[#C6A64F]/45 min-h-[560px]'
      }`}
      style={{
        backgroundColor: sample.palette.bg,
        color: sample.palette.ink,
      }}
    >
      {/* Top Sample Banner + Functional Language Switcher inside Invitation */}
      <div
        className="flex items-center justify-between gap-2 px-4 py-2.5 border-b text-[10px]"
        style={{
          backgroundColor: 'rgba(5, 5, 7, 0.58)',
          borderColor: sample.palette.border,
        }}
      >
        <span className="font-semibold tracking-[0.14em] text-[#E7CA85] truncate">
          {sample.demoModeLabel}
        </span>

        <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Sample invitation language">
          {(
            [
              { id: 'en', label: 'EN' },
              { id: 'bn', label: 'বাংলা' },
              { id: 'hi', label: 'हिन्दी' },
            ] as const
          ).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => handleLocaleSwitch(lang.id)}
              className={`min-h-[26px] px-2 rounded text-[11px] font-semibold transition cursor-pointer ${
                locale === lang.id
                  ? 'bg-[#E7CA85] text-[#050507]'
                  : 'text-[#DED4C4] hover:text-white'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ornamental Palace Doors Opening Overlay (Before Opening) */}
      {!isOpened ? (
        <div className="relative flex-1 flex flex-col items-center justify-center p-6 text-center overflow-hidden min-h-[490px]">
          {/* Left Ornamental Palace Door */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1/2 border-r transition-transform duration-1000 ease-in-out"
            style={{
              background: `linear-gradient(135deg, ${sample.palette.surface} 0%, ${sample.palette.bg} 100%)`,
              borderColor: sample.palette.accent,
              transform: doorsAnimating ? 'translateX(-100%) rotateY(-38deg)' : 'translateX(0)',
            }}
          >
            <AlpanaCornerSvg className="w-16 h-16 m-3 text-[#E7CA85]/70" />
          </div>

          {/* Right Ornamental Palace Door */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 right-0 w-1/2 border-l transition-transform duration-1000 ease-in-out"
            style={{
              background: `linear-gradient(225deg, ${sample.palette.surface} 0%, ${sample.palette.bg} 100%)`,
              borderColor: sample.palette.accent,
              transform: doorsAnimating ? 'translateX(100%) rotateY(38deg)' : 'translateX(0)',
            }}
          >
            <AlpanaCornerSvg className="w-16 h-16 m-3 ml-auto -scale-x-100 text-[#E7CA85]/70" />
          </div>

          {/* Warm Golden Light Behind Doors */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 transition-opacity duration-700"
            style={{
              opacity: doorsAnimating ? 0.9 : 0.28,
              background:
                'radial-gradient(circle at 50% 45%, rgba(231, 202, 133, 0.52) 0%, rgba(198, 166, 79, 0.1) 52%, transparent 75%)',
            }}
          />

          {/* Central Golden Wax Seal & Welcome Cover */}
          <div className={`relative z-10 flex flex-col items-center transition-opacity duration-500 ${doorsAnimating ? 'opacity-0' : 'opacity-100'}`}>
            <div
              className="flex h-20 w-20 items-center justify-center rounded-full border-2 shadow-[0_0_40px_rgba(231,202,133,0.4)]"
              style={{
                borderColor: sample.palette.accentSoft,
                background: 'radial-gradient(circle at 35% 30%, #f5df9c, #b68a2f 70%, #735112 100%)',
                color: '#2B0712',
              }}
            >
              <span className="font-display text-xl font-bold tracking-wider">{sample.initials}</span>
            </div>

            <p className="mt-5 text-xs font-semibold tracking-[0.22em]" style={{ color: sample.palette.accentSoft }}>
              {sample.coverKicker[locale]}
            </p>
            <h4 className="mt-1.5 font-display text-3xl font-semibold text-[#FAF6EE]">
              {sample.coverTitle[locale]}
            </h4>
            <p className="mt-2 font-display text-2xl font-semibold" style={{ color: sample.palette.accentSoft }}>
              {sample.hostNames[locale]}
            </p>
            <p className="mt-1 text-xs" style={{ color: sample.palette.muted }}>
              {sample.eventDateDisplay[locale]} · {sample.timezone}
            </p>

            <div className="mt-7 flex flex-col items-center gap-2.5 w-full max-w-[240px]">
              <button
                type="button"
                onClick={() => handleOpenInvitation(false)}
                className="sv-gold-button w-full min-h-[46px] px-5 py-2.5 rounded-xl font-bold text-xs tracking-[0.12em] cursor-pointer"
              >
                OPEN INVITATION
              </button>
              <button
                type="button"
                onClick={() => handleOpenInvitation(true)}
                className="min-h-[36px] text-xs font-medium underline underline-offset-4 opacity-85 hover:opacity-100 cursor-pointer"
                style={{ color: sample.palette.accentSoft }}
              >
                Skip to Details
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Opened Interactive Invitation Content */
        <div className="flex-1 flex flex-col justify-between overflow-y-auto">
          <div className="p-5 sm:p-6 space-y-5">
            {sample.isFallbackSample && (
              <div className="rounded-lg border border-[#E7CA85]/35 bg-[#050507]/50 px-3 py-2 text-[11px] text-[#E7CA85]">
                Showing closest curated sample layout for this celebration category. All layouts are fully customizable once you sign up free.
              </div>
            )}

            {/* TAB 1: HOME */}
            {activeTab === 'home' && (
              <div className="text-center space-y-4">
                <div className="flex items-center justify-center gap-2 text-[11px] font-semibold tracking-[0.2em]" style={{ color: sample.palette.accentSoft }}>
                  <span>{sample.coverKicker[locale]}</span>
                </div>

                <div>
                  <h4 className="font-display text-4xl font-semibold leading-tight text-[#FAF6EE]">
                    {sample.hostNames[locale]}
                  </h4>
                  <p className="mt-1.5 text-sm font-medium" style={{ color: sample.palette.accentSoft }}>
                    {sample.eventDateDisplay[locale]}
                  </p>
                  <p className="text-[11px] mt-0.5" style={{ color: sample.palette.muted }}>
                    Timezone: {sample.timezone} · {sample.venueCity}
                  </p>
                </div>

                <p className="text-xs sm:text-sm leading-relaxed max-w-sm mx-auto" style={{ color: sample.palette.muted }}>
                  {sample.welcomeMessage[locale]}
                </p>

                {/* Live Derived Event Countdown */}
                <div
                  className="rounded-2xl border p-3.5"
                  style={{
                    backgroundColor: 'rgba(5, 5, 7, 0.35)',
                    borderColor: sample.palette.border,
                  }}
                >
                  {countdown.completed ? (
                    <div className="text-xs font-semibold text-[#E7CA85]">
                      Celebration completed — thank you for sharing our memories.
                    </div>
                  ) : (
                    <>
                      <div className="text-[10px] font-semibold tracking-[0.18em] mb-2" style={{ color: sample.palette.accentSoft }}>
                        COUNTDOWN TO THE CELEBRATION
                      </div>
                      <div className="grid grid-cols-4 gap-2 font-mono-tabular">
                        {[
                          { v: countdown.days, l: 'Days' },
                          { v: countdown.hours, l: 'Hrs' },
                          { v: countdown.minutes, l: 'Min' },
                          { v: countdown.seconds, l: 'Sec' },
                        ].map((u) => (
                          <div key={u.l} className="rounded-lg bg-[#050507]/55 py-2">
                            <div className="text-lg font-bold text-[#FAF6EE]">{String(u.v).padStart(2, '0')}</div>
                            <div className="text-[10px] text-[#CFC5B5]">{u.l}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>

                {/* Story Card */}
                <div
                  className="rounded-2xl border p-4 text-left"
                  style={{
                    backgroundColor: 'rgba(5, 5, 7, 0.3)',
                    borderColor: sample.palette.border,
                  }}
                >
                  <div className="text-[10px] font-semibold tracking-[0.18em]" style={{ color: sample.palette.accentSoft }}>
                    OUR STORY
                  </div>
                  <div className="font-display text-xl font-semibold text-[#FAF6EE] mt-0.5">
                    {sample.storyTitle[locale]}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: sample.palette.muted }}>
                    {sample.storyBody[locale]}
                  </p>
                </div>

                {/* Quick Action Bar: Calendar & Share Preview */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handlePreviewCalendar}
                    className="min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/10 transition"
                    style={{ borderColor: sample.palette.border, color: sample.palette.accentSoft }}
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Save Date</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePreviewShare}
                    className="min-h-[40px] rounded-xl border px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-white/10 transition"
                    style={{ borderColor: sample.palette.border, color: sample.palette.accentSoft }}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share Preview</span>
                  </button>
                </div>

                {(calendarFeedback || shareFeedback) && (
                  <div className="rounded-lg bg-[#050507]/70 border border-[#E7CA85]/40 px-3 py-2 text-[11px] text-[#E7CA85] text-left">
                    {calendarFeedback || shareFeedback}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: EVENTS SCHEDULE */}
            {activeTab === 'events' && (
              <div className="space-y-3.5">
                <div>
                  <div className="text-[10px] font-semibold tracking-[0.18em]" style={{ color: sample.palette.accentSoft }}>
                    CELEBRATION ITINERARY
                  </div>
                  <h4 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                    Event Schedule
                  </h4>
                </div>
                {sample.schedule.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border p-3.5 space-y-1.5"
                    style={{
                      backgroundColor: 'rgba(5, 5, 7, 0.36)',
                      borderColor: sample.palette.border,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular" style={{ color: sample.palette.accentSoft }}>
                      <span>{ev.dateLabel}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {ev.timeLabel}
                      </span>
                    </div>
                    <div className="font-display text-xl font-semibold text-[#FAF6EE]">
                      {ev.title[locale]}
                    </div>
                    <p className="text-xs" style={{ color: sample.palette.muted }}>
                      {ev.subtitle[locale]}
                    </p>
                    <div className="pt-1 text-[11px] flex flex-wrap items-center justify-between gap-2 text-[#D5C9B6]">
                      <span>Venue: {ev.venue}</span>
                      <span>Attire: {ev.dressCode[locale]}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* TAB 3: PHOTO GALLERY */}
            {activeTab === 'gallery' && (
              <div className="space-y-3.5">
                <div>
                  <div className="text-[10px] font-semibold tracking-[0.18em]" style={{ color: sample.palette.accentSoft }}>
                    CURATED MOMENTS
                  </div>
                  <h4 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                    Photo Gallery
                  </h4>
                </div>
                <div className="space-y-3">
                  {sample.gallery.map((photo) => (
                    <figure
                      key={photo.id}
                      className="overflow-hidden rounded-xl border bg-[#050507]/50"
                      style={{ borderColor: sample.palette.border }}
                    >
                      <img
                        src={photo.imageUrl}
                        alt={photo.caption[locale]}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[16/10] object-cover"
                      />
                      <figcaption className="px-3.5 py-2 text-xs text-[#E4D8C5]">
                        {photo.caption[locale]}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: SAFE SIMULATED DEMO RSVP */}
            {activeTab === 'rsvp' && (
              <div className="space-y-4">
                <div>
                  <div className="text-[10px] font-semibold tracking-[0.18em]" style={{ color: sample.palette.accentSoft }}>
                    SIMULATED GUEST RSVP
                  </div>
                  <h4 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                    Will You Join Us?
                  </h4>
                  <p className="mt-1 text-xs" style={{ color: sample.palette.muted }}>
                    Try how guests respond on your live STARVNT invitation. No real data is sent in this public sample.
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold tracking-[0.12em] mb-2" style={{ color: sample.palette.accentSoft }}>
                    NUMBER OF GUESTS
                  </label>
                  <div className="grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setRsvpGuests(num)}
                        className={`min-h-[40px] rounded-lg border text-sm font-mono-tabular font-semibold transition cursor-pointer ${
                          rsvpGuests === num
                            ? 'bg-[#E7CA85] text-[#050507] border-[#E7CA85]'
                            : 'bg-[#050507]/45 text-[#FAF6EE] border-[#E7CA85]/30 hover:border-[#E7CA85]'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleDemoRsvp('accept')}
                    className={`min-h-[46px] rounded-xl px-4 py-2.5 text-xs font-bold tracking-[0.08em] transition cursor-pointer ${
                      rsvpChoice === 'accept'
                        ? 'bg-[#E7CA85] text-[#050507]'
                        : 'bg-[#C6A64F] text-[#050507] hover:bg-[#E7CA85]'
                    }`}
                  >
                    JOYFULLY ACCEPT ({rsvpGuests} {rsvpGuests === 1 ? 'Guest' : 'Guests'})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDemoRsvp('decline')}
                    className={`min-h-[46px] rounded-xl border px-4 py-2.5 text-xs font-semibold tracking-[0.08em] transition cursor-pointer ${
                      rsvpChoice === 'decline'
                        ? 'bg-white/15 border-[#E7CA85] text-white'
                        : 'bg-[#050507]/45 border-[#E7CA85]/40 text-[#FAF6EE] hover:border-[#E7CA85]'
                    }`}
                  >
                    REGRETFULLY DECLINE
                  </button>
                </div>

                {rsvpChoice && (
                  <div
                    role="status"
                    className="rounded-xl border border-[#E7CA85]/50 bg-[#050507]/75 p-4 text-left space-y-1.5"
                  >
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#E7CA85]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        {rsvpChoice === 'accept'
                          ? `Preview selected: Joyfully Accept (${rsvpGuests} ${rsvpGuests === 1 ? 'guest' : 'guests'})`
                          : 'Preview selected: Regretfully Decline'}
                      </span>
                    </div>
                    <p className="text-xs text-[#E4DCCE]">
                      This is a sample response. No RSVP has been submitted.
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: VENUE & DIRECTIONS */}
            {activeTab === 'venue' && (
              <div className="space-y-4">
                <div>
                  <div className="text-[10px] font-semibold tracking-[0.18em]" style={{ color: sample.palette.accentSoft }}>
                    VENUE &amp; DIRECTIONS
                  </div>
                  <h4 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                    {sample.venueName}
                  </h4>
                </div>
                <div
                  className="rounded-xl border p-4 space-y-2.5"
                  style={{
                    backgroundColor: 'rgba(5, 5, 7, 0.36)',
                    borderColor: sample.palette.border,
                  }}
                >
                  <p className="text-xs leading-relaxed text-[#E4D8C5]">{sample.venueAddress}</p>
                  <p className="text-[11px] text-[#C8B9A3]">
                    Event Date: {sample.eventDateDisplay[locale]} ({sample.timezone})
                  </p>
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(sample.mapQuery)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#E7CA85] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#F3DC98] transition"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Open Sample Area in Maps</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Interactive Guest Navigation Bar */}
          <nav
            aria-label="Interactive sample invitation navigation"
            className="grid grid-cols-5 border-t px-1.5 py-2"
            style={{
              backgroundColor: 'rgba(5, 5, 7, 0.72)',
              borderColor: sample.palette.border,
            }}
          >
            {(
              [
                { id: 'home', label: 'Home', Icon: Home },
                { id: 'events', label: 'Events', Icon: Calendar },
                { id: 'gallery', label: 'Gallery', Icon: ImageIcon },
                { id: 'rsvp', label: 'RSVP', Icon: Heart },
                { id: 'venue', label: 'Venue', Icon: MapPin },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-lg text-[10px] font-semibold transition cursor-pointer ${
                    active ? 'text-[#E7CA85] bg-white/10' : 'text-[#C5BBA8] hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
    </div>
  );

  return (
    <section
      id="screen-04-live-demo"
      ref={sectionRef}
      aria-label="Screen 04 — The Live Invitation Experience"
      className="relative overflow-hidden border-t border-[#C6A64F]/20 bg-[#050507] text-[#FAF6EE] py-20 sm:py-28 px-4 sm:px-6 lg:px-10"
    >
      {/* Warm Radial Spotlight Behind Smartphone */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[640px] w-[640px] rounded-full opacity-30 blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(201, 162, 75, 0.34) 0%, rgba(78, 17, 34, 0.22) 48%, transparent 74%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-7xl">
        {/* Top Header + Event-Specific Sample Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#E7CA85]">
              <Sparkles className="w-3.5 h-3.5 text-[#C6A64F]" aria-hidden="true" />
              <span>THE LIVE INVITATION EXPERIENCE</span>
            </div>
            <h2 className="mt-3 font-display text-4xl sm:text-6xl font-semibold leading-[1.02] text-[#FAF6EE] [text-wrap:balance]">
              Don&apos;t Just See It.{' '}
              <span className="block sv-gold-foil">Experience It.</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#CEC6B8] max-w-xl">
              Open the doors, switch languages, browse the schedule, and try a safe sample RSVP—exactly how your guests will experience your invitation.
            </p>
          </div>

          {/* Switch Between Curated Event Demonstrations */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#C6A64F]/25 bg-[#0A0A10] p-1.5 self-start lg:self-end">
            {DEMO_CATEGORIES.map((dc) => {
              const active = sample.eventCategoryKey === dc.key;
              return (
                <button
                  key={dc.key}
                  type="button"
                  onClick={() => onSelectCategory(dc.key)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#C6A64F] text-[#050507]'
                      : 'text-[#CFC7B9] hover:text-[#FAF6EE] hover:bg-[#171722]'
                  }`}
                >
                  {dc.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main 3-Zone Composition: Left Emotional Copy & Conversion | Center Interactive Smartphone | Right Feature Spotlights */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Imagine This, But Yours + Conversion CTAs */}
          <div className="lg:col-span-4 space-y-6 order-2 lg:order-1">
            <div className="rounded-2xl border border-[#C6A64F]/30 bg-[#0B0B12] p-6 space-y-4">
              <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85]">
                IMAGINE THIS. BUT YOURS.
              </div>
              <div className="font-display text-5xl sm:text-6xl font-semibold sv-gold-foil leading-none">
                100% FREE
              </div>
              <p className="text-sm text-[#D7CFC2] leading-relaxed">
                Your photos. Your names. Your language. Your celebration. Publish a living invitation in minutes with zero coding and zero design skills.
              </p>

              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    trackCinematicEvent('create_your_own_clicked', {
                      category: sample.eventCategoryKey,
                      templateId: sample.templateId,
                      locale,
                      attribution,
                    });
                    onPrimaryCreate({
                      categoryKey: sample.eventCategoryKey,
                      themeKey: sample.templateId,
                    });
                  }}
                  className="sv-gold-button w-full min-h-[52px] px-6 py-3.5 rounded-xl font-bold text-xs sm:text-sm tracking-[0.06em] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>CREATE YOUR OWN INVITATION — FREE</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={() => setFullModalOpen(true)}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl border border-[#C6A64F]/40 bg-[#12121D] text-xs font-semibold tracking-[0.08em] text-[#E7CA85] hover:border-[#E7CA85] hover:text-[#FAF6EE] transition inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>EXPLORE THE LIVE DEMO FULLSCREEN</span>
                </button>
              </div>

              <p className="text-[11px] text-[#9E9588]">
                Free account required to create invitations. Fictional names and dates are shown for demonstration only and are never copied into your invitation.
              </p>
            </div>

            {/* Multilingual Highlight Note */}
            <div className="rounded-2xl border border-[#C6A64F]/20 bg-[#0A0A10] p-5 flex items-start gap-3">
              <Globe2 className="w-5 h-5 text-[#E7CA85] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#FAF6EE]">
                  Switch Languages Live Inside the Phone
                </div>
                <p className="mt-1 text-xs text-[#B5AC9D] leading-relaxed">
                  Tap <strong className="text-[#E7CA85]">EN</strong>, <strong className="text-[#E7CA85]">বাংলা</strong>, or <strong className="text-[#E7CA85]">हिन्दी</strong> in the invitation header to watch copy translate cleanly while dates, times, and venues stay identical.
                </p>
              </div>
            </div>
          </div>

          {/* Center Column: Large Accessible Interactive Smartphone Preview (Full Width on Mobile) */}
          <div className="lg:col-span-4 order-1 lg:order-2 flex flex-col items-center">
            <div className="w-full max-w-[390px] sm:rounded-[2.4rem] sm:border-[3px] sm:border-[#C6A64F]/65 sm:bg-[#09090F] sm:p-3 shadow-[0_36px_90px_-24px_rgba(0,0,0,0.92)]">
              <div className="hidden sm:block mx-auto mb-2.5 h-1.5 w-20 rounded-full bg-[#242433]" aria-hidden="true" />
              {renderInvitationExperience(false)}
            </div>
          </div>

          {/* Right Column: Interactive Feature Spotlights Connected to Smartphone Tabs */}
          <div className="lg:col-span-4 order-3 space-y-3">
            <div className="text-[11px] font-semibold tracking-[0.2em] text-[#E7CA85] px-1">
              TAP ANY FEATURE TO INSPECT LIVE
            </div>
            {FEATURE_SPOTLIGHTS.map((spot) => {
              const active = isOpened && activeTab === spot.targetTab;
              return (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => handleSelectTab(spot.targetTab)}
                  className={`w-full text-left rounded-xl border p-4 transition-all duration-200 cursor-pointer ${
                    active
                      ? 'border-[#E7CA85] bg-[#14141F]'
                      : 'border-[#C6A64F]/20 bg-[#0A0A10] hover:border-[#C6A64F]/55'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold tracking-[0.18em] text-[#E7CA85]">
                      {spot.label}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#C6A64F]" />
                  </div>
                  <div className="font-display text-xl font-semibold text-[#FAF6EE] mt-0.5">
                    {spot.title}
                  </div>
                  <p className="mt-1 text-xs text-[#BDB5AA] leading-relaxed">{spot.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Screen 04 -> Screen 05 Visual Continuity Bridge */}
        <div className="mt-16 pt-10 border-t border-[#C6A64F]/20 text-center">
          <div className="inline-flex items-center gap-3 text-[11px] font-semibold tracking-[0.24em] text-[#E7CA85]">
            <span className="h-px w-10 bg-[#C6A64F]/50" aria-hidden="true" />
            <span>BEAUTIFUL INVITATIONS. THREE SIMPLE STAGES.</span>
            <span className="h-px w-10 bg-[#C6A64F]/50" aria-hidden="true" />
          </div>
          <div className="mt-4 flex items-center justify-center gap-3 sm:gap-6 text-xs text-[#B8B0A3]">
            <span>01 · Free Account</span>
            <span className="text-[#C6A64F]" aria-hidden="true">—</span>
            <span>02 · Personalization</span>
            <span className="text-[#C6A64F]" aria-hidden="true">—</span>
            <span>03 · Publish &amp; Share</span>
          </div>
        </div>
      </div>

      {/* Fullscreen Accessible Live Demo Modal */}
      {fullModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Full Interactive Sample Invitation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <div className="relative w-full max-w-md">
            <button
              type="button"
              onClick={() => setFullModalOpen(false)}
              aria-label="Close live sample modal"
              className="absolute -top-12 right-0 min-h-[40px] px-3.5 rounded-xl border border-[#C6A64F]/45 bg-[#0A0A0F] text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close Demo</span>
            </button>
            {renderInvitationExperience(true)}
          </div>
        </div>
      )}
    </section>
  );
};
