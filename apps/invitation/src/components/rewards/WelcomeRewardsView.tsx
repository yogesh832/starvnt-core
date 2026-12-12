import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Bot,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Flower2,
  Gift,
  Headphones,
  Heart,
  Lock,
  MapPin,
  Percent,
  Phone,
  Plane,
  Send,
  ShieldCheck,
  Sparkles,
  Ticket,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, type AuthUser } from '../../lib/api';
import {
  AURA_CONCIERGE_QUICK_ACTIONS,
  OFFICIAL_STARVNT_OFFICE,
  OFFICE_JOURNEY_STEPS,
  REWARDS_COPY,
  STARVNT_SERVICE_UNIVERSE,
  THREE_STAGE_MARBLE_JOURNEY,
  TRUST_PILLARS,
  getPersonalizationForCategory,
  playSubtleRewardChime,
  sortOffersByPersonalization,
  type CouponClaimDto,
  type OfficeVisitDto,
  type RewardCampaignDto,
  type RewardOfferDto,
  type RewardsLocale,
} from '../../data/welcomeRewardsData';
import {
  getStoredAttribution,
  trackCallButtonClicked,
  trackContinueToFreeInvitation,
  trackCouponClaimCompleted,
  trackCouponClaimStarted,
  trackLuckyCouponSelected,
  trackOfferCategoryInquirySubmitted,
  trackOfferDetailsOpened,
  trackOfferDetailsViewed,
  trackOfficeDirectionsClick,
  trackOfficeVisitRegistered,
  trackRewardsInquirySubmitted,
  trackSignatureOfferViewed,
  trackWelcomeGiftRevealed,
  trackWelcomeRewardsSkipped,
  trackWelcomeRewardsView,
} from '../../analytics/analytics';

const WelcomeGiftBox3D = lazy(() =>
  import('./WelcomeGiftBox3D').then((m) => ({ default: m.WelcomeGiftBox3D })),
);
import { ApplyCouponSection } from './ApplyCouponSection';
import { RegistrationSuccessReveal } from './RegistrationSuccessReveal';
import { HoneymoonDestinationShowcase } from './HoneymoonDestinationShowcase';

interface WelcomeRewardsViewProps {
  user: AuthUser;
  token: string | null;
  justRegistered?: boolean;
  onRegistrationRevealDone?: () => void;
  preferredCategory?: string | null;
  preferredLanguage?: RewardsLocale | null;
  initialSection?: 'top' | 'office-visit' | 'apply-coupon';
  onContinueToFreeInvitation: () => void;
  onOpenWallet: () => void;
  onOpenTerms: () => void;
  onNavigatePath: (path: string) => void;
}

function extractSafeFirstName(name?: string | null): string | null {
  const cleaned = (name || '').trim().split(/\s+/)[0] || '';
  if (!cleaned || cleaned.toLowerCase() === 'guest' || cleaned.length > 40) return null;
  return cleaned;
}

function renderOfferIcon(iconKey: string) {
  if (iconKey === 'camera') return <Camera className="h-5 w-5" />;
  if (iconKey === 'percent') return <Percent className="h-5 w-5" />;
  if (iconKey === 'flower') return <Flower2 className="h-5 w-5" />;
  if (iconKey === 'plane') return <Plane className="h-5 w-5" />;
  return <Gift className="h-5 w-5" />;
}

function renderTrustIcon(icon: string) {
  if (icon === 'users') return <Users className="h-5 w-5 text-[#E7CA85]" />;
  if (icon === 'shield') return <ShieldCheck className="h-5 w-5 text-[#E7CA85]" />;
  if (icon === 'heart') return <Heart className="h-5 w-5 text-[#E7CA85]" />;
  return <Headphones className="h-5 w-5 text-[#E7CA85]" />;
}

export function WelcomeRewardsView({
  user,
  token,
  justRegistered = false,
  onRegistrationRevealDone,
  preferredCategory = null,
  preferredLanguage = null,
  initialSection = 'top',
  onContinueToFreeInvitation,
  onOpenWallet,
  onOpenTerms,
  onNavigatePath,
}: WelcomeRewardsViewProps) {
  const [locale, setLocale] = useState<RewardsLocale>(preferredLanguage || 'en');
  const [soundEnabled, setSoundEnabled] = useState(false); // Disabled by default per spec
  const [showSuccessReveal, setShowSuccessReveal] = useState(Boolean(justRegistered));
  const [loading, setLoading] = useState(true);
  const [campaign, setCampaign] = useState<RewardCampaignDto | null>(null);
  const [myClaim, setMyClaim] = useState<CouponClaimDto | null>(null);
  const [myVisits, setMyVisits] = useState<OfficeVisitDto[]>([]);
  const [firstName, setFirstName] = useState<string | null>(() => extractSafeFirstName(user.name));
  const [selectedDestinationNote, setSelectedDestinationNote] = useState<string | null>(null);

  const [giftRevealed, setGiftRevealed] = useState(false);
  const [selectedOfferKey, setSelectedOfferKey] = useState<string>('free-pre-post-wedding-shoot');
  const [detailOffer, setDetailOffer] = useState<RewardOfferDto | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimMessage, setClaimMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  // Accessible digital scratch state (only active if admin enables digitalScratchAuthorized AND assigns reward)
  const scratchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [scratchRevealing, setScratchRevealing] = useState(false);
  const [digitalRevealResult, setDigitalRevealResult] = useState<{ title: string; notes: string } | null>(null);

  // Office Visit Appointment form
  const [visitName, setVisitName] = useState(user.name || '');
  const [visitPhone, setVisitPhone] = useState(user.phoneE164 || '');
  const [visitEventCategory, setVisitEventCategory] = useState('Wedding');
  const [visitDate, setVisitDate] = useState('');
  const [visitTimeSlot, setVisitTimeSlot] = useState('11:00 AM – 01:00 PM');
  const [visitEventDate, setVisitEventDate] = useState('');
  const [visitNotes, setVisitNotes] = useState('');
  const [visitBusy, setVisitBusy] = useState(false);
  const [visitFeedback, setVisitFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Offer / EMI Inquiry state
  const [inquiryPhone, setInquiryPhone] = useState(user.phoneE164 || '');
  const [inquiryEventDate, setInquiryEventDate] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryMarketingConsent, setInquiryMarketingConsent] = useState(false);
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const [emiPhone, setEmiPhone] = useState(user.phoneE164 || '');
  const [emiCategory, setEmiCategory] = useState('Wedding Package');
  const [emiMessage, setEmiMessage] = useState('');
  const [emiBusy, setEmiBusy] = useState(false);
  const [emiFeedback, setEmiFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // Aura+ AI Rewards Concierge
  const [auraOpen, setAuraOpen] = useState(false);
  const [auraInput, setAuraInput] = useState('');
  const [auraBusy, setAuraBusy] = useState(false);
  const [auraMessages, setAuraMessages] = useState<Array<{ role: 'assistant' | 'user'; text: string }>>([]);

  const copy = REWARDS_COPY[locale];

  const loadCampaign = useCallback(async () => {
    setLoading(true);
    const res = await apiRequest<{
      campaign: RewardCampaignDto | null;
      customerFirstName: string;
      customerPhone: string;
      myClaim: CouponClaimDto | null;
      myVisits: OfficeVisitDto[];
    }>('/api/rewards/campaigns/active', { token });

    if (res.ok && res.data) {
      setCampaign(res.data.campaign);
      setMyClaim(res.data.myClaim);
      setMyVisits(res.data.myVisits || []);
      const safeName = extractSafeFirstName(res.data.customerFirstName);
      if (safeName) setFirstName(safeName);
      if (res.data.customerPhone) {
        setVisitPhone((prev) => prev || res.data!.customerPhone);
        setInquiryPhone((prev) => prev || res.data!.customerPhone);
        setEmiPhone((prev) => prev || res.data!.customerPhone);
      }
      if (res.data.myClaim?.offer?.offerKey) {
        setSelectedOfferKey(res.data.myClaim.offer.offerKey);
      } else if (res.data.campaign?.offers.length) {
        const prioritized = sortOffersByPersonalization(res.data.campaign.offers, preferredCategory);
        if (prioritized[0]?.offerKey) {
          setSelectedOfferKey(prioritized[0].offerKey);
        }
      }
      if (res.data.myClaim?.digitalScratchRevealedAt && res.data.myClaim.assignedRewardTitle) {
        setDigitalRevealResult({
          title: res.data.myClaim.assignedRewardTitle,
          notes: res.data.myClaim.assignedRewardNotes,
        });
      }
      trackWelcomeRewardsView({
        locale,
        campaign_status: res.data.campaign?.campaignStatus || 'unconfigured',
      });
    }
    setLoading(false);
  }, [token, locale, preferredCategory]);

  useEffect(() => {
    void loadCampaign();
    // Mark welcome rewards seen on server so returning logins never replay automatically
    void apiRequest('/api/rewards/seen', { method: 'POST', token });
  }, [loadCampaign, token]);

  useEffect(() => {
    if (initialSection === 'office-visit') {
      const t = window.setTimeout(() => {
        document.getElementById('section-office-location')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
      return () => window.clearTimeout(t);
    }
    if (initialSection === 'apply-coupon') {
      const t = window.setTimeout(() => {
        document.getElementById('section-apply-coupon')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 150);
      return () => window.clearTimeout(t);
    }
  }, [initialSection]);

  useEffect(() => {
    setAuraMessages([
      {
        role: 'assistant',
        text: firstName
          ? `Hello, ${firstName}. Welcome to STARVNT! I can walk you through our Madhyamgram office Lucky Coupon offers, Easy EMI plans, or help you jump straight into your 100% free digital invitation.`
          : 'Welcome to STARVNT! I can walk you through our Madhyamgram office Lucky Coupon offers, Easy EMI plans, or help you jump straight into your 100% free digital invitation.',
      },
    ]);
  }, [firstName]);

  const office = campaign?.office ?? {
    name: OFFICIAL_STARVNT_OFFICE.brandName,
    address: OFFICIAL_STARVNT_OFFICE.address,
    landmark: OFFICIAL_STARVNT_OFFICE.landmark,
    mapsUrl: OFFICIAL_STARVNT_OFFICE.mapsUrl,
    contactPhone: OFFICIAL_STARVNT_OFFICE.phoneDisplay,
    contactLabel: OFFICIAL_STARVNT_OFFICE.phoneLabel,
    websiteUrl: OFFICIAL_STARVNT_OFFICE.websiteHref,
  };

  const personalization = getPersonalizationForCategory(preferredCategory);
  const orderedOffers = sortOffersByPersonalization(campaign?.offers || [], preferredCategory);

  const selectedOffer =
    orderedOffers.find((o) => o.offerKey === selectedOfferKey) || orderedOffers[0] || null;

  function scrollToSection(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handleGiftReveal(renderer: '3d' | '2d') {
    if (!giftRevealed) {
      setGiftRevealed(true);
      playSubtleRewardChime(soundEnabled);
      trackWelcomeGiftRevealed({ renderer, locale });
    }
  }

  function handleSelectCoupon(offer: RewardOfferDto) {
    if (myClaim) return;
    setSelectedOfferKey(offer.offerKey);
    setClaimMessage(null);
    trackLuckyCouponSelected({ offer_key: offer.offerKey, category: offer.category });
  }

  async function handleClaimLuckyCoupon() {
    if (!selectedOffer || claiming) return;
    setClaiming(true);
    setClaimMessage(null);
    trackCouponClaimStarted({ offer_key: selectedOffer.offerKey });

    const res = await apiRequest<{ alreadyClaimed: boolean; claim: CouponClaimDto }>(
      '/api/rewards/coupons/claim',
      {
        method: 'POST',
        token,
        body: {
          offerKey: selectedOffer.offerKey,
          campaignKey: campaign?.campaignKey,
        },
      },
    );
    setClaiming(false);

    if (!res.ok || !res.data) {
      setClaimMessage({
        text: res.error?.message || 'Unable to claim Lucky Coupon right now.',
        isError: true,
      });
      return;
    }

    setMyClaim(res.data.claim);
    playSubtleRewardChime(soundEnabled);
    if (!res.data.alreadyClaimed) {
      trackCouponClaimCompleted({
        offer_key: selectedOffer.offerKey,
        campaign_key: campaign?.campaignKey,
      });
    }
    setClaimMessage({
      text: res.data.alreadyClaimed
        ? `Your Lucky Coupon reference (${res.data.claim.claimReference}) is already active in your wallet.`
        : `Lucky Coupon reserved (${res.data.claim.claimReference})! Visit our Madhyamgram office for staff verification and scratch-card reward activation.`,
    });
    await loadCampaign();
  }

  async function handleCopyReference(refCode: string) {
    try {
      await navigator.clipboard.writeText(refCode);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  async function handleOfficeVisitSubmit(e: FormEvent) {
    e.preventDefault();
    if (visitBusy) return;
    setVisitBusy(true);
    setVisitFeedback(null);

    const res = await apiRequest<{ visit: OfficeVisitDto; message: string }>('/api/rewards/office-visits', {
      method: 'POST',
      token,
      body: {
        fullName: visitName.trim(),
        contactPhone: visitPhone.trim(),
        eventCategory: visitEventCategory,
        preferredVisitDate: visitDate,
        preferredTimeSlot: visitTimeSlot,
        interestedOfferKey: selectedOffer?.offerKey || '',
        eventDate: visitEventDate,
        notes: visitNotes.trim(),
      },
    });
    setVisitBusy(false);

    if (!res.ok || !res.data) {
      setVisitFeedback({
        text: res.error?.message || 'Could not submit your office visit request. Please check your details.',
        isError: true,
      });
      return;
    }

    trackOfficeVisitRegistered({
      event_category: visitEventCategory,
      interested_offer_key: selectedOffer?.offerKey,
    });
    setVisitFeedback({ text: res.data.message });
    setVisitNotes('');
    await loadCampaign();
  }

  async function handleOfferInquirySubmit(e: FormEvent, offer: RewardOfferDto) {
    e.preventDefault();
    if (inquiryBusy) return;
    setInquiryBusy(true);
    setInquiryFeedback(null);

    const leadSourceMap: Record<string, string> = {
      photography: 'photography_offer',
      wedding_package: 'wedding_package_offer',
      decor: 'stage_decor_offer',
      honeymoon: 'honeymoon_offer',
    };
    const leadSource = leadSourceMap[offer.category] || 'welcome_rewards';

    const res = await apiRequest<{ message: string }>('/api/rewards/inquiries', {
      method: 'POST',
      token,
      body: {
        leadSource,
        interestedService: `${offer.badgeText} ${offer.title}`,
        eventCategory: offer.category,
        eventDate: inquiryEventDate,
        preferredContactMethod: 'CALL',
        contactPhone: inquiryPhone.trim(),
        message: inquiryMessage.trim(),
        marketingConsent: inquiryMarketingConsent,
        attribution: getStoredAttribution() as Record<string, string>,
      },
    });
    setInquiryBusy(false);

    if (!res.ok || !res.data) {
      setInquiryFeedback({ text: res.error?.message || 'Inquiry submission failed.', isError: true });
      return;
    }

    trackRewardsInquirySubmitted({
      lead_source: leadSource,
      interested_service: offer.title,
      event_category: offer.category,
    });
    trackOfferCategoryInquirySubmitted({
      category: offer.category,
      interested_service: offer.title,
      destination: selectedDestinationNote || undefined,
    });
    setInquiryFeedback({ text: res.data.message });
    setInquiryMessage('');
    setSelectedDestinationNote(null);
  }

  async function handleEmiInquirySubmit(e: FormEvent) {
    e.preventDefault();
    if (emiBusy) return;
    setEmiBusy(true);
    setEmiFeedback(null);

    const res = await apiRequest<{ message: string }>('/api/rewards/inquiries', {
      method: 'POST',
      token,
      body: {
        leadSource: 'emi_inquiry',
        interestedService: `Easy EMI Inquiry — ${emiCategory}`,
        eventCategory: emiCategory,
        preferredContactMethod: 'CALL',
        contactPhone: emiPhone.trim(),
        message: emiMessage.trim() || `Interested in Easy EMI options for ${emiCategory}.`,
        attribution: getStoredAttribution() as Record<string, string>,
      },
    });
    setEmiBusy(false);

    if (!res.ok || !res.data) {
      setEmiFeedback({ text: res.error?.message || 'Unable to submit EMI inquiry.', isError: true });
      return;
    }

    trackRewardsInquirySubmitted({
      lead_source: 'emi_inquiry',
      interested_service: `Easy EMI — ${emiCategory}`,
      event_category: emiCategory,
    });
    trackOfferCategoryInquirySubmitted({
      category: 'emi',
      interested_service: `Easy EMI — ${emiCategory}`,
    });
    setEmiFeedback({ text: res.data.message });
    setEmiMessage('');
  }

  async function handleDigitalScratchReveal() {
    if (!myClaim || scratchRevealing) return;
    setScratchRevealing(true);
    const res = await apiRequest<{ assignedRewardTitle: string; assignedRewardNotes: string }>(
      `/api/rewards/coupons/${encodeURIComponent(myClaim.id)}/scratch-reveal`,
      { method: 'POST', token },
    );
    setScratchRevealing(false);
    if (res.ok && res.data) {
      setDigitalRevealResult({
        title: res.data.assignedRewardTitle,
        notes: res.data.assignedRewardNotes,
      });
      playSubtleRewardChime(soundEnabled);
    }
  }

  async function sendAuraQuestion(questionText: string) {
    const trimmed = questionText.trim();
    if (!trimmed || auraBusy) return;
    setAuraMessages((prev) => [...prev, { role: 'user', text: trimmed }]);
    setAuraInput('');
    setAuraBusy(true);
    const res = await apiRequest<{ reply: string }>('/api/rewards/aura/chat', {
      method: 'POST',
      token,
      body: { message: trimmed, locale },
    });
    setAuraBusy(false);
    setAuraMessages((prev) => [
      ...prev,
      {
        role: 'assistant',
        text:
          res.ok && res.data?.reply
            ? res.data.reply
            : 'Please call STARVNT Entertainment at +91 94038 91095 (Call Only) or visit our Madhyamgram office for details.',
      },
    ]);
  }

  function handleContinueFree(source: string, isSkip = false) {
    if (isSkip) {
      trackWelcomeRewardsSkipped({ source, locale });
      void apiRequest('/api/rewards/welcome/skip', { method: 'POST', token, body: { source } });
    } else {
      void apiRequest('/api/rewards/welcome/complete', {
        method: 'POST',
        token,
        body: { source, action: myClaim ? 'claimed_and_continued' : 'explored_and_continued' },
      });
    }
    trackContinueToFreeInvitation({ source, claimed_coupon: Boolean(myClaim) });
    onContinueToFreeInvitation();
  }

  function openOfferDetails(offer: RewardOfferDto, destinationHint?: string) {
    setDetailOffer(offer);
    setInquiryFeedback(null);
    if (destinationHint) {
      setSelectedDestinationNote(destinationHint);
      setInquiryMessage(`Interested in the ${destinationHint} Couple Honeymoon Package consultation.`);
    } else {
      setSelectedDestinationNote(null);
    }
    trackOfferDetailsViewed({
      offer_key: offer.offerKey,
      category: offer.category,
      locale,
    });
    trackOfferDetailsOpened({
      offer_key: offer.offerKey,
      category: offer.category,
      locale,
    });
  }

  return (
    <div className="min-h-screen bg-[#050507] text-[#FAF6EE] pb-20 lg:pb-12">
      {/* SCREEN 01 — REGISTRATION SUCCESS REVEAL (Shown Strictly Once After Confirmed New Signup) */}
      {showSuccessReveal && (
        <RegistrationSuccessReveal
          firstName={firstName}
          onComplete={() => {
            setShowSuccessReveal(false);
            onRegistrationRevealDone?.();
          }}
          onSkipToFreeInvitation={() => {
            setShowSuccessReveal(false);
            onRegistrationRevealDone?.();
            handleContinueFree('registration_reveal_skip', true);
          }}
        />
      )}

      {/* Top Experience Controls Strip */}
      <div className="border-b border-[#C6A64F]/20 bg-[#0A0A0F]/95">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={OFFICIAL_STARVNT_OFFICE.logoSrc}
              alt="StarVnt Entertainment"
              className="h-9 w-9 rounded-lg object-cover border border-[#C6A64F]/40"
            />
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#E7CA85]">
                STARVNT WELCOME REWARDS
              </div>
              <div className="text-xs text-[#CFC7B9]">Where your story becomes a celebration.</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Language Switcher */}
            <div className="inline-flex rounded-lg border border-[#C6A64F]/30 bg-[#111119] p-0.5 text-xs">
              {(
                [
                  { code: 'en', label: 'EN' },
                  { code: 'bn', label: 'বাংলা' },
                  { code: 'hi', label: 'हिन्दी' },
                ] as const
              ).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => setLocale(lang.code)}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    locale === lang.code ? 'bg-[#C6A64F] text-[#050507]' : 'text-[#CFC7B9] hover:text-[#FAF6EE]'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>

            {/* Optional Sound Control (Off by Default) */}
            <button
              type="button"
              onClick={() => setSoundEnabled((v) => !v)}
              aria-label={soundEnabled ? 'Mute reward chime' : 'Enable subtle reward chime'}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111119] px-2.5 py-1.5 text-xs text-[#CFC7B9] hover:border-[#C6A64F]/50 hover:text-[#FAF6EE] cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#E7CA85]" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{soundEnabled ? 'Sound On' : 'Sound Off'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenWallet}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg border border-[#C6A64F]/40 bg-[#14141F] px-3 py-1.5 text-xs font-semibold text-[#E7CA85] hover:bg-[#1D1D2B] cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>My Rewards</span>
            </button>

            <button
              type="button"
              onClick={() => handleContinueFree('top_bar_skip', true)}
              className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-[#050507] hover:bg-[#E7CA85] transition cursor-pointer"
            >
              <span>Create Free Invitation</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* SCREEN 02 & 03–04 — PERSONALIZED ROYAL WELCOME + 3D GIFT BOX UNBOXING */}
      <section className="relative overflow-hidden border-b border-[#C6A64F]/20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_18%,rgba(231,202,133,0.16),transparent_48%),radial-gradient(circle_at_82%_18%,rgba(114,81,181,0.14),transparent_44%),radial-gradient(circle_at_50%_95%,rgba(141,16,27,0.22),transparent_55%)]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-10 sm:py-16 grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
              {copy.welcomeKicker}
            </p>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[56px] font-semibold leading-[1.06] tracking-tight text-[#FAF6EE]">
              {firstName ? (
                <>
                  {copy.welcomePrefix}{' '}
                  <span className="bg-gradient-to-r from-[#C6A64F] via-[#F3DFAA] to-[#C6A64F] bg-clip-text text-transparent">
                    {firstName.toUpperCase()}.
                  </span>
                </>
              ) : (
                <span className="bg-gradient-to-r from-[#FAF6EE] via-[#F3DFAA] to-[#C6A64F] bg-clip-text text-transparent">
                  {copy.welcomeFallback}.
                </span>
              )}
            </h1>

            <p className="font-display text-xl sm:text-2xl text-[#E7CA85] italic">
              {copy.welcomeSub}
            </p>

            <p className="text-sm sm:text-base text-[#D6CFC3] max-w-2xl leading-relaxed">
              {copy.welcomeSupport}
            </p>

            {/* Smart Personalization Editorial Callout (Only when customer came from a specific event category) */}
            {personalization && (
              <div className="border-t border-b border-[#C6A64F]/25 py-3 max-w-2xl space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#E7CA85]">
                  {personalization.label}
                </p>
                <p className="text-xs text-[#CFC7B9] leading-relaxed">{personalization.headlineNote}</p>
              </div>
            )}

            {/* Clear Separation: 100% Free Digital Invitations vs Optional Event Service Lucky Coupon */}
            <div className="rounded-xl border border-[#C6A64F]/30 bg-[#0D0E17]/90 p-4 flex items-start gap-3 max-w-2xl">
              <CheckCircle2 className="h-5 w-5 text-[#E7CA85] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="text-xs font-bold uppercase tracking-[0.16em] text-[#FAF6EE]">
                  {copy.freeInvitePill}
                </div>
                <p className="text-xs text-[#CFC7B9] leading-relaxed">{copy.freeInviteNote}</p>
              </div>
            </div>

            {/* Immediate Primary & Secondary CTAs (Zero Forced Animation Delay) */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  handleGiftReveal('3d');
                  scrollToSection('section-gift-reveal');
                }}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-6 py-3 text-sm font-bold tracking-wide text-[#050507] hover:brightness-110 transition cursor-pointer shadow-lg shadow-[#C6A64F]/20"
              >
                <Gift className="h-4 w-4" />
                <span>{copy.revealCta}</span>
              </button>

              <button
                type="button"
                onClick={() => handleContinueFree('hero_secondary_cta', false)}
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#FAF6EE]/30 bg-[#0E0E16] px-6 py-3 text-sm font-semibold text-[#FAF6EE] hover:border-[#E7CA85] hover:text-[#E7CA85] transition cursor-pointer"
              >
                <span>{copy.skipCta}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold tracking-[0.16em] uppercase text-[#C6A64F]">
              <span>{copy.masterConcept}</span>
              <span className="text-white/25">·</span>
              <button
                type="button"
                onClick={() => scrollToSection('section-apply-coupon')}
                className="underline decoration-[#C6A64F]/50 underline-offset-4 hover:text-[#FAF6EE] cursor-pointer"
              >
                I Already Have a Coupon
              </button>
            </div>
          </div>

          {/* SCREENS 03–04 — INTERACTIVE 3D VELVET GIFT BOX */}
          <div id="section-gift-reveal" className="lg:col-span-5">
            <Suspense
              fallback={
                <div className="h-[360px] rounded-2xl border border-[#C6A64F]/30 bg-[#0B0A10] flex items-center justify-center text-xs text-[#E7CA85]">
                  Preparing STARVNT Gift Showcase...
                </div>
              }
            >
              <WelcomeGiftBox3D
                revealed={giftRevealed}
                onReveal={handleGiftReveal}
                idleHeadline={copy.giftIdleTitle}
                tapLabel={copy.giftTapLabel}
                revealedHeadline={copy.giftRevealedTitle}
              />
            </Suspense>
          </div>
        </div>
      </section>

      {/* SCREEN 05 — GRAND 100% OFF REVEAL (Poster Campaign Hierarchy + Conditional Bengali Rule) */}
      <section className="relative border-b border-[#C6A64F]/20 bg-[#08070B] py-14 sm:py-20 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 bg-cover bg-center"
          style={{ backgroundImage: `url('/rewards/reward-wedding-package.jpg')` }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050507] via-[#08070B]/88 to-[#050507]"
        />

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-10 text-center space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.24em] text-[#CFC7B9]">
            <span>Plan. Design. Celebrate. Together.</span>
            <span className="text-[#C6A64F]">·</span>
            <span>More Than Events. We Create Memories.</span>
            <span className="text-[#C6A64F]">·</span>
            <span>People. Events. Emotions. Forever.</span>
          </div>

          <div className="pt-2">
            <span className="block font-display text-2xl sm:text-3xl italic text-[#E7CA85]">Up to</span>
            <h2 className="font-display text-6xl sm:text-8xl font-bold tracking-tight bg-gradient-to-b from-[#FFF1C7] via-[#E7CA85] to-[#B08A33] bg-clip-text text-transparent leading-none">
              100% OFF
            </h2>
          </div>

          {/* Royal Velvet Red Ribbon */}
          <div className="inline-flex items-center justify-center px-8 py-2.5 bg-gradient-to-r from-[#5B0912] via-[#8D101B] to-[#5B0912] border-y border-[#E7CA85]/70 shadow-xl">
            <span className="font-display text-lg sm:text-2xl font-bold tracking-[0.22em] text-[#FAF6EE]">
              LUCKY COUPON OFFER
            </span>
          </div>

          {/* Strictly Conditional Bengali Copy: Guaranteed Gift ONLY when Admin-Approved === true */}
          <p className="font-display text-2xl sm:text-3xl font-semibold text-[#F6DF9F] pt-1">
            {campaign?.guaranteedGiftApproved === true
              ? copy.bengaliGuaranteed
              : copy.bengaliConditionalFallback}
          </p>

          <p className="text-base sm:text-xl font-medium text-[#FAF6EE]">
            {copy.grandSupporting}
          </p>

          <p className="text-xs text-[#BDB5AA] max-w-2xl mx-auto">
            <strong>UP TO 100% OFF</strong> applies strictly <strong>ON SELECTED SERVICES</strong> verified in person at STARVNT Entertainment, Madhyamgram. Not every customer receives a 100% discount. Digital invitation creation remains 100% free separately.{' '}
            <button
              type="button"
              onClick={onOpenTerms}
              className="underline text-[#E7CA85] hover:text-[#FAF6EE] cursor-pointer"
            >
              Terms &amp; Conditions Apply
            </button>
          </p>
        </div>
      </section>

      {/* SCREEN 11 — SMART COUPON APPLICATION, VALIDATION & QR ENGINE */}
      <div id="section-apply-coupon" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 pt-8 pb-4">
        <ApplyCouponSection
          token={token}
          locale={locale}
          onClaimLuckyCouponClick={() => scrollToSection('section-choose-coupon')}
          onOpenWallet={onOpenWallet}
          onContinueToFreeInvitation={() => handleContinueFree('apply_coupon_continue', false)}
          onAppliedSuccess={() => void loadCampaign()}
        />
      </div>

      {/* SECTION 04 — CHOOSE YOUR LUCKY COUPON & METALLIC GOLDEN TICKET */}
      <section id="section-choose-coupon" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-14 sm:py-16 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
              STEP 3 · CHOOSE YOUR LUCK AT STARVNT
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
              Select Your Preferred Lucky Coupon
            </h2>
            <p className="text-sm text-[#CFC7B9] max-w-2xl">
              Customers personally choose their eligible Lucky Coupon and complete physical verification and scratch-card reward activation at our Madhyamgram office.
            </p>
          </div>

          {campaign && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                campaign.claimsOpen
                  ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
                  : 'border-[#C6A64F]/45 bg-[#171310] text-[#E7CA85]'
              }`}
            >
              {campaign.claimsOpen
                ? 'Office Campaign Active — Ready for Selection'
                : `Campaign Status: ${campaign.campaignStatus.replace(/_/g, ' ')}`}
            </div>
          )}
        </div>

        {/* Truthful Campaign Availability Banner when Pending Super Admin Activation */}
        {campaign && !campaign.claimsOpen && !myClaim && (
          <div className="rounded-xl border border-[#C6A64F]/40 bg-[#121015] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Lock className="h-5 w-5 text-[#E7CA85] shrink-0 mt-0.5" />
              <div className="text-xs text-[#E5DEC9] leading-relaxed">
                <strong className="text-[#FAF6EE]">Awaiting Super Admin Office Activation:</strong>{' '}
                {campaign.claimAvailabilityMessage}
              </div>
            </div>
            <button
              type="button"
              onClick={() => scrollToSection('section-office-location')}
              className="shrink-0 min-h-[38px] rounded-lg border border-[#C6A64F]/60 px-4 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition cursor-pointer"
            >
              Plan Office Visit
            </button>
          </div>
        )}

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Left: Personal Coupon Slot Selector */}
          <div className="lg:col-span-6 space-y-3">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[#BDB5AA]">
              {myClaim ? 'Your Claimed Lucky Coupon' : 'Choose 1 Eligible Lucky Coupon'}
            </div>

            {loading ? (
              <div className="rounded-xl border border-white/10 bg-[#0D0D14] p-6 text-xs text-[#BDB5AA]">
                Loading verified campaign offers...
              </div>
            ) : (
              orderedOffers.map((offer) => {
                const isSelected = selectedOffer?.offerKey === offer.offerKey;
                const isMine = myClaim?.offer?.offerKey === offer.offerKey;
                return (
                  <button
                    key={offer.id}
                    type="button"
                    disabled={Boolean(myClaim) && !isMine}
                    onClick={() => handleSelectCoupon(offer)}
                    className={`w-full text-left rounded-xl border p-4 transition flex items-start justify-between gap-4 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      isSelected || isMine
                        ? 'border-[#E7CA85] bg-gradient-to-r from-[#1A1510] via-[#171216] to-[#111019] shadow-lg shadow-[#C6A64F]/10'
                        : 'border-white/12 bg-[#0D0D14] hover:border-[#C6A64F]/50'
                    }`}
                  >
                    <div className="flex items-start gap-3.5">
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border ${
                          isSelected || isMine
                            ? 'border-[#E7CA85] bg-[#4E1122] text-[#E7CA85]'
                            : 'border-white/15 bg-[#151521] text-[#CFC7B9]'
                        }`}
                      >
                        {renderOfferIcon(offer.iconKey)}
                      </span>
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold tracking-wider uppercase text-[#E7CA85]">
                            {offer.badgeText}
                          </span>
                          <span className="text-sm font-semibold text-[#FAF6EE]">{offer.title}</span>
                        </div>
                        <p className="text-xs text-[#BDB5AA]">{offer.discountSummary}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9A9286]">
                          <span>{offer.couponSlotLabel}</span>
                          {offer.remainingCount !== null && (
                            <span className="text-[#E7CA85] font-mono">
                              {offer.remainingCount} remaining
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                        isSelected || isMine
                          ? 'border-[#E7CA85] bg-[#E7CA85] text-[#050507]'
                          : 'border-white/25'
                      }`}
                    >
                      {(isSelected || isMine) && <Check className="h-3.5 w-3.5" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>

          {/* Right: Metallic Golden Lucky Coupon Ticket (Preview vs Real Issued Coupon) */}
          <div className="lg:col-span-6">
            <div className="relative rounded-2xl border-2 border-[#C6A64F]/70 bg-gradient-to-br from-[#2A1F0E] via-[#131015] to-[#260A13] p-6 sm:p-7 shadow-2xl overflow-hidden">
              {/* Subtle metallic sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#E7CA85]/15 blur-3xl"
              />

              <div className="relative z-10 space-y-5">
                <div className="flex items-start justify-between gap-3 border-b border-dashed border-[#C6A64F]/45 pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={OFFICIAL_STARVNT_OFFICE.logoSrc}
                      alt="STARVNT"
                      className="h-10 w-10 rounded-lg object-cover border border-[#C6A64F]/50"
                    />
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-[0.26em] text-[#E7CA85]">
                        STARVNT EXCLUSIVE
                      </div>
                      <div className="font-display text-2xl font-bold text-[#FAF6EE]">
                        LUCKY COUPON
                      </div>
                    </div>
                  </div>

                  <span
                    className={`text-[10px] font-bold uppercase tracking-[0.18em] ${
                      myClaim ? 'text-emerald-300' : 'text-[#E7CA85]'
                    }`}
                  >
                    {myClaim ? myClaim.status.replace(/_/g, ' ') : 'CAMPAIGN COUPON PREVIEW'}
                  </span>
                </div>

                <div className="grid sm:grid-cols-12 gap-5 items-center">
                  <div className="sm:col-span-7 space-y-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.2em] text-[#E7CA85]">
                        {campaign?.maximumDiscountLabel || 'UP TO 100% OFF'}
                      </div>
                      <div className="font-display text-2xl font-semibold text-[#FAF6EE] mt-0.5">
                        {myClaim
                          ? `${myClaim.offer.badgeText} ${myClaim.offer.title}`
                          : selectedOffer
                            ? `${selectedOffer.badgeText} ${selectedOffer.title}`
                            : 'Select an Eligible Offer'}
                      </div>
                    </div>

                    <dl className="space-y-1.5 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#BDB5AA]">Holder</dt>
                        <dd className="font-medium text-[#FAF6EE]">{user.name}</dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#BDB5AA]">Claim Reference</dt>
                        <dd className="font-mono font-semibold text-[#E7CA85]">
                          {myClaim ? myClaim.claimReference : 'Issued after claim'}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-[#BDB5AA]">Redemption Mode</dt>
                        <dd className="text-[#FAF6EE]">Madhyamgram Office Verification</dd>
                      </div>
                      {myClaim?.expiresAt && (
                        <div className="flex justify-between gap-2">
                          <dt className="text-[#BDB5AA]">Valid Until</dt>
                          <dd className="font-mono text-[#FAF6EE]">
                            {new Date(myClaim.expiresAt).toLocaleDateString('en-IN')}
                          </dd>
                        </div>
                      )}
                    </dl>
                  </div>

                  {/* Signed Redemption QR (ONLY rendered when actually issued by backend!) */}
                  <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-xl border border-[#C6A64F]/40 bg-[#0A0A0F]/85 p-4 text-center">
                    {myClaim?.qrSvg ? (
                      <>
                        <div
                          className="w-32 h-32 rounded-lg overflow-hidden bg-[#FAF6EE] p-1"
                          dangerouslySetInnerHTML={{ __html: myClaim.qrSvg }}
                        />
                        <span className="mt-2 text-[10px] font-mono uppercase tracking-wider text-[#E7CA85]">
                          Signed Office Pass QR
                        </span>
                      </>
                    ) : (
                      <div className="py-5 space-y-2">
                        <Ticket className="h-9 w-9 text-[#C6A64F] mx-auto" />
                        <p className="text-[11px] text-[#CFC7B9] leading-snug">
                          Your unique server-signed QR pass generates once your Lucky Coupon is claimed.
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {claimMessage && (
                  <div
                    role="status"
                    className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                      claimMessage.isError
                        ? 'border-amber-400/50 bg-amber-950/40 text-amber-200'
                        : 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                    }`}
                  >
                    {claimMessage.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {!myClaim ? (
                    <button
                      type="button"
                      disabled={claiming || !selectedOffer || !campaign?.claimsOpen}
                      onClick={() => void handleClaimLuckyCoupon()}
                      className="flex-1 min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-5 py-3 text-sm font-bold text-[#050507] hover:brightness-110 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Ticket className="h-4 w-4" />
                      <span>
                        {claiming
                          ? 'Reserving Coupon...'
                          : campaign?.claimsOpen
                            ? 'CLAIM MY LUCKY COUPON'
                            : 'PENDING ADMIN ACTIVATION'}
                      </span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleCopyReference(myClaim.claimReference)}
                        className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#C6A64F] px-4 py-2.5 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                      >
                        {copiedRef ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        <span>{copiedRef ? 'Reference Copied' : `Copy ${myClaim.claimReference}`}</span>
                      </button>
                      <button
                        type="button"
                        onClick={onOpenWallet}
                        className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E7CA85]/60 px-4 py-2.5 text-xs font-semibold text-[#E7CA85] hover:bg-[#E7CA85]/10 cursor-pointer"
                      >
                        <Wallet className="h-4 w-4" />
                        <span>Open Coupon Wallet</span>
                      </button>
                    </>
                  )}

                  {selectedOffer && (
                    <button
                      type="button"
                      onClick={() => openOfferDetails(selectedOffer)}
                      className="min-h-[46px] rounded-xl border border-white/25 px-4 py-2.5 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85] hover:text-[#E7CA85] cursor-pointer"
                    >
                      VIEW OFFER DETAILS
                    </button>
                  )}
                </div>

                {/* Screen 06 — Three Explicit Customer Paths */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => scrollToSection('section-apply-coupon')}
                    className="font-semibold text-[#E7CA85] underline decoration-[#E7CA85]/40 underline-offset-4 hover:text-[#FAF6EE] cursor-pointer"
                  >
                    I Already Have a Coupon
                  </button>
                  <button
                    type="button"
                    onClick={() => handleContinueFree('coupon_card_free_invite', false)}
                    className="font-semibold text-[#CFC7B9] hover:text-[#FAF6EE] cursor-pointer"
                  >
                    Continue to Free Invitation →
                  </button>
                </div>

                <p className="text-[11px] text-[#BDB5AA]">
                  Physical Office Redemption: <strong>{office.name}</strong>, {office.address} ({office.landmark}).
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SCREENS 07–10 — FOUR SIGNATURE REWARDS + INTERACTIVE DIGHA/PURI/DARJEELING HONEYMOON SHOWCASE */}
      <section className="border-y border-[#C6A64F]/20 bg-[#08080D] py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
              FOUR SIGNATURE CAMPAIGN OFFERS
            </p>
            <h2 className="font-display text-3xl sm:text-5xl font-semibold text-[#FAF6EE]">
              Explore What Awaits Inside Your Lucky Coupon
            </h2>
            <p className="text-sm text-[#CFC7B9]">
              Tap any offer to review approved eligibility conditions, included destinations, and request a personalized consultation.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {orderedOffers.map((offer) => (
              <article
                key={offer.id}
                className="group rounded-2xl border border-[#C6A64F]/30 bg-[#0D0D14] overflow-hidden flex flex-col hover:border-[#E7CA85] transition"
              >
                <div className="relative h-52 overflow-hidden bg-[#14141D]">
                  <img
                    src={offer.imageUrl}
                    alt={`${offer.badgeText} ${offer.title}`}
                    loading="lazy"
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0D0D14] via-transparent to-black/30" />
                  <div className="absolute bottom-3 left-3 flex h-10 w-10 items-center justify-center rounded-full border border-[#E7CA85] bg-[#0A0A0F]/90 text-[#E7CA85]">
                    {renderOfferIcon(offer.iconKey)}
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-1.5">
                    <div className="font-display text-2xl font-bold text-[#E7CA85] leading-tight">
                      {offer.badgeText}
                    </div>
                    <h3 className="text-base font-semibold text-[#FAF6EE]">{offer.title}</h3>
                    {offer.destinations.length > 0 && (
                      <p className="text-xs font-semibold text-[#E7CA85]/90">
                        {offer.destinations.join(' · ')}
                      </p>
                    )}
                    <p className="text-xs text-[#BDB5AA] uppercase tracking-wider pt-1">
                      {offer.tagline}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openOfferDetails(offer)}
                    className="w-full min-h-[42px] rounded-xl border border-[#C6A64F]/50 bg-[#141219] px-4 py-2 text-xs font-semibold uppercase tracking-wider text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition cursor-pointer"
                  >
                    {offer.category === 'photography'
                      ? 'Explore Photography Offer'
                      : offer.category === 'wedding_package'
                        ? 'Explore Wedding Packages'
                        : offer.category === 'decor'
                          ? 'Explore Decor Offer'
                          : 'Explore Honeymoon Offer'}
                  </button>
                </div>
              </article>
            ))}
          </div>

          {/* SCREEN 10 — Destination-Authentic Interactive Honeymoon Showcase (Digha / Puri / Darjeeling) */}
          <HoneymoonDestinationShowcase
            onSelectDestination={(destName) => {
              trackSignatureOfferViewed({
                offer_key: 'special-couple-honeymoon-package',
                category: 'honeymoon',
                destination: destName,
              });
            }}
            onConsultDestination={(destName) => {
              const honeymoonOffer =
                orderedOffers.find((o) => o.category === 'honeymoon') || orderedOffers[0];
              if (honeymoonOffer) {
                openOfferDetails(honeymoonOffer, destName);
              }
            }}
          />
        </div>
      </section>

      {/* SECTION 06 & 07 — STARVNT SERVICE UNIVERSE & FOUR TRUST PILLARS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-14 sm:py-16 space-y-12">
        {/* Trust Pillars */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {TRUST_PILLARS.map((pillar) => (
            <div
              key={pillar.key}
              className="rounded-xl border border-[#C6A64F]/30 bg-[#0B0B11] p-5 space-y-2.5"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#C6A64F]/40 bg-[#15131B]">
                {renderTrustIcon(pillar.icon)}
              </div>
              <div className="text-xs font-bold tracking-[0.18em] text-[#E7CA85]">
                {pillar.title}
              </div>
              <p className="text-xs text-[#CFC7B9] leading-relaxed">{pillar.description}</p>
            </div>
          ))}
        </div>

        {/* Service Universe */}
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#38BDF8]">
                STARVNT — EVERY EVENT. ONE SOLUTION.
              </p>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE] mt-1">
                STARVNT Service Universe
              </h2>
            </div>
            <p className="text-xs text-[#BDB5AA] max-w-md">
              Explore all STARVNT Entertainment event categories. Lucky Coupon discounts apply only to approved selected services.
            </p>
          </div>

          <div className="flex gap-4 overflow-x-auto pb-3 snap-x">
            {STARVNT_SERVICE_UNIVERSE.map((svc) => (
              <div
                key={svc.key}
                className="min-w-[260px] max-w-[280px] snap-start rounded-2xl border border-white/12 bg-[#0D0D14] overflow-hidden flex flex-col shrink-0"
              >
                <div className="h-36 bg-[#14141E] overflow-hidden">
                  <img
                    src={svc.imageUrl}
                    alt={svc.name}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-[#FAF6EE]">{svc.name}</h3>
                    <p className="mt-1 text-xs text-[#BDB5AA] leading-relaxed">{svc.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigatePath(svc.destinationRoute)}
                      className="flex-1 min-h-[36px] rounded-lg border border-[#C6A64F]/45 px-3 py-1.5 text-[11px] font-semibold text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507] transition cursor-pointer"
                    >
                      Explore Service
                    </button>
                    <button
                      type="button"
                      onClick={() => scrollToSection('section-office-location')}
                      className="min-h-[36px] rounded-lg border border-white/15 px-3 py-1.5 text-[11px] text-[#CFC7B9] hover:text-[#FAF6EE] cursor-pointer"
                    >
                      Consult
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 08 — 6-STAGE PHYSICAL OFFICE JOURNEY & LOCKED SCRATCH CARD PREVIEW */}
      <section className="border-y border-[#C6A64F]/20 bg-[#08080D] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="text-center max-w-3xl mx-auto space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
              HOW TO GET YOUR LUCKY COUPON?
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
              Visit STARVNT. Choose Your Luck. Claim Your Reward.
            </h2>
            <p className="text-xs sm:text-sm text-[#CFC7B9]">
              Because you are already signed in, selecting your digital Lucky Coupon replaces the initial poster QR scan — then visit our Madhyamgram office to verify, scratch, and activate your reward.
            </p>
          </div>

          {/* SCREEN 15 — Three Floating Black Marble Redemption Stages */}
          <div className="grid md:grid-cols-3 gap-5">
            {THREE_STAGE_MARBLE_JOURNEY.map((st, idx) => (
              <div
                key={st.stage}
                className="relative rounded-2xl border border-[#C6A64F]/40 bg-gradient-to-b from-[#13121B] via-[#0B0A10] to-[#07070B] p-6 space-y-3 shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-3xl font-bold text-[#E7CA85]">{st.stage}</span>
                  <span className="h-px flex-1 mx-4 bg-gradient-to-r from-[#C6A64F]/70 to-transparent" />
                  <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#BDB5AA]">
                    STAGE {idx + 1} OF 3
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#FAF6EE]">{st.title}</h3>
                <p className="text-xs text-[#CFC7B9] leading-relaxed">{st.detail}</p>
              </div>
            ))}
          </div>

          <details className="rounded-xl border border-white/10 bg-[#0B0B11] p-4">
            <summary className="cursor-pointer text-xs font-semibold uppercase tracking-[0.2em] text-[#E7CA85]">
              View Complete 6-Step Madhyamgram Office Verification Protocol
            </summary>
            <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {OFFICE_JOURNEY_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="rounded-xl border border-[#C6A64F]/20 bg-[#0D0D14] p-4 space-y-1.5"
                >
                  <div className="font-mono text-[11px] font-bold text-[#E7CA85]">STEP {step.num}</div>
                  <h4 className="text-xs font-bold tracking-wider text-[#FAF6EE]">{step.title}</h4>
                  <p className="text-xs text-[#CFC7B9] leading-relaxed">{step.detail}</p>
                </div>
              ))}
            </div>
          </details>

          {/* SCREEN 14 — Physical Office Scratch Card Preview (Locked by Default; Admin-Authorized Digital Reveal if enabled) */}
          <div className="rounded-2xl border border-[#C6A64F]/45 bg-gradient-to-r from-[#161013] via-[#0D0D14] to-[#111521] p-6 sm:p-8 flex flex-col lg:flex-row items-center justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.22em] text-[#E7CA85]">
                <Lock className="h-3.5 w-3.5" />
                <span>Physical Office Scratch-Card Verification</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
                YOUR EXCLUSIVE SURPRISE IS WAITING.
              </h3>
              <p className="text-sm text-[#CFC7B9] leading-relaxed">
                Visit our office at <strong>{office.address} ({office.landmark})</strong> to verify your identity, scratch your Lucky Coupon in person, and discover your eligible campaign gift.
              </p>
            </div>

            {campaign?.digitalScratchAuthorized &&
            myClaim &&
            ['REWARD_ASSIGNED', 'REDEEMED'].includes(myClaim.status) ? (
              <div className="w-full lg:w-80 rounded-xl border border-[#E7CA85] bg-[#0A0A0F] p-5 text-center space-y-3">
                {digitalRevealResult ? (
                  <>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                      Backend-Verified Assigned Reward
                    </div>
                    <div className="font-display text-2xl font-bold text-[#E7CA85]">
                      {digitalRevealResult.title}
                    </div>
                    {digitalRevealResult.notes && (
                      <p className="text-xs text-[#CFC7B9]">{digitalRevealResult.notes}</p>
                    )}
                  </>
                ) : (
                  <>
                    <canvas
                      ref={scratchCanvasRef}
                      width={260}
                      height={70}
                      onClick={() => void handleDigitalScratchReveal()}
                      className="w-full rounded-lg border border-[#C6A64F]/40 bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#B08A33] cursor-pointer"
                    />
                    <button
                      type="button"
                      disabled={scratchRevealing}
                      onClick={() => void handleDigitalScratchReveal()}
                      className="w-full min-h-[42px] rounded-lg bg-[#E7CA85] px-4 py-2 text-xs font-bold text-[#050507] cursor-pointer"
                    >
                      {scratchRevealing ? 'Revealing...' : 'Reveal Assigned Reward'}
                    </button>
                  </>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => scrollToSection('section-choose-coupon')}
                  className="min-h-[44px] rounded-xl bg-[#C6A64F] px-5 py-2.5 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer"
                >
                  GET MY DIGITAL COUPON
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('section-office-location')}
                  className="min-h-[44px] rounded-xl border border-[#E7CA85]/60 px-5 py-2.5 text-xs font-semibold text-[#E7CA85] hover:bg-[#E7CA85]/10 cursor-pointer"
                >
                  PLAN MY OFFICE VISIT
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 09 — EASY EMI EXPERIENCE */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-14 sm:py-16">
        <div className="grid lg:grid-cols-12 gap-8 items-center rounded-2xl border border-[#C6A64F]/35 bg-gradient-to-br from-[#0E0E16] via-[#0A0A0F] to-[#15110C] p-6 sm:p-10">
          <div className="lg:col-span-6 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.22em] text-[#E7CA85]">
              <CreditCard className="h-4 w-4" />
              <span>FLEXIBLE EVENT BOOKING FINANCING</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
              BOOK YOUR EVENT IN EASY EMI
            </h2>
            <ul className="space-y-2.5 text-sm text-[#E5DEC9]">
              {(
                campaign?.emiInformation?.benefits || [
                  'Flexible Plans',
                  'Hassle-Free Process',
                  'Make Your Dream Event Reality',
                ]
              ).map((b) => (
                <li key={b} className="flex items-center gap-2.5">
                  <CheckCircle2 className="h-4 w-4 text-[#E7CA85] shrink-0" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-[#BDB5AA] leading-relaxed">
              {campaign?.emiInformation?.note ||
                'Easy EMI terms, eligibility, and installment schedules are confirmed individually during your Madhyamgram office consultation. Financing approval is subject to verification. Digital invitation creation remains 100% free.'}
            </p>
          </div>

          <form onSubmit={(e) => void handleEmiInquirySubmit(e)} className="lg:col-span-6 rounded-xl border border-white/12 bg-[#07070C] p-5 space-y-3.5">
            <div className="text-sm font-semibold text-[#FAF6EE]">Explore Easy EMI Options</div>
            <div className="grid sm:grid-cols-2 gap-3">
              <select
                value={emiCategory}
                onChange={(e) => setEmiCategory(e.target.value)}
                className="rounded-lg border border-white/15 bg-[#12121B] px-3 py-2.5 text-xs text-[#FAF6EE]"
              >
                <option value="Wedding Package">Full Wedding Package</option>
                <option value="Photography & Film">Pre + Post Wedding Shoot</option>
                <option value="Stage & Venue Decor">Grand Entrance &amp; Stage Decor</option>
                <option value="Corporate / Social Event">Corporate or Social Event</option>
              </select>
              <input
                type="tel"
                value={emiPhone}
                onChange={(e) => setEmiPhone(e.target.value)}
                placeholder="Your Phone Number"
                className="rounded-lg border border-white/15 bg-[#12121B] px-3 py-2.5 text-xs text-[#FAF6EE] placeholder:text-[#7E7870]"
              />
            </div>
            <textarea
              rows={2}
              value={emiMessage}
              onChange={(e) => setEmiMessage(e.target.value)}
              placeholder="Optional: Tell us your tentative event month or services you want to finance..."
              className="w-full rounded-lg border border-white/15 bg-[#12121B] px-3 py-2.5 text-xs text-[#FAF6EE] placeholder:text-[#7E7870]"
            />
            {emiFeedback && (
              <p className={`text-xs ${emiFeedback.isError ? 'text-amber-300' : 'text-emerald-300'}`}>
                {emiFeedback.text}
              </p>
            )}
            <button
              type="submit"
              disabled={emiBusy}
              className="w-full min-h-[42px] rounded-xl bg-[#C6A64F] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#050507] hover:bg-[#E7CA85] transition cursor-pointer disabled:opacity-50"
            >
              {emiBusy ? 'Submitting Inquiry...' : 'EXPLORE EASY EMI OPTIONS'}
            </button>
          </form>
        </div>
      </section>

      {/* SECTION 10 — OFFICIAL MADHYAMGRAM OFFICE LOCATION & VISIT APPOINTMENT */}
      <section id="section-office-location" className="border-y border-[#C6A64F]/25 bg-[#08080D] py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 grid lg:grid-cols-12 gap-8 items-start">
          {/* Left: Verified Official Office Address & Call Only Contact */}
          <div className="lg:col-span-5 space-y-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
              PHYSICAL OFFICE VERIFICATION CENTER
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#FAF6EE]">
              {copy.officeHeadline}
            </h2>
            <p className="text-sm text-[#CFC7B9] leading-relaxed">{copy.officeSub}</p>

            {/* Exact Official Address Card */}
            <div className="rounded-2xl border border-[#C6A64F]/45 bg-[#0E0E16] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-[#E7CA85] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold tracking-wide text-[#FAF6EE]">{office.name}</div>
                  <p className="text-sm text-[#FAF6EE] leading-relaxed">{office.address}</p>
                  <p className="text-xs font-semibold text-[#E7CA85]">
                    Landmark: {office.landmark}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={office.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackOfficeDirectionsClick({ source: 'office_location_section' })}
                  className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#38BDF8] px-4 py-2.5 text-xs font-bold text-[#050507] hover:brightness-110 transition"
                >
                  <Compass className="h-4 w-4" />
                  <span>Get Directions (Google Maps)</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>

            {/* Call Only Contact Card (Strict: Never Converted to WhatsApp) */}
            <div className="rounded-2xl border border-[#8D101B]/60 bg-gradient-to-r from-[#23090F] to-[#110C12] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E7CA85]">
                  {office.contactLabel}
                </span>
                <span className="text-[11px] text-[#CFC7B9]">{OFFICIAL_STARVNT_OFFICE.websiteDisplay}</span>
              </div>
              <div className="font-mono text-2xl sm:text-3xl font-bold text-[#FAF6EE]">
                {office.contactPhone}
              </div>
              <a
                href={OFFICIAL_STARVNT_OFFICE.phoneHref}
                onClick={() => trackCallButtonClicked({ context: 'office_location_card' })}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#8D101B] to-[#B91C1C] border border-[#E7CA85]/60 px-5 py-3 text-xs font-bold uppercase tracking-widest text-[#FAF6EE] hover:brightness-110 transition"
              >
                <Phone className="h-4 w-4" />
                <span>CALL NOW — BOOK YOUR SLOT</span>
              </a>
            </div>

            {myVisits.length > 0 && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  Your Office Visit Requests ({myVisits.length})
                </div>
                {myVisits.slice(0, 2).map((v) => (
                  <div key={v.id} className="text-xs text-[#D6CFC3] flex items-center justify-between gap-2">
                    <span>
                      {v.preferredVisitDate} · {v.preferredTimeSlot}
                    </span>
                    <span className="font-mono text-[11px] text-[#E7CA85]">{v.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right: Lightweight Office Visit Appointment Form */}
          <form
            onSubmit={(e) => void handleOfficeVisitSubmit(e)}
            className="lg:col-span-7 rounded-2xl border border-[#C6A64F]/35 bg-[#0D0D14] p-6 sm:p-8 space-y-4"
          >
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                <Calendar className="h-4 w-4" />
                <span>PLAN MY OFFICE VISIT</span>
              </div>
              <h3 className="font-display text-2xl font-semibold text-[#FAF6EE]">
                Request Your Madhyamgram Office Slot
              </h3>
              <p className="text-xs text-[#BDB5AA]">
                No business details needed. Our team will contact you to confirm availability at 448, Michael Nagar, Madhyamgram.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={visitName}
                  onChange={(e) => setVisitName(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Contact Number *
                </label>
                <input
                  type="tel"
                  required
                  value={visitPhone}
                  onChange={(e) => setVisitPhone(e.target.value)}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Event Category *
                </label>
                <select
                  value={visitEventCategory}
                  onChange={(e) => setVisitEventCategory(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                >
                  <option value="Wedding">Wedding</option>
                  <option value="Birthday">Birthday</option>
                  <option value="Anniversary">Anniversary</option>
                  <option value="Corporate Event">Corporate Event</option>
                  <option value="Social / Cultural Event">Social / Cultural Event</option>
                  <option value="Other Celebration">Other Celebration</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Preferred Visit Date *
                </label>
                <input
                  type="date"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                />
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Preferred Time *
                </label>
                <select
                  value={visitTimeSlot}
                  onChange={(e) => setVisitTimeSlot(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                >
                  <option value="11:00 AM – 01:00 PM">11:00 AM – 01:00 PM</option>
                  <option value="01:00 PM – 03:00 PM">01:00 PM – 03:00 PM</option>
                  <option value="03:00 PM – 05:00 PM">03:00 PM – 05:00 PM</option>
                  <option value="05:00 PM – 07:00 PM">05:00 PM – 07:00 PM</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                  Tentative Event Date (Optional)
                </label>
                <input
                  type="date"
                  value={visitEventDate}
                  onChange={(e) => setVisitEventDate(e.target.value)}
                  className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-wider text-[#BDB5AA] mb-1">
                Optional Message
              </label>
              <textarea
                rows={2}
                value={visitNotes}
                onChange={(e) => setVisitNotes(e.target.value)}
                placeholder="Share any questions about wedding packages, photography, decor, or honeymoon offers..."
                className="w-full rounded-lg border border-white/15 bg-[#14141F] px-3.5 py-2.5 text-sm text-[#FAF6EE]"
              />
            </div>

            {visitFeedback && (
              <div
                role="status"
                className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                  visitFeedback.isError
                    ? 'border-red-400/50 bg-red-950/40 text-red-200'
                    : 'border-emerald-400/40 bg-emerald-950/40 text-emerald-200'
                }`}
              >
                {visitFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={visitBusy}
                className="flex-1 min-h-[46px] rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-6 py-3 text-sm font-bold text-[#050507] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
              >
                {visitBusy ? 'Submitting Request...' : 'REQUEST MY OFFICE VISIT'}
              </button>
              <button
                type="button"
                onClick={() => handleContinueFree('office_visit_skip', true)}
                className="min-h-[46px] rounded-xl border border-white/20 px-4 py-2.5 text-xs font-semibold text-[#CFC7B9] hover:text-[#FAF6EE] cursor-pointer"
              >
                Skip to Free Invitation
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* SCREEN 19 — AURA+ CELEBRATION CONCIERGE (Golden Orb + Subtle Cosmic Violet Accent + 9 Quick Actions) */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10 py-12">
        <div className="rounded-2xl border border-[#7251B5]/45 bg-gradient-to-r from-[#0F0C1A] via-[#0B0A13] to-[#120F0B] p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E7CA85]/70 bg-gradient-to-br from-[#C6A64F]/30 via-[#7251B5]/35 to-[#0A0A10] text-[#E7CA85] shadow-lg shadow-[#7251B5]/20">
                <Bot className="h-5 w-5" />
              </span>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#E7CA85]">
                  AURA+ CELEBRATION CONCIERGE
                </div>
                <p className="text-sm text-[#FAF6EE]">
                  Ask anything about verified Lucky Coupon terms, Digha/Puri/Darjeeling getaways, Madhyamgram office visits, or Easy EMI.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAuraOpen((v) => !v)}
              className="min-h-[40px] rounded-xl border border-[#7251B5]/60 bg-[#171226] px-4 py-2 text-xs font-semibold text-[#FAF6EE] hover:border-[#E7CA85]/70 hover:text-[#E7CA85] transition cursor-pointer"
            >
              {auraOpen ? 'Hide Concierge' : 'Ask Aura+ AI'}
            </button>
          </div>

          {auraOpen && (
            <div className="space-y-4 border-t border-white/10 pt-4">
              <div className="flex flex-wrap gap-2">
                {AURA_CONCIERGE_QUICK_ACTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (item.id === 'free_invite') {
                        handleContinueFree('aura_quick_action', false);
                      } else {
                        void sendAuraQuestion(item.prompt);
                      }
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs transition cursor-pointer ${
                      item.id === 'free_invite'
                        ? 'border-[#E7CA85]/55 bg-[#1B160E] font-semibold text-[#E7CA85] hover:bg-[#261F13]'
                        : 'border-[#7251B5]/40 bg-[#141122] text-[#E5DEC9] hover:border-[#E7CA85]/55 hover:text-[#FAF6EE]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2.5 rounded-xl border border-white/10 bg-[#06060B] p-4">
                {auraMessages.map((m, idx) => (
                  <div
                    key={idx}
                    className={`text-xs leading-relaxed p-3 rounded-lg ${
                      m.role === 'assistant'
                        ? 'bg-[#12101D] text-[#EDE7DB] border border-[#7251B5]/30'
                        : 'bg-[#1B1712] text-[#FAF6EE] border border-[#C6A64F]/35 ml-8'
                    }`}
                  >
                    {m.text}
                  </div>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendAuraQuestion(auraInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={auraInput}
                  onChange={(e) => setAuraInput(e.target.value)}
                  placeholder="Ask Aura+ about office directions, coupon rules, Easy EMI, or honeymoon getaways..."
                  className="flex-1 rounded-xl border border-white/15 bg-[#10101A] px-4 py-2.5 text-xs text-[#FAF6EE]"
                />
                <button
                  type="submit"
                  disabled={auraBusy}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C6A64F] to-[#E7CA85] px-4 py-2 text-xs font-bold text-[#050507] cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{auraBusy ? '...' : 'Send'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 12 — GRAND FINALE */}
      <section className="border-t border-[#C6A64F]/25 bg-gradient-to-b from-[#08070B] via-[#0A0810] to-[#050507] py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center space-y-6">
          <img
            src={OFFICIAL_STARVNT_OFFICE.logoSrc}
            alt="StarVnt Entertainment"
            className="h-14 w-14 rounded-xl object-cover border border-[#C6A64F]/50 mx-auto"
          />
          <div className="space-y-2">
            <h2 className="font-display text-4xl sm:text-5xl font-semibold text-[#FAF6EE]">
              {copy.finaleHeadline}
            </h2>
            <p className="font-display text-2xl sm:text-3xl italic text-[#E7CA85]">
              {copy.finaleSub}
            </p>
            <p className="text-xs sm:text-sm text-[#CFC7B9] max-w-2xl mx-auto">
              Your digital invitation is free. Discover additional celebration rewards from STARVNT Entertainment.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => scrollToSection('section-choose-coupon')}
              className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-6 py-3 text-xs sm:text-sm font-bold text-[#050507] cursor-pointer"
            >
              CLAIM MY LUCKY COUPON
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('section-office-location')}
              className="min-h-[48px] rounded-xl border border-[#8D101B] bg-[#4E1122] px-6 py-3 text-xs sm:text-sm font-bold text-[#FAF6EE] hover:bg-[#69152D] cursor-pointer"
            >
              BOOK YOUR SLOT NOW
            </button>
            <button
              type="button"
              onClick={() => handleContinueFree('finale_free_invite')}
              className="min-h-[48px] rounded-xl border border-[#FAF6EE]/35 px-6 py-3 text-xs sm:text-sm font-semibold text-[#FAF6EE] hover:border-[#E7CA85] hover:text-[#E7CA85] cursor-pointer"
            >
              CREATE MY FREE INVITATION
            </button>
          </div>

          <div className="pt-4 space-y-2 text-xs text-[#BDB5AA]">
            <div className="font-bold tracking-[0.2em] uppercase text-[#E7CA85]">
              {copy.finalCampaignLine}
            </div>
            <div className="font-semibold text-[#FAF6EE]">STARVNT — Every Event. One Solution.</div>
            <p>
              <strong>{office.name}</strong> · {office.address} ({office.landmark}) ·{' '}
              <a
                href={OFFICIAL_STARVNT_OFFICE.phoneHref}
                onClick={() => trackCallButtonClicked({ context: 'finale_footer' })}
                className="text-[#E7CA85] underline"
              >
                {office.contactLabel}: {office.contactPhone}
              </a>
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-[#9A9286]">
              <span>Weddings | Corporate Events | Cultural Events | MICE | Virtual Events</span>
              <span>•</span>
              <button type="button" onClick={onOpenTerms} className="underline text-[#E7CA85] cursor-pointer">
                Terms &amp; Conditions
              </button>
              <span>•</span>
              <button type="button" onClick={onOpenWallet} className="underline text-[#E7CA85] cursor-pointer">
                My Coupon Wallet
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Mobile-First Compact Bottom Conversion Bar (strictly <= 10% viewport height) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#C6A64F]/35 bg-[#050507]/96 px-3 py-2 flex items-center gap-2">
        <button
          type="button"
          onClick={() => scrollToSection('section-choose-coupon')}
          className="flex-1 min-h-[40px] rounded-lg bg-gradient-to-r from-[#C6A64F] to-[#E7CA85] px-3 py-1.5 text-[11px] font-bold text-[#050507]"
        >
          CLAIM COUPON
        </button>
        <button
          type="button"
          onClick={() => handleContinueFree('mobile_sticky_free_invite', false)}
          className="flex-1 min-h-[40px] rounded-lg border border-[#FAF6EE]/35 bg-[#12121B] px-3 py-1.5 text-[11px] font-semibold text-[#FAF6EE]"
        >
          FREE INVITATION
        </button>
      </div>

      {/* Expandable Offer Detail Glass Modal + Direct Inquiry Form */}
      {detailOffer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="offer-detail-modal-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 p-0 sm:p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-[#C6A64F]/45 bg-[#0C0B12] text-[#FAF6EE] shadow-2xl">
            <div className="relative h-48 sm:h-56 overflow-hidden">
              <img
                src={detailOffer.imageUrl}
                alt={detailOffer.title}
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0C0B12] via-[#0C0B12]/40 to-black/30" />
              <button
                type="button"
                onClick={() => setDetailOffer(null)}
                aria-label="Close offer details"
                className="absolute top-3 right-3 rounded-lg bg-black/70 p-2 text-[#FAF6EE] hover:bg-black cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
              <div className="absolute bottom-4 left-5 right-5">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#E7CA85]">
                  {detailOffer.badgeText}
                </span>
                <h3 id="offer-detail-modal-title" className="font-display text-2xl sm:text-3xl font-semibold">
                  {detailOffer.title}
                </h3>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <p className="text-sm text-[#E5DEC9]">{detailOffer.discountSummary}</p>

              {detailOffer.destinations.length > 0 && (
                <div className="rounded-xl border border-[#38BDF8]/35 bg-[#0B1525] p-3.5 text-xs text-[#BAE6FD]">
                  <strong>Eligible Campaign Destinations:</strong> {detailOffer.destinations.join(' · ')}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#E7CA85]">
                  Approved Eligibility &amp; Campaign Terms
                </div>
                <p className="text-xs text-[#CFC7B9] leading-relaxed">{detailOffer.eligibilityNotes}</p>
                <ul className="space-y-1.5 text-xs text-[#CFC7B9]">
                  {detailOffer.termsBullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <FileText className="h-3.5 w-3.5 text-[#C6A64F] shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <form
                onSubmit={(e) => void handleOfferInquirySubmit(e, detailOffer)}
                className="rounded-xl border border-white/12 bg-[#12121B] p-4 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-[#FAF6EE]">
                  Request Consultation for This Offer
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <input
                    type="tel"
                    value={inquiryPhone}
                    onChange={(e) => setInquiryPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="rounded-lg border border-white/15 bg-[#0A0A10] px-3 py-2 text-xs text-[#FAF6EE]"
                  />
                  <input
                    type="date"
                    value={inquiryEventDate}
                    onChange={(e) => setInquiryEventDate(e.target.value)}
                    className="rounded-lg border border-white/15 bg-[#0A0A10] px-3 py-2 text-xs text-[#FAF6EE]"
                  />
                </div>
                <textarea
                  rows={2}
                  required
                  value={inquiryMessage}
                  onChange={(e) => setInquiryMessage(e.target.value)}
                  placeholder="Tell us about your event date, expected guest count, or questions..."
                  className="w-full rounded-lg border border-white/15 bg-[#0A0A10] px-3 py-2 text-xs text-[#FAF6EE]"
                />
                <label className="flex items-start gap-2 text-[11px] text-[#BDB5AA] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inquiryMarketingConsent}
                    onChange={(e) => setInquiryMarketingConsent(e.target.checked)}
                    className="mt-0.5 accent-[#C6A64F]"
                  />
                  <span>Optional: Keep me informed about seasonal STARVNT Entertainment offers.</span>
                </label>

                {inquiryFeedback && (
                  <p className={`text-xs ${inquiryFeedback.isError ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {inquiryFeedback.text}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={inquiryBusy}
                    className="flex-1 min-h-[40px] rounded-lg bg-[#C6A64F] px-4 py-2 text-xs font-bold text-[#050507] hover:bg-[#E7CA85] cursor-pointer disabled:opacity-50"
                  >
                    {inquiryBusy ? 'Sending...' : 'Submit Offer Inquiry'}
                  </button>
                  {!myClaim && (
                    <button
                      type="button"
                      onClick={() => {
                        handleSelectCoupon(detailOffer);
                        setDetailOffer(null);
                        scrollToSection('section-choose-coupon');
                      }}
                      className="min-h-[40px] rounded-lg border border-[#E7CA85]/60 px-4 py-2 text-xs font-semibold text-[#E7CA85] cursor-pointer"
                    >
                      Select as My Lucky Coupon
                    </button>
                  )}
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
