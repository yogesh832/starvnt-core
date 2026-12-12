import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { apiRequest, type AuthUser, type EventCategoryDef, type EventThemeDef } from '../lib/api';
import { deleteLocalDraft, loadActiveLocalDraft, type LocalInvitationDraft } from '../lib/localDraftStore';
import { MANDATORY_CAMPAIGN_FOOTER } from '../data/freeCampaignAssets';
import {
  type CampaignAttribution,
  type CinematicLocale,
  parseValidatedCampaignParams,
  trackCinematicEvent,
} from '../data/cinematicExperienceData';
import { cinematicAudio } from '../lib/cinematicAudio';
import { Screen01And02Stage } from './cinematic/Screen01And02Stage';
import { Screen03CelebrationUniverse } from './cinematic/Screen03CelebrationUniverse';
import { Screen04LiveInvitationDemo } from './cinematic/Screen04LiveInvitationDemo';
import { Screen05EffortlessCreation } from './cinematic/Screen05EffortlessCreation';
import { openConsentPreferencesModal } from '../analytics/consent';

export interface InviteHomeViewProps {
  user: AuthUser | null;
  onStartCreate: (opts?: {
    categoryKey?: string;
    themeKey?: string;
    preferredLanguage?: CinematicLocale;
    attribution?: CampaignAttribution;
    resumeDraft?: boolean;
  }) => void;
  onStartAuraAi: (opts?: { preferredLanguage?: CinematicLocale; attribution?: CampaignAttribution }) => void;
  onOpenTemplates: () => void;
  onOpenMyInvitations: () => void;
  onSignUpFree: (opts?: {
    categoryKey?: string;
    preferredLanguage?: CinematicLocale;
    attribution?: CampaignAttribution;
  }) => void;
  onNavigate: (path: string) => void;
}

export const InviteHomeView: React.FC<InviteHomeViewProps> = ({
  user,
  onStartCreate,
  onStartAuraAi,
  onOpenTemplates,
  onSignUpFree,
  onNavigate,
}) => {
  const [attribution] = useState<CampaignAttribution>(() => parseValidatedCampaignParams());
  const [locale, setLocale] = useState<CinematicLocale>(() => attribution.preferredLocale || 'en');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState<string>(
    () => attribution.preferredEventKey || 'wedding',
  );
  const [categories, setCategories] = useState<EventCategoryDef[]>([]);
  const [themes, setThemes] = useState<EventThemeDef[]>([]);
  const [localDraft, setLocalDraft] = useState<LocalInvitationDraft | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(false);

  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );

  // Sync media query listeners (reduced motion & responsive mobile breakpoint)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const mobileMq = window.matchMedia('(max-width: 1023px)');

    const onMotion = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    const onMobile = (e: MediaQueryListEvent) => setIsMobile(e.matches);

    motionMq.addEventListener('change', onMotion);
    mobileMq.addEventListener('change', onMobile);
    return () => {
      motionMq.removeEventListener('change', onMotion);
      mobileMq.removeEventListener('change', onMobile);
    };
  }, []);

  // Load real categories & themes from /api/v1/templates and user's local draft if authenticated
  useEffect(() => {
    let active = true;
    if (user) {
      loadActiveLocalDraft().then((d) => {
        if (active && d && (d.titleEn.trim() || d.venueName.trim() || d.step > 1)) {
          setLocalDraft(d);
        }
      });
    } else {
      setLocalDraft(null);
    }

    apiRequest<{ categories: EventCategoryDef[]; themes: EventThemeDef[] }>('/api/v1/templates').then((res) => {
      if (!active || !res.ok || !res.data) return;
      if (Array.isArray(res.data.categories)) setCategories(res.data.categories);
      if (Array.isArray(res.data.themes)) setThemes(res.data.themes);
    });

    return () => {
      active = false;
    };
  }, [user]);

  // Clean up audio engine when leaving home page
  useEffect(() => {
    return () => {
      cinematicAudio.disable();
    };
  }, []);

  const handleToggleSound = () => {
    const next = cinematicAudio.toggle();
    setSoundEnabled(next);
  };

  const handleDeleteLocalDraft = async () => {
    if (!localDraft) return;
    await deleteLocalDraft(localDraft.clientDraftId);
    setLocalDraft(null);
  };

  const handleJumpToLiveDemo = (categoryKey?: string) => {
    if (categoryKey) setSelectedCategoryKey(categoryKey);
    const el = document.getElementById('screen-04-live-demo');
    if (el) {
      el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    }
  };

  const handleCreateWithContext = (opts?: { categoryKey?: string; themeKey?: string }) => {
    onStartCreate({
      categoryKey: opts?.categoryKey || selectedCategoryKey,
      themeKey: opts?.themeKey,
      preferredLanguage: locale,
      attribution,
    });
  };

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] pb-16 lg:pb-0">
      {/* SCREENS 01 & 02 — Shared Persistent Three.js Envelope-to-Smartphone Continuity Stage */}
      <Screen01And02Stage
        user={user}
        locale={locale}
        onChangeLocale={setLocale}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        activeCategoryKey={selectedCategoryKey}
        themes={themes}
        reducedMotion={reducedMotion}
        isMobile={isMobile}
        attribution={attribution}
        localDraft={localDraft}
        onResumeDraft={() => onStartCreate({ resumeDraft: true, preferredLanguage: locale, attribution })}
        onDeleteDraft={() => void handleDeleteLocalDraft()}
        onPrimaryCreate={handleCreateWithContext}
        onExperienceLiveDemo={handleJumpToLiveDemo}
        onExploreDesigns={onOpenTemplates}
      />

      {/* SCREEN 03 — The Celebration Universe (Multilingual Event Worlds + All Real Categories) */}
      <Screen03CelebrationUniverse
        locale={locale}
        categories={categories}
        selectedCategoryKey={selectedCategoryKey}
        onSelectCategory={setSelectedCategoryKey}
        onJumpToLiveDemo={handleJumpToLiveDemo}
        onPrimaryCreate={handleCreateWithContext}
        attribution={attribution}
      />

      {/* SCREEN 04 — The Live Invitation Experience (Real Interactive Read-Only Sample Demo) */}
      <Screen04LiveInvitationDemo
        selectedCategoryKey={selectedCategoryKey}
        onSelectCategory={setSelectedCategoryKey}
        locale={locale}
        onChangeLocale={setLocale}
        reducedMotion={reducedMotion}
        attribution={attribution}
        onPrimaryCreate={handleCreateWithContext}
      />

      {/* SCREEN 05 — The Effortless Creation (3 Connected Platforms + Screen 06 Aura+ AI Handoff) */}
      <Screen05EffortlessCreation
        locale={locale}
        selectedCategoryKey={selectedCategoryKey}
        attribution={attribution}
        onStartGuidedCreate={handleCreateWithContext}
        onStartAuraAi={() => onStartAuraAi({ preferredLanguage: locale, attribution })}
        onSignUpFree={() =>
          onSignUpFree({
            categoryKey: selectedCategoryKey,
            preferredLanguage: locale,
            attribution,
          })
        }
      />

      {/* Quiet Luxury Brand Footer & Preserved STARVNT Ecosystem Navigation */}
      <footer className="border-t border-[#C6A64F]/20 bg-[#050507] text-[#CFC7B9]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div>
            <div className="font-display text-2xl font-semibold text-[#FAF6EE]">
              {MANDATORY_CAMPAIGN_FOOTER.brand} ·{' '}
              <span className="text-[#E7CA85]">{MANDATORY_CAMPAIGN_FOOTER.poweredBy}</span>
            </div>
            <p className="text-xs text-[#B5AC9D] mt-1.5">
              {MANDATORY_CAMPAIGN_FOOTER.company} · {MANDATORY_CAMPAIGN_FOOTER.authNotice}
            </p>
            <p className="text-[11px] text-[#8E867A] mt-1 max-w-xl">
              STARVNT INVITE — Don&apos;t Just Invite. Create an Experience. 100% free digital invitation creation with a free account; optional vendor bookings are billed separately.
            </p>
          </div>

          <nav aria-label="STARVNT Ecosystem" className="flex flex-wrap items-center gap-x-5 gap-y-2.5 text-xs font-medium text-[#BDB5AA]">
            <button type="button" onClick={() => onNavigate('/templates')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Invitation Designs
            </button>
            <button type="button" onClick={() => onNavigate('/campaign')} className="text-[#E7CA85] hover:text-[#FAF6EE] transition cursor-pointer">
              100% FREE Campaign Kit
            </button>
            <button type="button" onClick={() => onNavigate('/studio')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Advanced Studio
            </button>
            <button type="button" onClick={() => onNavigate('/studio/wedding')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Bengali Wedding Studio
            </button>
            <button type="button" onClick={() => onNavigate('/discover')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Discover Events
            </button>
            <button type="button" onClick={() => onNavigate('/vendors')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Verified Vendors
            </button>
            <button type="button" onClick={() => onNavigate('/guides')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              Event Guides
            </button>
            <button type="button" onClick={() => onNavigate('/about')} className="hover:text-[#FAF6EE] transition cursor-pointer">
              About STARVNT
            </button>
            <button
              type="button"
              onClick={() => openConsentPreferencesModal()}
              className="hover:text-[#E7CA85] transition cursor-pointer"
            >
              Privacy &amp; Cookies
            </button>
          </nav>
        </div>
      </footer>

      {/* Compact Sticky Mobile Conversion Bar (Respects 15% Mobile Sticky Cap) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#C6A64F]/35 bg-[#050507]/95 px-4 py-2.5">
        <button
          type="button"
          onClick={() => {
            trackCinematicEvent('create_free_invitation_clicked', {
              stage: 'mobile_sticky_cta',
              category: selectedCategoryKey,
              locale,
              attribution,
            });
            handleCreateWithContext();
          }}
          className="sv-gold-button w-full min-h-[44px] rounded-xl font-bold text-xs tracking-[0.08em] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{user ? 'CREATE FREE INVITATION' : 'CREATE FREE INVITATION · SIGN UP FREE'}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
