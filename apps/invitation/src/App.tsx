import { appPath, stripAppPath } from './lib/appPath';
import { useEffect, useState } from 'react';
import { CalendarHeart, Sparkles, UserPlus } from 'lucide-react';
import { apiRequest, type AuthUser, type EventThemeDef } from './lib/api';
import { InviteHomeView } from './components/InviteHomeView';
import { TemplatesExplorerView } from './components/TemplatesExplorerView';
import { InviteWizardView } from './components/InviteWizardView';
import { AuraVoiceBuilderView } from './components/AuraVoiceBuilderView';
import { MyInvitationsView } from './components/MyInvitationsView';
import { ProfileServicesView } from './components/ProfileServicesView';
import { FreeCampaignShowcaseView } from './components/FreeCampaignShowcaseView';
import { LandingView } from './components/LandingView';
import { AuthView, type AuthViewMode } from './components/AuthView';
import { EventVerseDashboard } from './components/EventVerseDashboard';
import { EventStudioView } from './components/EventStudioView';
import { WeddingStudioView } from './components/WeddingStudioView';
import { VendorPortalView } from './components/VendorPortalView';
import { SuperAdminView } from './components/SuperAdminView';
import { PublicDiscoveryView, type PublicDiscoverySection } from './components/PublicDiscoveryView';
import { WelcomeRewardsView } from './components/rewards/WelcomeRewardsView';
import { MyCouponsWalletView } from './components/rewards/MyCouponsWalletView';
import { ApplyCouponSection } from './components/rewards/ApplyCouponSection';
import { GuestIntelligenceWorkspace } from './components/guest-intel/GuestIntelligenceWorkspace';
import { PublicGuestRsvpView } from './components/guest-intel/PublicGuestRsvpView';
import { ConsentBanner } from './components/ConsentBanner';
import {
  initializeAnalytics,
  trackInvitationStarted,
  trackPageView,
  trackViewContent,
} from './analytics/analytics';

type AppRoute =
  | 'home'
  | 'templates'
  | 'campaign'
  | 'create'
  | 'create-ai'
  | 'my-invitations'
  | 'profile'
  | 'platform'
  | 'auth'
  | 'studio'
  | 'wedding-studio'
  | 'vendor'
  | 'admin'
  | 'discover'
  | 'vendors'
  | 'vendor-detail'
  | 'about'
  | 'guides'
  | 'welcome-rewards'
  | 'rewards-office-visit'
  | 'rewards-apply-coupon'
  | 'rewards-wallet'
  | 'rewards-coupon-detail'
  | 'rewards-terms'
  | 'guest-intelligence'
  | 'public-guest-rsvp';

interface WizardLaunchState {
  key: number;
  categoryKey?: string;
  themeKey?: string;
  preferredLanguage?: 'en' | 'bn' | 'hi';
  step?: number;
  resumeDraft?: boolean;
  editEventId?: string | null;
}

type PendingPostAuthTarget =
  | { type: 'create'; opts?: Omit<WizardLaunchState, 'key'> }
  | { type: 'create-ai'; preferredLanguage?: 'en' | 'bn' | 'hi' }
  | { type: 'my-invitations' }
  | null;

const PENDING_TARGET_STORAGE_KEY = 'starvnt_pending_post_auth_v1';
const ALLOWED_LOCALES = new Set(['en', 'bn', 'hi']);

function sanitizePendingTarget(raw: unknown): PendingPostAuthTarget {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.type === 'my-invitations') return { type: 'my-invitations' };
  if (obj.type === 'create-ai') {
    const lang =
      typeof obj.preferredLanguage === 'string' && ALLOWED_LOCALES.has(obj.preferredLanguage)
        ? (obj.preferredLanguage as 'en' | 'bn' | 'hi')
        : undefined;
    return { type: 'create-ai', preferredLanguage: lang };
  }
  if (obj.type === 'create') {
    const optsRaw = obj.opts && typeof obj.opts === 'object' ? (obj.opts as Record<string, unknown>) : {};
    const opts: Omit<WizardLaunchState, 'key'> = {};
    if (typeof optsRaw.categoryKey === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(optsRaw.categoryKey)) {
      opts.categoryKey = optsRaw.categoryKey;
    }
    if (typeof optsRaw.themeKey === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(optsRaw.themeKey)) {
      opts.themeKey = optsRaw.themeKey;
    }
    if (typeof optsRaw.preferredLanguage === 'string' && ALLOWED_LOCALES.has(optsRaw.preferredLanguage)) {
      opts.preferredLanguage = optsRaw.preferredLanguage as 'en' | 'bn' | 'hi';
    }
    if (typeof optsRaw.step === 'number' && optsRaw.step >= 0 && optsRaw.step <= 8) {
      opts.step = optsRaw.step;
    }
    if (typeof optsRaw.resumeDraft === 'boolean') {
      opts.resumeDraft = optsRaw.resumeDraft;
    }
    return { type: 'create', opts };
  }
  return null;
}

function loadSavedPendingTarget(): PendingPostAuthTarget {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage?.getItem(PENDING_TARGET_STORAGE_KEY);
    if (!raw) return null;
    return sanitizePendingTarget(JSON.parse(raw));
  } catch {
    return null;
  }
}

function persistPendingTarget(target: PendingPostAuthTarget): void {
  if (typeof window === 'undefined') return;
  try {
    if (!target) {
      window.sessionStorage?.removeItem(PENDING_TARGET_STORAGE_KEY);
    } else {
      window.sessionStorage?.setItem(PENDING_TARGET_STORAGE_KEY, JSON.stringify(target));
    }
  } catch {
    // Ignore sessionStorage errors in restricted frames
  }
}

interface ParsedRoute {
  route: AppRoute;
  authMode: AuthViewMode;
  vendorSlug: string | null;
  couponId: string | null;
  guestIntelEventId: string | null;
  publicGuestSlug: string | null;
  publicGuestToken: string | null;
}

function makeParsedRoute(
  route: AppRoute,
  authMode: AuthViewMode = 'login',
  extras: Partial<Omit<ParsedRoute, 'route' | 'authMode'>> = {},
): ParsedRoute {
  return {
    route,
    authMode,
    vendorSlug: extras.vendorSlug ?? null,
    couponId: extras.couponId ?? null,
    guestIntelEventId: extras.guestIntelEventId ?? null,
    publicGuestSlug: extras.publicGuestSlug ?? null,
    publicGuestToken: extras.publicGuestToken ?? null,
  };
}

function parseRouteFromPath(pathname = window.location.pathname): ParsedRoute {
  const path = stripAppPath(pathname);
  const publicGuestMatch = path.match(/^\/i\/([^/]+)\/g\/([^/]+)\/?$/);
  if (publicGuestMatch) {
    return makeParsedRoute('public-guest-rsvp', 'login', {
      publicGuestSlug: decodeURIComponent(publicGuestMatch[1]),
      publicGuestToken: decodeURIComponent(publicGuestMatch[2]),
    });
  }
  const guestIntelMatch = path.match(/^\/dashboard\/events\/([^/]+)\/guest-intelligence\/?$/);
  if (guestIntelMatch) {
    return makeParsedRoute('guest-intelligence', 'login', {
      guestIntelEventId: decodeURIComponent(guestIntelMatch[1]),
    });
  }
  if (path === '/welcome-rewards' || path === '/rewards' || path === '/rewards/') {
    return makeParsedRoute('welcome-rewards');
  }
  if (path.startsWith('/rewards/office-visit')) {
    return makeParsedRoute('rewards-office-visit');
  }
  if (path.startsWith('/rewards/apply-coupon')) {
    return makeParsedRoute('rewards-apply-coupon');
  }
  if (path.startsWith('/rewards/my-coupons')) {
    return makeParsedRoute('rewards-wallet');
  }
  if (path.startsWith('/rewards/coupon/')) {
    const cid = decodeURIComponent(path.slice('/rewards/coupon/'.length).split('/')[0] || '').trim() || null;
    if (cid) return makeParsedRoute('rewards-coupon-detail', 'login', { couponId: cid });
  }
  if (path.startsWith('/rewards/terms')) {
    return makeParsedRoute('rewards-terms');
  }
  if (path.startsWith('/templates')) return makeParsedRoute('templates', 'register');
  if (path.startsWith('/campaign')) return makeParsedRoute('campaign', 'register');
  if (path.startsWith('/create/ai')) return makeParsedRoute('create-ai', 'register');
  if (path.startsWith('/create')) return makeParsedRoute('create', 'register');
  if (path.startsWith('/my-invitations')) return makeParsedRoute('my-invitations');
  if (path.startsWith('/profile')) return makeParsedRoute('profile');
  if (path.startsWith('/platform')) return makeParsedRoute('platform');
  if (path.startsWith('/studio/wedding')) return makeParsedRoute('wedding-studio');
  if (path.startsWith('/studio')) return makeParsedRoute('studio');
  if (path.startsWith('/vendor/') || path === '/vendor') return makeParsedRoute('vendor');
  if (path.startsWith('/vendors/')) {
    const slug = path.slice('/vendors/'.length).split('/')[0]?.trim() || null;
    if (slug) return makeParsedRoute('vendor-detail', 'login', { vendorSlug: slug });
  }
  if (path.startsWith('/vendors')) return makeParsedRoute('vendors');
  if (path.startsWith('/discover')) return makeParsedRoute('discover');
  if (path.startsWith('/about')) return makeParsedRoute('about');
  if (path.startsWith('/guides')) return makeParsedRoute('guides');
  if (path.startsWith('/admin')) return makeParsedRoute('admin');
  if (path.startsWith('/register-vendor')) return makeParsedRoute('auth', 'register-vendor');
  if (path.startsWith('/register')) return makeParsedRoute('auth', 'register');
  if (path.startsWith('/login') || path.startsWith('/auth')) return makeParsedRoute('auth', 'login');
  return makeParsedRoute('home', 'register');
}

export default function App() {
  const initial = parseRouteFromPath();
  const [route, setRoute] = useState<AppRoute>(initial.route);
  const [authMode, setAuthMode] = useState<AuthViewMode>(initial.authMode);
  const [vendorSlug, setVendorSlug] = useState<string | null>(initial.vendorSlug);
  const [couponId, setCouponId] = useState<string | null>(initial.couponId);
  const [guestIntelEventId, setGuestIntelEventId] = useState<string | null>(initial.guestIntelEventId);
  const [publicGuestSlug, setPublicGuestSlug] = useState<string | null>(initial.publicGuestSlug);
  const [publicGuestToken, setPublicGuestToken] = useState<string | null>(initial.publicGuestToken);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);

  // Remember where an unauthenticated visitor wanted to go before signing up / logging in
  // Persists strictly non-sensitive allowlisted internal target metadata across reloads.
  const [pendingTarget, setPendingTargetState] = useState<PendingPostAuthTarget>(() => loadSavedPendingTarget());
  const [justRegistered, setJustRegistered] = useState(false);

  function setPendingTarget(next: PendingPostAuthTarget) {
    setPendingTargetState(next);
    persistPendingTarget(next);
  }

  // Advanced Studio active event
  const [activeEventId, setActiveEventId] = useState<string | null>(null);

  // Simple STARVNT INVITE Wizard launch parameters
  const [wizardLaunch, setWizardLaunch] = useState<WizardLaunchState>({ key: 0 });

  function navigate(
    nextRoute: AppRoute,
    path: string,
    nextAuthMode?: AuthViewMode,
    nextVendorSlug?: string | null,
    nextCouponId?: string | null,
    nextGuestIntelEventId?: string | null,
    nextPublicGuest?: { slug: string; token: string } | null,
  ) {
    if (nextAuthMode) setAuthMode(nextAuthMode);
    if (nextRoute !== 'studio') setActiveEventId(null);
    setVendorSlug(nextVendorSlug ?? null);
    setCouponId(nextCouponId ?? null);
    setGuestIntelEventId(nextGuestIntelEventId ?? null);
    setPublicGuestSlug(nextPublicGuest?.slug ?? null);
    setPublicGuestToken(nextPublicGuest?.token ?? null);
    setRoute(nextRoute);
    if (window.location.pathname !== appPath(path)) {
      window.history.pushState({}, '', appPath(path));
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }

  function navigateByPath(path: string) {
    if (path === '/') return navigate('home', '/');
    const guestIntelMatch = path.match(/^\/dashboard\/events\/([^/]+)\/guest-intelligence\/?$/);
    if (guestIntelMatch) {
      const evId = decodeURIComponent(guestIntelMatch[1]);
      return navigate(
        'guest-intelligence',
        `/dashboard/events/${encodeURIComponent(evId)}/guest-intelligence`,
        undefined,
        null,
        null,
        evId,
      );
    }
    const publicGuestMatch = path.match(/^\/i\/([^/]+)\/g\/([^/]+)\/?$/);
    if (publicGuestMatch) {
      const slug = decodeURIComponent(publicGuestMatch[1]);
      const gToken = decodeURIComponent(publicGuestMatch[2]);
      return navigate(
        'public-guest-rsvp',
        `/i/${encodeURIComponent(slug)}/g/${encodeURIComponent(gToken)}`,
        undefined,
        null,
        null,
        null,
        { slug, token: gToken },
      );
    }
    if (path === '/welcome-rewards' || path === '/rewards') return navigate('welcome-rewards', '/welcome-rewards');
    if (path === '/rewards/office-visit') return navigate('rewards-office-visit', '/rewards/office-visit');
    if (path === '/rewards/apply-coupon') return navigate('rewards-apply-coupon', '/rewards/apply-coupon');
    if (path === '/rewards/my-coupons') return navigate('rewards-wallet', '/rewards/my-coupons');
    if (path.startsWith('/rewards/coupon/')) {
      const cid = decodeURIComponent(path.slice('/rewards/coupon/'.length).split('/')[0] || '').trim();
      if (cid) return navigate('rewards-coupon-detail', `/rewards/coupon/${encodeURIComponent(cid)}`, undefined, null, cid);
    }
    if (path === '/rewards/terms') return navigate('rewards-terms', '/rewards/terms');
    if (path === '/templates') return navigate('templates', '/templates');
    if (path === '/campaign') return navigate('campaign', '/campaign');
    if (path === '/create') return launchWizard({ resumeDraft: true });
    if (path === '/create/ai') return launchAuraAi();
    if (path === '/my-invitations') return navigate('my-invitations', '/my-invitations');
    if (path === '/profile') return navigate('profile', '/profile');
    if (path === '/studio') return navigate('studio', '/studio');
    if (path === '/studio/wedding') return navigate('wedding-studio', '/studio/wedding');
    if (path === '/vendor') return navigate('vendor', '/vendor');
    if (path === '/admin') return navigate('admin', '/admin');
    if (path === '/discover') return navigate('discover', '/discover');
    if (path === '/vendors') return navigate('vendors', '/vendors');
    if (path === '/guides') return navigate('guides', '/guides');
    if (path === '/about') return navigate('about', '/about');
    if (path === '/login') return navigate('auth', '/login', 'login');
    if (path === '/register') return navigate('auth', '/register', 'register');
    if (path === '/register-vendor') return navigate('auth', '/register-vendor', 'register-vendor');
    navigate('home', '/');
  }

  useEffect(() => {
    initializeAnalytics();
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseRouteFromPath();
      setRoute(parsed.route);
      setAuthMode(parsed.authMode);
      setVendorSlug(parsed.vendorSlug);
      setCouponId(parsed.couponId);
      setGuestIntelEventId(parsed.guestIntelEventId);
      setPublicGuestSlug(parsed.publicGuestSlug);
      setPublicGuestToken(parsed.publicGuestToken);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Track initial load, SPA route changes, and browser back/forward transitions cleanly
  useEffect(() => {
    const currentPath = `${window.location.pathname}${window.location.search}`;
    trackPageView({ path: currentPath, routeName: route });

    if (route === 'templates') {
      trackViewContent({
        content_name: 'Invitation Templates Gallery',
        content_category: 'templates',
        content_type: 'template_catalog',
      });
    } else if (route === 'vendors') {
      trackViewContent({
        content_name: 'Verified Event Vendors Directory',
        content_category: 'vendors',
        content_type: 'vendor_directory',
      });
    } else if (route === 'vendor-detail' && vendorSlug) {
      trackViewContent({
        content_name: `Vendor Profile: ${vendorSlug}`,
        content_category: 'vendor_profile',
        content_type: 'vendor',
        content_id: vendorSlug,
      });
    } else if (route === 'discover') {
      trackViewContent({
        content_name: 'Discover Public Events',
        content_category: 'discover',
        content_type: 'event_directory',
      });
    } else if (route === 'guides') {
      trackViewContent({
        content_name: 'Event Planning Guides',
        content_category: 'guides',
        content_type: 'editorial_guide',
      });
    } else if (route === 'campaign') {
      trackViewContent({
        content_name: '100% Free Invitation Campaign Showcase',
        content_category: 'campaign',
        content_type: 'landing_page',
      });
    }
  }, [route, vendorSlug]);

  // Track real invitation creation starts once authenticated user enters builder
  useEffect(() => {
    if (!user) return;
    if (route === 'create') {
      trackInvitationStarted({
        builder_mode: 'guided_wizard',
        event_category: wizardLaunch.categoryKey,
        theme_key: wizardLaunch.themeKey,
        locale: wizardLaunch.preferredLanguage,
      });
    } else if (route === 'create-ai') {
      trackInvitationStarted({
        builder_mode: 'aura_ai',
      });
    }
  }, [route, user, wizardLaunch.key]);

  useEffect(() => {
    let mounted = true;
    apiRequest<{ user: AuthUser | null }>('/api/auth/me').then((res) => {
      if (!mounted) return;
      if (res.ok && res.data?.user) {
        setUser(res.data.user);
      }
      setSessionChecked(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  function openWizardDirectly(opts?: Omit<WizardLaunchState, 'key'>) {
    setWizardLaunch((prev) => ({
      key: prev.key + 1,
      categoryKey: opts?.categoryKey,
      themeKey: opts?.themeKey,
      preferredLanguage: opts?.preferredLanguage,
      step: opts?.step,
      resumeDraft: opts?.resumeDraft,
      editEventId: opts?.editEventId ?? null,
    }));
    navigate('create', '/create');
  }

  // Mandatory Authentication Policy: require free account sign-up or login before entering builder
  function launchWizard(opts?: Omit<WizardLaunchState, 'key'>) {
    if (!user) {
      setPendingTarget({ type: 'create', opts });
      navigate('auth', '/register', 'register');
      return;
    }
    openWizardDirectly(opts);
  }

  function launchAuraAi(opts?: { preferredLanguage?: 'en' | 'bn' | 'hi' }) {
    if (!user) {
      setPendingTarget({ type: 'create-ai', preferredLanguage: opts?.preferredLanguage });
      navigate('auth', '/register', 'register');
      return;
    }
    navigate('create-ai', '/create/ai');
  }

  function continueAfterWelcomeRewards() {
    setUser((prev) => (prev ? { ...prev, welcomeRewardsSeenAt: prev.welcomeRewardsSeenAt || new Date().toISOString() } : prev));
    const pending = pendingTarget;
    setPendingTarget(null);
    if (pending?.type === 'create') {
      openWizardDirectly(pending.opts);
    } else if (pending?.type === 'create-ai') {
      navigate('create-ai', '/create/ai');
    } else if (pending?.type === 'my-invitations') {
      navigate('my-invitations', '/my-invitations');
    } else {
      openWizardDirectly({ resumeDraft: true });
    }
  }

  function handleAuthenticated(nextUser: AuthUser, nextToken: string, opts?: { isNewSignup?: boolean }) {
    setUser(nextUser);
    setToken(nextToken);

    // One-time post-signup Welcome Rewards 5.0 experience for newly registered customer accounts.
    // Preserves pendingTarget so skipping/continuing goes directly to their free invitation builder.
    if (opts?.isNewSignup && nextUser.role === 'CLIENT' && !nextUser.welcomeRewardsSeenAt) {
      if (!pendingTarget) {
        if (route === 'create') {
          setPendingTarget({ type: 'create', opts: { ...wizardLaunch } });
        } else if (route === 'create-ai') {
          setPendingTarget({ type: 'create-ai' });
        }
      }
      setJustRegistered(true);
      navigate('welcome-rewards', '/welcome-rewards');
      return;
    }

    setJustRegistered(false);
    const pending = pendingTarget;
    setPendingTarget(null);

    if (nextUser.role === 'SUPER_ADMIN' && !pending) {
      navigate('admin', '/admin');
      return;
    }
    if (nextUser.role === 'VENDOR' && !pending) {
      navigate('vendor', '/vendor');
      return;
    }

    if (pending?.type === 'create') {
      openWizardDirectly(pending.opts);
    } else if (pending?.type === 'create-ai') {
      navigate('create-ai', '/create/ai');
    } else if (
      route === 'welcome-rewards' ||
      route === 'rewards-office-visit' ||
      route === 'rewards-apply-coupon' ||
      route === 'rewards-wallet' ||
      route === 'rewards-coupon-detail' ||
      route === 'rewards-terms' ||
      route === 'guest-intelligence'
    ) {
      // Stay on requested authenticated route now that user is signed in
      return;
    } else if (route === 'create') {
      openWizardDirectly(wizardLaunch);
    } else if (route === 'create-ai') {
      navigate('create-ai', '/create/ai');
    } else {
      navigate('my-invitations', '/my-invitations');
    }
  }

  function handleInlineWizardAuthenticated(nextUser: AuthUser, nextToken: string) {
    setUser(nextUser);
    setToken(nextToken);
  }

  async function handleLogout() {
    await apiRequest('/api/auth/logout', { method: 'POST', token });
    setUser(null);
    setToken(null);
    setActiveEventId(null);
    setPendingTarget(null);
    navigate('home', '/');
  }

  function handleAccountDeleted() {
    setUser(null);
    setToken(null);
    setActiveEventId(null);
    setPendingTarget(null);
    navigate('home', '/');
  }

  const isHomeCinematic = route === 'home';

  const isInviteSurface =
    route === 'templates' ||
    route === 'create' ||
    route === 'create-ai' ||
    route === 'my-invitations' ||
    route === 'profile';

  const isDarkHeroHeader =
    route === 'campaign' ||
    isHomeCinematic ||
    route === 'welcome-rewards' ||
    route === 'rewards-office-visit' ||
    route === 'rewards-apply-coupon' ||
    route === 'rewards-wallet' ||
    route === 'rewards-coupon-detail' ||
    route === 'rewards-terms' ||
    route === 'guest-intelligence' ||
    route === 'public-guest-rsvp';

  const isGuestRsvpSurface = route === 'public-guest-rsvp';

  const scrollToHomeSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      data-dashboard-theme={isInviteSurface ? 'light' : 'dark'}
      className={`min-h-screen transition-colors ${
        isDarkHeroHeader
          ? 'bg-[#050507] text-[#FAF6EE]'
          : isInviteSurface
            ? 'bg-[#FAF6EE] text-[#181512]'
            : 'bg-[var(--sv-bg)] text-[var(--sv-ink)]'
      }`}
    >
      {/* Clean 3-Zone Top Navigation Bar (hidden on personalized public guest RSVP microsite) */}
      {!isGuestRsvpSurface && (
      <header
        className={`${isHomeCinematic ? 'fixed inset-x-0 top-0' : 'sticky top-0'} z-40 h-16 border-b ${
          isHomeCinematic
            ? 'border-[#C6A64F]/20 bg-[#050507]/88 text-[#FAF6EE]'
            : isDarkHeroHeader
              ? 'border-[#C6A64F]/25 bg-[#0A0A0F]/95 text-[#FAF6EE]'
              : isInviteSurface
                ? 'border-[#E6DCCB] bg-[#FAF6EE]/95 text-[#181512]'
                : 'border-[var(--sv-border)] bg-[var(--sv-bg)]/95 text-[var(--sv-ink)]'
        }`}
      >
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-10">
          {/* Zone 1: Clean Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('home', '/')}
            className="flex items-center gap-2.5 text-left shrink-0 cursor-pointer whitespace-nowrap"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0A0A0F] border border-[#C6A64F]/45 text-[#E7CA85]">
              <Sparkles className="h-4 w-4" />
            </span>
            <span className="font-display text-xl font-semibold tracking-wide whitespace-nowrap">
              STARVNT <span className="text-[#E7CA85]">INVITE</span>
            </span>
          </button>

          {/* Zone 2: Concise Single-Line Navigation Links */}
          {isHomeCinematic ? (
            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
              <button
                type="button"
                onClick={() => navigate('templates', '/templates')}
                className="text-[#D2C9BA] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Designs
              </button>
              <button
                type="button"
                onClick={() => scrollToHomeSection('screen-05-how-it-works')}
                className="text-[#D2C9BA] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                How It Works
              </button>
              <button
                type="button"
                onClick={() => launchAuraAi()}
                className="text-[#D2C9BA] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Aura+ AI
              </button>
              {user ? (
                <button
                  type="button"
                  onClick={() => navigate('my-invitations', '/my-invitations')}
                  className="text-[#D2C9BA] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  My Invitations
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navigate('auth', '/login', 'login')}
                  className="text-[#D2C9BA] hover:text-[#FAF6EE] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Login
                </button>
              )}
            </nav>
          ) : (
            <nav aria-label="Primary Navigation" className="hidden md:flex items-center gap-6 text-sm font-medium">
              {[
                { id: 'home' as const, label: 'Home', path: '/' },
                { id: 'templates' as const, label: 'Templates', path: '/templates' },
                { id: 'create' as const, label: 'Create', path: '/create' },
                { id: 'my-invitations' as const, label: 'My Invitations', path: '/my-invitations' },
                { id: 'profile' as const, label: 'Profile', path: '/profile' },
              ].map((link) => {
                const active =
                  route === link.id || (link.id === 'create' && route === 'create-ai');
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() =>
                      link.id === 'create' ? launchWizard({ resumeDraft: true }) : navigate(link.id, link.path)
                    }
                    className={`whitespace-nowrap transition cursor-pointer shrink-0 ${
                      active
                        ? isDarkHeroHeader || !isInviteSurface
                          ? 'text-[#C6A64F] font-semibold border-b-2 border-[#C6A64F] py-1'
                          : 'text-[#0A0A0F] font-semibold border-b-2 border-[#C6A64F] py-1'
                        : isDarkHeroHeader || !isInviteSurface
                          ? 'text-[#BDB5AA] hover:text-[#FAF6EE]'
                          : 'text-[#5E564D] hover:text-[#181512]'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => launchWizard()}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0 ${
                isHomeCinematic
                  ? 'border border-[#C6A64F]/65 bg-[#0A0A10] text-[#E7CA85] hover:bg-[#C6A64F] hover:text-[#050507]'
                  : 'bg-[#0A0A0F] border border-[#C6A64F]/40 text-[#FAF6EE] hover:bg-[#1E1D28]'
              }`}
            >
              {user ? (
                <CalendarHeart className="w-4 h-4 shrink-0" />
              ) : (
                <UserPlus className="w-4 h-4 shrink-0" />
              )}
              <span>{user ? 'Create Free' : 'Sign Up Free'}</span>
            </button>
          </div>
        </div>
      </header>
      )}

      {/* Mobile Compact Navigation Bar (Shown on internal routes; omitted on home, create, guest-intelligence & public RSVP) */}
      {route !== 'create' && !isHomeCinematic && !isGuestRsvpSurface && route !== 'guest-intelligence' && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden sticky top-16 z-30 border-b border-[#E6DCCB] bg-white/95 px-2 py-1.5 flex items-center justify-around gap-1 overflow-x-auto"
        >
          {[
            { id: 'home' as const, label: 'Home', path: '/' },
            { id: 'templates' as const, label: 'Templates', path: '/templates' },
            { id: 'create' as const, label: 'Create', path: '/create' },
            { id: 'my-invitations' as const, label: 'Invites', path: '/my-invitations' },
            { id: 'profile' as const, label: 'Profile', path: '/profile' },
          ].map((item) => {
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  item.id === 'create' ? launchWizard({ resumeDraft: true }) : navigate(item.id, item.path)
                }
                className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  active ? 'bg-[#0A0A0F] text-[#FAF6EE]' : 'text-[#5E564D]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}

      {/* Main Content */}
      <main>
        {route === 'home' && (
          <InviteHomeView
            user={user}
            onStartCreate={(opts) =>
              launchWizard({
                categoryKey: opts?.categoryKey,
                themeKey: opts?.themeKey,
                preferredLanguage: opts?.preferredLanguage,
                resumeDraft: opts?.resumeDraft,
              })
            }
            onStartAuraAi={(opts) => launchAuraAi({ preferredLanguage: opts?.preferredLanguage })}
            onOpenTemplates={() => navigate('templates', '/templates')}
            onOpenMyInvitations={() => navigate('my-invitations', '/my-invitations')}
            onSignUpFree={(opts) => {
              setPendingTarget({
                type: 'create',
                opts: {
                  categoryKey: opts?.categoryKey,
                  preferredLanguage: opts?.preferredLanguage,
                },
              });
              navigate('auth', '/register', 'register');
            }}
            onNavigate={navigateByPath}
          />
        )}

        {route === 'campaign' && (
          <FreeCampaignShowcaseView
            user={user}
            onStartSignUp={() => {
              setPendingTarget({ type: 'create' });
              navigate('auth', '/register', 'register');
            }}
            onStartCreate={() => launchWizard()}
          />
        )}

        {route === 'templates' && (
          <TemplatesExplorerView
            isAuthenticated={Boolean(user)}
            onSelectTheme={(themeKey: string, family: EventThemeDef['family']) => {
              const defaultCat =
                family === 'WEDDING'
                  ? 'wedding'
                  : family === 'BIRTHDAY'
                    ? 'birthday'
                    : family === 'ANNIVERSARY'
                      ? 'anniversary'
                      : family === 'CORPORATE'
                        ? 'corporate-event'
                        : family === 'ENTERTAINMENT'
                          ? 'music-concert'
                          : 'custom-event';
              launchWizard({ categoryKey: defaultCat, themeKey, step: 2 });
            }}
          />
        )}

        {/* Mandatory Authentication Policy: Invitation Builder requires an authenticated free account */}
        {route === 'create' &&
          (user ? (
            <InviteWizardView
              key={wizardLaunch.key}
              user={user}
              token={token}
              initialCategoryKey={wizardLaunch.categoryKey}
              initialThemeKey={wizardLaunch.themeKey}
              initialStep={wizardLaunch.step}
              resumeLocalDraft={wizardLaunch.resumeDraft}
              editEventId={wizardLaunch.editEventId}
              onAuthenticated={handleInlineWizardAuthenticated}
              onOpenAuraAi={() => launchAuraAi()}
              onOpenMyInvitations={() => navigate('my-invitations', '/my-invitations')}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="register"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#6B6258]">
              Verifying your STARVNT account...
            </div>
          ))}

        {/* Mandatory Authentication Policy: Aura+ AI Creation Tools require an authenticated free account */}
        {route === 'create-ai' &&
          (user ? (
            <AuraVoiceBuilderView
              token={token}
              onOpenWizard={(step) => openWizardDirectly({ resumeDraft: true, step: step || 6 })}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="register"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#6B6258]">
              Verifying your STARVNT account...
            </div>
          ))}

        {route === 'my-invitations' && (
          <MyInvitationsView
            user={user}
            token={token}
            onCreateNew={() => launchWizard()}
            onCreateWithAi={() => launchAuraAi()}
            onEditSimple={(id) => launchWizard({ editEventId: id, step: 2 })}
            onOpenAdvancedStudio={(id) => {
              setActiveEventId(id);
              navigate('studio', '/studio');
            }}
            onOpenGuestIntelligence={(id) =>
              navigateByPath(`/dashboard/events/${encodeURIComponent(id)}/guest-intelligence`)
            }
            onRequestSignIn={() => navigate('auth', '/login', 'login')}
            onRequestSignUp={() => {
              setPendingTarget({ type: 'create' });
              navigate('auth', '/register', 'register');
            }}
          />
        )}

        {route === 'profile' && (
          <ProfileServicesView
            user={user}
            onNavigate={navigateByPath}
            onSignOut={() => void handleLogout()}
          />
        )}

        {/* STARVNT Welcome Rewards & Physical Office Lucky Coupon Routes (Authenticated) */}
        {(route === 'welcome-rewards' || route === 'rewards-office-visit') &&
          (user ? (
            <WelcomeRewardsView
              user={user}
              token={token}
              justRegistered={justRegistered}
              onRegistrationRevealDone={() => setJustRegistered(false)}
              preferredCategory={
                pendingTarget?.type === 'create'
                  ? pendingTarget.opts?.categoryKey ?? wizardLaunch.categoryKey ?? null
                  : wizardLaunch.categoryKey ?? null
              }
              preferredLanguage={
                pendingTarget?.type === 'create'
                  ? pendingTarget.opts?.preferredLanguage ?? wizardLaunch.preferredLanguage ?? null
                  : pendingTarget?.type === 'create-ai'
                    ? pendingTarget.preferredLanguage ?? null
                    : wizardLaunch.preferredLanguage ?? null
              }
              initialSection={route === 'rewards-office-visit' ? 'office-visit' : 'top'}
              onContinueToFreeInvitation={continueAfterWelcomeRewards}
              onOpenWallet={() => navigate('rewards-wallet', '/rewards/my-coupons')}
              onOpenTerms={() => navigate('rewards-terms', '/rewards/terms')}
              onNavigatePath={navigateByPath}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode={route === 'rewards-office-visit' ? 'login' : 'register'}
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#C7BCAE]">
              Loading your STARVNT Welcome Rewards...
            </div>
          ))}

        {route === 'rewards-apply-coupon' &&
          (user ? (
            <ApplyCouponSection
              standalone
              token={token}
              onClaimLuckyCouponClick={() => navigate('welcome-rewards', '/welcome-rewards')}
              onOpenWallet={() => navigate('rewards-wallet', '/rewards/my-coupons')}
              onBackToWelcome={() => navigate('welcome-rewards', '/welcome-rewards')}
              onContinueToFreeInvitation={continueAfterWelcomeRewards}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#C7BCAE]">
              Loading STARVNT Smart Coupon Application...
            </div>
          ))}

        {(route === 'rewards-wallet' || route === 'rewards-coupon-detail' || route === 'rewards-terms') &&
          (user ? (
            <MyCouponsWalletView
              mode={
                route === 'rewards-wallet'
                  ? 'wallet'
                  : route === 'rewards-coupon-detail'
                    ? 'detail'
                    : 'terms'
              }
              couponId={couponId}
              token={token}
              onBackToWelcome={() => navigate('welcome-rewards', '/welcome-rewards')}
              onOpenCouponDetail={(id) =>
                navigate('rewards-coupon-detail', `/rewards/coupon/${encodeURIComponent(id)}`, undefined, null, id)
              }
              onOpenTerms={() => navigate('rewards-terms', '/rewards/terms')}
              onOpenApplyCoupon={() => navigate('rewards-apply-coupon', '/rewards/apply-coupon')}
              onCreateFreeInvitation={continueAfterWelcomeRewards}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#C7BCAE]">
              Loading your STARVNT Coupon Wallet...
            </div>
          ))}

        {/* STARVNT Guest Intelligence 2.0 — Centralized Event Command Center (Authenticated) */}
        {route === 'guest-intelligence' &&
          (user && guestIntelEventId ? (
            <GuestIntelligenceWorkspace
              eventId={guestIntelEventId}
              token={token}
              onBack={() => navigate('my-invitations', '/my-invitations')}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[#C7BCAE]">
              Loading STARVNT Guest Intelligence...
            </div>
          ))}

        {/* Public Personalized Guest RSVP & Digital GuestPass QR Microsite (No Account Required) */}
        {route === 'public-guest-rsvp' && publicGuestSlug && publicGuestToken && (
          <PublicGuestRsvpView slug={publicGuestSlug} guestToken={publicGuestToken} />
        )}

        {/* Preserved Existing STARVNT EventVerse AI Ecosystem Routes */}
        {route === 'platform' && (
          <LandingView
            currentUserRole={user?.role || null}
            onNavigateAuth={(mode) =>
              navigate(
                'auth',
                mode === 'register' ? '/register' : mode === 'register-vendor' ? '/register-vendor' : '/login',
                mode
              )
            }
            onNavigateStudio={() => navigate('studio', '/studio')}
            onNavigateVendor={() => navigate('vendor', '/vendor')}
            onNavigateAdmin={() => navigate('admin', '/admin')}
          />
        )}

        {(route === 'discover' ||
          route === 'vendors' ||
          route === 'vendor-detail' ||
          route === 'about' ||
          route === 'guides') && (
          <PublicDiscoveryView
            section={route as PublicDiscoverySection}
            vendorSlug={vendorSlug}
            onNavigate={(nextSection, nextPath, slug) => navigate(nextSection, nextPath, undefined, slug ?? null)}
            onStartAuth={(mode) =>
              navigate(
                'auth',
                mode === 'register' ? '/register' : mode === 'register-vendor' ? '/register-vendor' : '/login',
                mode
              )
            }
          />
        )}

        {route === 'auth' && (
          <AuthView
            initialMode={authMode}
            onAuthenticated={handleAuthenticated}
            onBackHome={() => navigate('home', '/')}
          />
        )}

        {route === 'studio' &&
          (user?.role === 'CLIENT' || user?.role === 'PLANNER' || user?.role === 'SUPER_ADMIN' ? (
            activeEventId ? (
              <EventStudioView
                eventId={activeEventId}
                token={token}
                onBack={() => setActiveEventId(null)}
              />
            ) : (
              <EventVerseDashboard
                user={user}
                token={token}
                onOpenEvent={(id) => setActiveEventId(id)}
                onOpenGuestIntelligence={(id) =>
                  navigateByPath(`/dashboard/events/${encodeURIComponent(id)}/guest-intelligence`)
                }
                onOpenLegacyWeddingStudio={() => navigate('wedding-studio', '/studio/wedding')}
              />
            )
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[var(--sv-ink-muted)]">
              Verifying session...
            </div>
          ))}

        {route === 'wedding-studio' &&
          (user?.role === 'CLIENT' || user?.role === 'PLANNER' || user?.role === 'SUPER_ADMIN' ? (
            <WeddingStudioView
              user={user}
              token={token}
              onUserUpdated={setUser}
              onAccountDeleted={handleAccountDeleted}
            />
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[var(--sv-ink-muted)]">
              Verifying session...
            </div>
          ))}

        {route === 'vendor' &&
          (user?.role === 'VENDOR' ? (
            <VendorPortalView token={token} />
          ) : sessionChecked ? (
            <AuthView
              initialMode="register-vendor"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[var(--sv-ink-muted)]">
              Verifying vendor session...
            </div>
          ))}

        {route === 'admin' &&
          (user?.role === 'SUPER_ADMIN' ? (
            <SuperAdminView token={token} />
          ) : sessionChecked ? (
            <AuthView
              initialMode="login"
              onAuthenticated={handleAuthenticated}
              onBackHome={() => navigate('home', '/')}
            />
          ) : (
            <div className="flex min-h-[60vh] items-center justify-center text-xs text-[var(--sv-ink-muted)]">
              Verifying administrator session...
            </div>
          ))}
      </main>
      <ConsentBanner />
    </div>
  );
}
