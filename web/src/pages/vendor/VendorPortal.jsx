import '../../workspace.css';
import './vendorOperations.css';
import VendorGlobalSearch from './VendorGlobalSearch.jsx';
import { SUPPORT_CONTACT } from '../../config/support.js';
import { VENDOR_QR_ENABLED } from '../../../../server/src/common/vendorQrRelease.js';
import AuraMark from '../../components/AuraMark.jsx';
import { lazy, Suspense, useState, useEffect, useRef } from 'react';
import { NavLink, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { useExternalAuth } from '../../auth/ExternalAuthContext.jsx';
import { useTheme } from '../../lib/ThemeContext.jsx';
import ThemeIcon from '../../components/ThemeIcon.jsx';
import Icon from '../../components/Icon.jsx';
import { LogoMark, LogoWord } from '../../components/ui.jsx';
import { externalApi } from '../../lib/api.js';
import DashboardHome from './pages/DashboardHome.jsx';
import VendorAura from './VendorAura.jsx';
import { unreadBadgeLabel } from './vendorNotificationUi.js';

// Keep the command center available immediately; load each other section when
// opened rather than downloading every workflow, editor and map at sign-in.
const Agreements = lazy(() => import('./pages/Agreements.jsx'));
const BookingWorkflow = lazy(() => import('../../components/BookingWorkflow.jsx'));
const CustomerGrowth = lazy(() => import('./pages/CustomerGrowth.jsx'));
const SeoGrowth = lazy(() => import('./pages/SeoGrowth.jsx'));
const PartnerProgram = lazy(() => import('./pages/PartnerProgram.jsx'));
const DiscoveryRewards = lazy(() => import('./pages/DiscoveryRewards.jsx'));
const VendorIdentity = lazy(() => import('./pages/VendorIdentity.jsx'));
const Academy = lazy(() => import('./pages/Academy.jsx'));
const GrowthMeetings = lazy(() => import('./pages/GrowthMeetings.jsx'));
const LaunchpadPage = lazy(() => import('./pages/LaunchpadPage.jsx'));
const Enquiries = lazy(() => import('./pages/Enquiries.jsx'));
const Quotes = lazy(() => import('./pages/Quotes.jsx'));
const Bookings = lazy(() => import('./pages/Bookings.jsx'));
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const ExternalBookings = lazy(() => import('./pages/ExternalBookings.jsx'));
const ReadinessPage = lazy(() => import('./pages/ReadinessPage.jsx'));
const PortfolioPage = lazy(() => import('./pages/PortfolioPage.jsx'));
const AnalyticsPage = lazy(() => import('./pages/InsightPages.jsx').then(module => ({ default: module.AnalyticsPage })));
const PaymentsPage = lazy(() => import('./pages/InsightPages.jsx').then(module => ({ default: module.PaymentsPage })));
const ReviewsPage = lazy(() => import('./pages/InsightPages.jsx').then(module => ({ default: module.ReviewsPage })));
const ServicesPage = lazy(() => import('./pages/BusinessPages.jsx').then(module => ({ default: module.ServicesPage })));
const AvailabilityPage = lazy(() => import('./pages/BusinessPages.jsx').then(module => ({ default: module.AvailabilityPage })));
const DocumentsPage = lazy(() => import('./pages/BusinessPages.jsx').then(module => ({ default: module.DocumentsPage })));
const ProfilePage = lazy(() => import('./pages/BusinessPages.jsx').then(module => ({ default: module.ProfilePage })));
const SettingsPage = lazy(() => import('./pages/BusinessPages.jsx').then(module => ({ default: module.SettingsPage })));
const VendorUpdates = lazy(() => import('./VendorUpdates.jsx'));

export default function VendorPortal() {
  const { user, logout } = useExternalAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const workspaceRef = useRef(null);
  useEffect(() => { workspaceRef.current?.scrollTo({ top: 0, left: 0 }); }, [location.pathname]);
  const currentPage = location.pathname.split('/')[2] || 'dashboard';
  const [auraOpen, setAuraOpen] = useState(false);
  const [auraPrompt, setAuraPrompt] = useState(null);
  const [auraConversationRequest, setAuraConversationRequest] = useState(null);

  function openAuraConversation(options) {
    setAuraPrompt(null);
    setAuraConversationRequest({ ...options, id: crypto.randomUUID() });
    setAuraOpen(true);
  }

  function askAura(text) {
    if (text) setAuraPrompt({ id: Date.now(), text });
    setAuraOpen(true);
  }

  // Profile setup status (same checklist as the dashboard's six operational steps).
  const [setup, setSetup] = useState(null);
  const setupRequest = useRef(0);
  async function loadSetup() {
    const request = ++setupRequest.current;
    try {
      const res = await externalApi.call('/vendor/activation-status');
      if (request !== setupRequest.current) return;
      if (res?.status?.checklist && Number.isFinite(res.status.completionPercentage)) setSetup({
        percent: res.status.completionPercentage,
        onboardingSteps: res.status.onboardingSteps,
        checklist: res.status.checklist,
        matchingEligible: res.status.matchingEligible,
      });
      else setSetup(null);
    } catch {
      if (request === setupRequest.current) setSetup(null);
    }
  }

  // Re-check when the vendor moves between pages (they may have finished a step there)
  // and whenever a profile change is announced (Profile page, Aura+ chat).
  useEffect(() => {
    loadSetup();
  }, [location.pathname]);
  useEffect(() => {
    const onUpdate = () => loadSetup();
    window.addEventListener('vendorProfileUpdated', onUpdate);
    return () => window.removeEventListener('vendorProfileUpdated', onUpdate);
  }, []);

  // Listen for openVendorAura events dispatched anywhere in the vendor dashboard
  useEffect(() => {
    const onOpenAura = (e) => {
      const text = e.detail?.text || e.detail?.prompt || '';
      askAura(text);
    };
    window.addEventListener('openVendorAura', onOpenAura);
    return () => window.removeEventListener('openVendorAura', onOpenAura);
  }, []);

  // Readiness stays visible first. Aura opens only when the vendor asks, rather
  // than covering the command center automatically on a new account.
  const [navOpen, setNavOpen] = useState(false);
  const [compactNavigation, setCompactNavigation] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  const navigationPanel = useRef(null), navigationToggle = useRef(null);
  useEffect(() => {
    const media = window.matchMedia('(max-width: 767px)');
    const change = () => { setCompactNavigation(media.matches); if (!media.matches) setNavOpen(false); };
    media.addEventListener('change', change);
    return () => media.removeEventListener('change', change);
  }, []);
  useEffect(() => {
    if (!navOpen || !compactNavigation) return;
    const focusMenu = () => { if (!navigationPanel.current?.contains(document.activeElement)) navigationPanel.current?.querySelector('[aria-label="Close menu"]')?.focus({ preventScroll: true }); };
    const frame = requestAnimationFrame(focusMenu);
    // Visibility/transform transitions can reject focus during the first frame.
    const focusAfterOpen = setTimeout(focusMenu, 350);
    const keyboard = event => {
      if (event.key === 'Escape') { event.preventDefault(); setNavOpen(false); navigationToggle.current?.focus(); }
      if (event.key !== 'Tab') return;
      const controls = [...(navigationPanel.current?.querySelectorAll('a[href], button:not([disabled])') || [])].filter(element => element.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (!first) return;
      if (event.shiftKey && (document.activeElement === first || !navigationPanel.current?.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || !navigationPanel.current?.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keyboard);
    return () => { cancelAnimationFrame(frame); clearTimeout(focusAfterOpen); document.removeEventListener('keydown', keyboard); };
  }, [navOpen, compactNavigation]);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [isSidebarMini, setIsSidebarMini] = useState(false);
  const profileRef = useRef(null);
  const sectionReadInFlightRef = useRef(new Set());
  const [businessName, setBusinessName] = useState(user?.fullName ? `${user.fullName}'s Brand` : 'My Brand');
  const [category, setCategory] = useState('');
  const [profilePicUrl, setProfilePicUrl] = useState('');
  const [googleRating, setGoogleRating] = useState(null);

  useEffect(() => {
    async function loadProfile() {
      try {
        const res = await externalApi.call('/vendor/profile');
        if (res.ok && res.vendor) {
          if (res.vendor.businessName) setBusinessName(res.vendor.businessName);
          if (res.vendor.category) setCategory(res.vendor.category);
          setProfilePicUrl(res.vendor.profilePicUrl || '');
          setGoogleRating(res.googleRating || null);
        }
      } catch (err) {
        if (user?.vendorOrganization?.businessName) {
          setBusinessName(user.vendorOrganization.businessName);
        }
      }
    }
    loadProfile();

    const handleProfileUpdate = () => loadProfile();
    window.addEventListener('vendorProfileUpdated', handleProfileUpdate);
    return () => window.removeEventListener('vendorProfileUpdated', handleProfileUpdate);
  }, [user]);

  const [badgeCounts, setBadgeCounts] = useState({
    enquiriesCount: 0,
    quotesCount: 0,
    bookingsCount: 0,
    messagesCount: 0,
    unreadNotificationsCount: 0,
  });
  const [dismissedBadges, setDismissedBadges] = useState({});
  const [notifications, setNotifications] = useState([]);
  const [notificationsLoading, setNotificationsLoading] = useState(true);
  const [notificationsError, setNotificationsError] = useState('');
  const [busyNotificationIds, setBusyNotificationIds] = useState([]);
  const [markingAllNotifications, setMarkingAllNotifications] = useState(false);
  const notificationRevision = useRef(0);
  const pendingNotificationReads = useRef(new Set());
  const markingAllRef = useRef(false);

  // Fetch real dynamic badge counts and notifications from backend
  async function fetchLiveBadges() {
    const revision = ++notificationRevision.current;
    setNotificationsLoading(true);
    const [badges, activity] = await Promise.allSettled([
      externalApi.call('/vendor/badge-counts'),
      externalApi.call('/vendor/notifications'),
    ]);
    if (badges.status === 'fulfilled' && badges.value.ok) {
      const b = badges.value;
      setBadgeCounts((prev) => ({ ...prev,
        enquiriesCount: b.enquiriesCount || 0,
        quotesCount: b.quotesCount || 0,
        bookingsCount: b.bookingsCount || 0,
        messagesCount: b.messagesCount || 0,
      }));
    }
    if (revision !== notificationRevision.current) return;
    if (activity.status === 'fulfilled' && activity.value.ok) {
      if (!pendingNotificationReads.current.size && !markingAllRef.current) {
        setNotifications(activity.value.notifications || []);
        setBadgeCounts((prev) => ({ ...prev, unreadNotificationsCount: Math.max(0, Number(activity.value.unreadCount) || 0) }));
        setNotificationsError('');
      }
    } else {
      setNotificationsError('Could not refresh notifications. Please try again.');
    }
    setNotificationsLoading(false);
  }

  useEffect(() => {
    fetchLiveBadges();
    const interval = setInterval(fetchLiveBadges, 15000); // Polling every 15s for live reactivity
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleRefresh = () => fetchLiveBadges();
    window.addEventListener('vendorBadgesRefresh', handleRefresh);
    return () => window.removeEventListener('vendorBadgesRefresh', handleRefresh);
  }, []);

  useEffect(() => {
    if (['enquiries', 'quotes', 'bookings', 'messages'].includes(currentPage)) {
      dismissBadge(currentPage);
      markSectionNotificationsRead(currentPage);
    }
  }, [currentPage, badgeCounts, notifications]);

  function notificationBelongsToPage(notification, page) {
    const type = String(notification?.type || '').toUpperCase();
    const link = String(notification?.link || '');
    if (page === 'enquiries') return type === 'ENQUIRY' || link.startsWith('/vendor/enquiries');
    if (page === 'quotes') return link.startsWith('/vendor/quotes');
    if (page === 'bookings') {
      return ['BOOKING', 'PAYMENT'].includes(type) || link.startsWith('/vendor/bookings');
    }
    if (page === 'messages') return type === 'MESSAGE' || link.startsWith('/vendor/messages');
    return false;
  }

  async function markSectionNotificationsRead(page) {
    if (sectionReadInFlightRef.current.has(page)) return;
    const unread = notifications.filter((n) => !n.isRead && notificationBelongsToPage(n, page));
    if (!unread.length) return;

    sectionReadInFlightRef.current.add(page);
    try {
      await Promise.allSettled(
        unread.map((n) => externalApi.call(`/vendor/notifications/${n._id}/read`, { method: 'PUT' }))
      );
      setNotifications((prev) =>
        prev.map((n) => (unread.some((item) => item._id === n._id) ? { ...n, isRead: true } : n))
      );
      setBadgeCounts((prev) => {
        const decrement = unread.length;
        const next = {
          ...prev,
          unreadNotificationsCount: Math.max(0, prev.unreadNotificationsCount - decrement),
        };
        if (page === 'enquiries') next.enquiriesCount = 0;
        if (page === 'quotes') next.quotesCount = 0;
        if (page === 'bookings') next.bookingsCount = 0;
        if (page === 'messages') next.messagesCount = 0;
        return next;
      });
    } finally {
      sectionReadInFlightRef.current.delete(page);
    }
  }

  // Close header dropdowns on click outside
  useEffect(() => {
    function handleClickOutside(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleMarkAsRead(notifId) {
    const item = notifications.find((n) => n._id === notifId);
    if (!item || item.isRead || pendingNotificationReads.current.has(notifId) || markingAllRef.current) return;
    pendingNotificationReads.current.add(notifId);
    notificationRevision.current += 1;
    setNotificationsLoading(false);
    setBusyNotificationIds([...pendingNotificationReads.current]);
    try {
      const res = await externalApi.call(`/vendor/notifications/${notifId}/read`, { method: 'PUT' });
      if (!res.ok) throw new Error('READ_FAILED');
      notificationRevision.current += 1;
      setNotifications((prev) => prev.map((n) => n._id === notifId ? { ...n, isRead: true } : n));
      setBadgeCounts((prev) => ({ ...prev, unreadNotificationsCount: Math.max(0, prev.unreadNotificationsCount - 1) }));
      setNotificationsError('');
    } catch {
      setNotificationsError('Could not mark this notification as read. Please try again.');
    } finally {
      pendingNotificationReads.current.delete(notifId);
      setBusyNotificationIds([...pendingNotificationReads.current]);
      setNotificationsLoading(false);
    }
  }

  async function handleMarkAllAsRead() {
    if (markingAllRef.current || pendingNotificationReads.current.size) return;
    markingAllRef.current = true;
    notificationRevision.current += 1;
    setNotificationsLoading(false);
    setMarkingAllNotifications(true);
    try {
      const res = await externalApi.call('/vendor/notifications/read-all', { method: 'PUT' });
      if (!res.ok) throw new Error('READ_ALL_FAILED');
      notificationRevision.current += 1;
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setBadgeCounts((prev) => ({ ...prev, unreadNotificationsCount: 0, messagesCount: 0 }));
      setNotificationsError('');
      window.dispatchEvent(new Event('vendorBadgesRefresh'));
      fetchLiveBadges();
    } catch {
      setNotificationsError('Could not mark notifications as read. Please try again.');
    } finally {
      markingAllRef.current = false;
      setMarkingAllNotifications(false);
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    setProfileOpen(false);
    setNavOpen(false);
    try {
      await logout();
    } finally {
      navigate('/login', { replace: true });
    }
  }

  function rawBadgeCount(page) {
    if (page === 'enquiries') return badgeCounts.enquiriesCount || 0;
    if (page === 'quotes') return badgeCounts.quotesCount || 0;
    if (page === 'bookings') return badgeCounts.bookingsCount || 0;
    if (page === 'messages') return badgeCounts.messagesCount || 0;
    return 0;
  }

  function dismissBadge(page) {
    setDismissedBadges((prev) => {
      const next = { ...prev, [page]: rawBadgeCount(page) };
      return next;
    });
  }

  function navBadge(page, count) {
    const dismissedCount = Number(dismissedBadges[page] || 0);
    if (!count || count <= dismissedCount) return null;
    return count - dismissedCount;
  }

  function handleNavClick(page) {
    setNavOpen(false);
    if (['enquiries', 'quotes', 'bookings', 'messages'].includes(page)) {
      dismissBadge(page);
    }
  }

  const navItems = [
    { to: 'dashboard', label: 'Home', icon: 'dashboard' },
    // { to: 'enquiries', label: 'Leads & CRM', icon: 'message', badge: navBadge('enquiries', badgeCounts.enquiriesCount) },
    { to: 'quotes', label: 'Quotes & Proposals', icon: 'quotes', badge: navBadge('quotes', badgeCounts.quotesCount) },
    { to: 'bookings', label: 'Bookings & Operations', icon: 'bookings', badge: navBadge('bookings', badgeCounts.bookingsCount) },
    { to: 'payments', label: 'Finance & Payments', icon: 'payments' },
    { to: 'portfolio', label: 'Portfolio', icon: 'gallery' },
    { to: 'services', label: 'Services', icon: 'services' },
    { to: 'availability', label: 'Availability', icon: 'availability' },
    { to: 'reviews', label: 'Reviews', icon: 'star' },
    { to: 'analytics', label: 'Analytics', icon: 'reports' },
    { to: 'seo', label: 'SEO & GEO growth', icon: 'search' },
    { to: 'partner-program', label: 'Plans & free Aura+', icon: 'star' },
    { to: 'updates', label: 'Messages & updates', icon: 'bell', badge: badgeCounts.unreadNotificationsCount || badgeCounts.messagesCount || null },
    { to: 'profile', label: 'Profile & Settings', icon: 'profile' },
  ];

  const notificationProps = {
    notifications,
    unreadCount: badgeCounts.unreadNotificationsCount,
    unreadConversationCount: badgeCounts.messagesCount,
    loading: notificationsLoading,
    error: notificationsError,
    busyIds: busyNotificationIds,
    markingAll: markingAllNotifications,
    onRead: handleMarkAsRead,
    onReadAll: handleMarkAllAsRead,
    onRefresh: fetchLiveBadges,
  };

  return (
    <div className="vendor-shell fixed inset-0 h-dvh w-full min-h-0 flex overflow-hidden bg-lavender">
      {navOpen && <div className="fixed inset-0 bg-navy/40 z-30 md:hidden" onClick={() => { setNavOpen(false); navigationToggle.current?.focus(); }} />}

      {/* Sidebar */}
      <aside id="vendor-navigation" ref={navigationPanel} aria-label="Vendor navigation" role={navOpen && compactNavigation ? 'dialog' : undefined} aria-modal={navOpen && compactNavigation ? true : undefined} data-collapsed={isSidebarMini} className={`vendor-sidebar fixed md:static top-0 left-0 h-full min-h-0 z-40 bg-white flex flex-col shrink-0 border-r border-gray-100 transition-all duration-300 ease-in-out ${isSidebarMini ? 'lg:w-20 w-64' : 'w-64'} ${navOpen ? 'visible translate-x-0 shadow-2xl' : 'invisible md:visible -translate-x-full md:translate-x-0'}`}>
        <div className={`vendor-sidebar-brand px-4 py-4 flex items-center ${isSidebarMini ? 'lg:justify-center' : 'justify-between'} border-b border-gray-100 lg:border-none relative h-[68px] shrink-0`}>
          <div className={`vendor-sidebar-word ${isSidebarMini ? 'lg:hidden' : 'block'}`}>
            <LogoWord sub="Vendor OS" />
          </div>
          <div className={`vendor-sidebar-mark ${isSidebarMini ? 'hidden lg:grid' : 'hidden'} place-items-center shrink-0`}><LogoMark size={28} /></div>
          <button
            onClick={() => { setNavOpen(false); navigationToggle.current?.focus(); }}
            className="md:hidden w-8 h-8 rounded-xl text-muted hover:bg-lavender grid place-items-center transition"
            aria-label="Close menu"
          >
            <Icon name="close" size={18} />
          </button>
          
          <button 
            onClick={() => setIsSidebarMini(!isSidebarMini)}
            className={`hidden lg:grid w-6 h-6 rounded-full bg-white border border-gray-200 text-muted hover:text-navy hover:bg-gray-50 place-items-center transition absolute top-1/2 -translate-y-1/2 -right-3 z-50`}
            title={isSidebarMini ? 'Expand navigation' : 'Collapse navigation'}
            aria-label={isSidebarMini ? 'Expand navigation' : 'Collapse navigation'}
            aria-expanded={!isSidebarMini}
          >
            <Icon name={isSidebarMini ? 'chevronRight' : 'chevronLeft'} size={14} />
          </button>
        </div>
        <nav aria-label="Vendor sections" className="vendor-sidebar-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => handleNavClick(item.to)}
              title={item.label}
              aria-label={item.badge ? `${item.label}, ${item.badge} unread` : item.label}
              className={({ isActive }) =>
                `vendor-sidebar-item relative flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[13px] transition ${
                  isActive
                    ? 'bg-primary-soft text-primary font-bold shadow-xs'
                    : 'text-ink/70 font-medium hover:bg-lavender hover:text-navy'
                } ${isSidebarMini ? 'lg:justify-center' : ''}`
              }
            >
              <Icon name={item.icon} size={17} className="shrink-0" />
              <span className={`vendor-sidebar-label flex-1 text-left ${isSidebarMini ? 'lg:hidden' : 'block'}`}>{item.label}</span>
              {item.badge && item.badge > 0 && (
                <span className={`vendor-sidebar-badge min-w-[20px] h-5 rounded-full bg-[#e62e2e] text-white font-extrabold text-[11px] flex items-center justify-center shrink-0 shadow-xs ${isSidebarMini ? 'lg:absolute lg:top-1 lg:right-1 lg:w-4 lg:h-4 lg:min-w-0 lg:text-[9px]' : 'w-5'}`}>
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Account + logout */}
        <div className={`vendor-sidebar-account p-4 border-t border-gray-100 flex items-center gap-2.5 shrink-0 ${isSidebarMini ? 'lg:flex-col lg:p-2' : ''}`}>
          {profilePicUrl || user?.avatarUrl ? (
            <img src={profilePicUrl || user?.avatarUrl} alt="Profile" className={`rounded-full object-cover shrink-0 border border-gray-200 ${isSidebarMini ? 'lg:w-10 lg:h-10 w-9 h-9' : 'w-9 h-9'}`} />
          ) : (
            <div className={`rounded-full bg-primary text-white grid place-items-center text-xs font-bold shrink-0 ${isSidebarMini ? 'lg:w-10 lg:h-10 w-9 h-9' : 'w-9 h-9'}`}>
              {(businessName || user?.fullName || 'V')[0].toUpperCase()}
            </div>
          )}
          <div className={`vendor-sidebar-account-text flex-1 min-w-0 ${isSidebarMini ? 'lg:hidden' : 'block'}`}>
            <div className="text-xs font-bold truncate text-navy">{businessName || user?.fullName}</div>
            <div className="text-[10px] text-muted truncate">{category ? `Vendor · ${category}` : user?.email}</div>
          </div>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            title="Sign out"
            className={`h-9 grid place-items-center rounded-xl text-muted hover:text-red-500 hover:bg-red-50 transition shrink-0 disabled:opacity-60 ${isSidebarMini ? 'w-9 lg:w-full lg:mt-1' : 'px-3 gap-2 grid-flow-col'}`}
          >
            <Icon name="logout" size={16} />
            <span className={`text-xs font-bold ${isSidebarMini ? 'lg:hidden' : 'block'}`}>
              {loggingOut ? 'Signing out' : 'Logout'}
            </span>
          </button>
        </div>
      </aside>

      {/* Main Container */}
      <div className="flex-1 min-w-0 min-h-0 h-full flex flex-col overflow-hidden w-full">
        {/* Top bar with Dynamic Notification Bell & Mobile Search */}
        <header className="bg-white/95 backdrop-blur-md sticky top-0 z-20 border-b border-gray-100 px-3 sm:px-6 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-4 shadow-xs shrink-0 w-full">
          <button
            className="md:hidden w-9 h-9 grid place-items-center rounded-xl text-ink/70 hover:bg-lavender transition shrink-0"
            onClick={() => setNavOpen(true)}
            aria-label="Open navigation menu"
            aria-controls="vendor-navigation"
            aria-expanded={navOpen}
            ref={navigationToggle}
          >
            <Icon name="menu" size={20} />
          </button>
          <div className="hidden lg:flex flex-1 max-w-md items-center gap-2.5 bg-gray-50 border border-gray-200/80 rounded-xl px-3 py-2 text-sm text-navy min-w-0 shadow-inner focus-within:bg-white focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary/40 transition-all dark:bg-gray-800 dark:border-gray-700 dark:text-gray-100 dark:focus-within:bg-gray-900">
            <Icon name="search" size={15} className="shrink-0 text-muted" />
            <VendorGlobalSearch />
          </div>

          <span className="lg:hidden text-sm font-bold text-navy truncate">Vendor Business OS</span>

          <div className="flex items-center gap-1.5 sm:gap-2.5 ml-auto shrink-0">
            {/* Aura+ assistant */}
            <button
              onClick={() => setAuraOpen((o) => !o)}
              className="hidden lg:flex items-center gap-1.5 h-9 px-3 rounded-xl bg-gradient-to-r from-primary to-[#9b6dff] text-white text-xs font-bold shadow-md shadow-primary/25 hover:opacity-95 transition shrink-0"
              title="Ask Aura+"
            >
              <Icon name="aura" size={15} />
              Aura+
            </button>

            <button
              className="hidden sm:grid w-9 h-9 place-items-center rounded-xl hover:bg-lavender dark:hover:bg-white/10 text-ink/70 dark:text-slate-300 transition shrink-0"
              type="button"
              aria-label="Help & Support"
              onClick={() => { window.location.href = `mailto:${SUPPORT_CONTACT.email}`; }}
              title="Help & Support"
            >
              <Icon name="help" size={18} />
            </button>

            {/* Theme Toggle (Light / Dark Mode) */}
            <button
              type="button"
              onClick={toggleTheme}
              className="w-9 h-9 grid place-items-center rounded-xl hover:bg-lavender dark:hover:bg-white/10 text-ink/70 dark:text-slate-300 transition cursor-pointer shrink-0"
              title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              <ThemeIcon dark={dark} size={18} />
            </button>

            {/* Calendar Header Button */}
            <button
              onClick={() => navigate('/vendor/calendar')}
              className="w-9 h-9 grid place-items-center rounded-xl hover:bg-lavender dark:hover:bg-white/10 text-ink/70 dark:text-slate-300 transition cursor-pointer shrink-0"
              title="Vendor Calendar & Blocked Dates"
              aria-label="Vendor Calendar"
            >
              <Icon name="calendar" size={18} />
            </button>

            {/* Open the dedicated messages and updates page. */}
            <button
              type="button"
              onClick={() => { navigate('/vendor/updates'); setProfileOpen(false); setAuraOpen(false); }}
              className="relative w-9 h-9 grid place-items-center rounded-xl hover:bg-lavender dark:hover:bg-white/10 text-ink/70 dark:text-slate-300 transition cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-primary"
              title={badgeCounts.unreadNotificationsCount > 0 ? `${badgeCounts.unreadNotificationsCount} unread notifications` : 'Notifications'}
              aria-label={badgeCounts.unreadNotificationsCount > 0 ? `Messages and updates, ${badgeCounts.unreadNotificationsCount} unread notifications` : 'Notifications'}
            >
              <Icon name="bell" size={19} />
              {badgeCounts.unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-red-500 text-white text-[10px] font-extrabold tabular-nums flex items-center justify-center ring-2 ring-white dark:ring-[#161926]" aria-hidden="true">
                  {unreadBadgeLabel(badgeCounts.unreadNotificationsCount)}
                </span>
              )}
            </button>

            {/* Profile Menu */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((open) => !open);
                              }}
                className="flex items-center gap-2 hover:bg-gray-50 p-1.5 rounded-full sm:rounded-xl transition select-none cursor-pointer"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
              >
                {profilePicUrl || user?.avatarUrl ? (
                  <img src={profilePicUrl || user?.avatarUrl} alt="Profile" className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover shadow-xs" />
                ) : (
                  <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white grid place-items-center text-xs sm:text-sm font-bold shadow-xs">
                    {(businessName || user?.fullName || 'VN').slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="hidden sm:block text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[13px] font-bold leading-tight truncate max-w-[150px]">{businessName || user?.fullName || 'Vendor'}</span>
                    {googleRating?.rating && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[10px] font-extrabold shrink-0" title={`${googleRating.rating} / 5 (${googleRating.reviewCount || 0} reviews on Google Maps)`}>
                        <span className="text-amber-500 font-black">★</span>
                        <span>{googleRating.rating}</span>
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-muted truncate max-w-[150px]">Vendor • {category || 'Profile Incomplete'}</div>
                </div>
                <Icon name="chevronDown" size={14} className={`hidden sm:block text-muted transition ${profileOpen ? 'rotate-180' : ''}`} />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-[calc(100vw-2rem)] sm:w-80 max-w-sm bg-white rounded-3xl shadow-2xl border border-gray-100 p-4 z-50 animate-[pop_.18s_ease-out]">
                  <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
                    {profilePicUrl || user?.avatarUrl ? (
                      <img src={profilePicUrl || user?.avatarUrl} alt="Profile" className="w-12 h-12 rounded-2xl object-cover border border-gray-100" />
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-primary-dark text-white grid place-items-center text-sm font-extrabold">
                        {(businessName || user?.fullName || 'VN').slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-navy truncate">{businessName || user?.fullName || 'Vendor'}</div>
                      <div className="text-[11px] text-muted truncate">{user?.email}</div>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] font-bold text-primary">{category || 'Complete your profile'}</span>
                        {googleRating?.rating && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                            <span className="text-amber-500">★</span>
                            <span>{googleRating.rating}</span>
                            <span className="text-muted font-normal">({googleRating.reviewCount || 0})</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="py-2 space-y-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/vendor/profile');
                      }}
                      className="w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-ink hover:bg-lavender transition"
                    >
                      <Icon name="profile" size={17} />
                      Profile & Hub
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/vendor/settings');
                      }}
                      className="w-full flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-bold text-ink hover:bg-lavender transition"
                    >
                      <Icon name="settings" size={17} />
                      Account Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        toggleTheme();
                        setProfileOpen(false);
                      }}
                      className="w-full flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-bold text-ink hover:bg-lavender transition cursor-pointer"
                    >
                      <span className="flex items-center gap-3">
                        <ThemeIcon dark={dark} size={17} />
                        <span>Theme</span>
                      </span>
                      <span className="text-xs px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/10 text-muted dark:text-gray-300 font-bold">
                        {dark ? 'Dark Mode' : 'Light Mode'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl bg-red-50 px-4 py-3 text-sm font-extrabold text-red-600 hover:bg-red-100 transition disabled:opacity-60"
                  >
                    <Icon name="logout" size={17} />
                    {loggingOut ? 'Signing out...' : 'Logout'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Routes */}
        <main ref={workspaceRef} aria-label="Vendor workspace" className="flex-1 min-h-0 w-full min-w-0 overflow-y-auto overflow-x-hidden overscroll-contain pb-28 md:pb-0">
          <Suspense fallback={<div role="status" className="p-6 text-sm text-muted">Loading section…</div>}>
          <Routes>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<DashboardHome business={businessName} onAskAura={askAura} />} />
            <Route path="launchpad" element={<LaunchpadPage />} />
            <Route path="enquiries" element={<Enquiries />} />
            <Route path="quotes" element={<Quotes />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="execution" element={<BookingWorkflow />} />
            <Route path="calendar" element={<CalendarPage />} />
            <Route path="external-bookings" element={<ExternalBookings />} />
            <Route path="readiness" element={<ReadinessPage />} />
            <Route path="agreements" element={<Agreements />} />
            <Route path="customers" element={<CustomerGrowth />} />
            {/* PHASE 2 MODULES (STRICTLY DEFERRED & EXCLUDED FROM PHASE 1):
                1. Event ticketing & ticket booking
                2. Ticket QR generation & on-site scanning
                3. Ticket orders & ticket payments
                4. Ticket refunds & ticket settlements
                5. Ticketing-specific workflows, admissions & scanner modules
                Keep ordinary vendor quotes, client bookings and service payments separate. */}
            {VENDOR_QR_ENABLED && <Route path="experience-qr" element={<CustomerGrowth mode="qr" />} />}
            <Route path="growth" element={<CustomerGrowth mode="growth" />} />
            <Route path="seo" element={<SeoGrowth />} />
            <Route path="partner-program" element={<PartnerProgram />} />
            {/* Share Your Business & Public Ticketing are deferred to Phase 2. */}
            <Route path="share" element={<Navigate to="/vendor/profile/social-links" replace />} />
            <Route path="learning" element={<Academy />} />
            <Route path="learning/meetings" element={<GrowthMeetings />} />
            <Route path="discovery-rewards" element={<DiscoveryRewards />} />
            <Route path="notifications" element={<Navigate to="/vendor/updates" replace />} />
            <Route path="updates" element={<VendorUpdates notificationProps={notificationProps} onOpenAura={openAuraConversation} />} />
            <Route path="portfolio" element={<PortfolioPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="availability" element={<AvailabilityPage />} />
            <Route path="payments" element={<PaymentsPage />} />
            <Route path="reviews" element={<ReviewsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="messages" element={<Navigate to={`/vendor/updates?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(location.search)), tab: 'messages' })}`} replace />} />
            <Route path="documents" element={<DocumentsPage user={user} business={businessName} />} />
            <Route path="profile" element={<ProfilePage user={user} business={businessName} />} />
            <Route path="profile/social-links" element={<VendorIdentity key="social-links" />} />
            <Route path="settings" element={<SettingsPage user={user} business={businessName} />} />
          </Routes>
          </Suspense>
        </main>



        {/* Mobile Bottom Navigation Bar (Phone Screens) */}
        <div
          onClick={() => setAuraOpen(false)}
          className="md:hidden fixed bottom-0 left-0 right-0 z-[60] bg-white/95 dark:bg-[#161926]/95 backdrop-blur-md border-t border-gray-200/80 dark:border-gray-800 px-2 pt-1.5 flex items-center justify-around shadow-lg"
          style={{ paddingBottom: 'calc(0.375rem + env(safe-area-inset-bottom))' }}
        >
          <NavLink
            to="dashboard"
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl text-[10px] font-bold transition ${
                isActive ? 'text-primary dark:text-[#a5b4fc]' : 'text-muted dark:text-slate-400 hover:text-navy dark:hover:text-white'
              }`
            }
          >
            <Icon name="dashboard" size={19} />
            <span>Home</span>
          </NavLink>

          {/* <NavLink
            to="enquiries"
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl text-[10px] font-bold transition ${
                isActive ? 'text-primary dark:text-[#a5b4fc]' : 'text-muted dark:text-slate-400 hover:text-navy dark:hover:text-white'
              }`
            }
          >
            <div className="relative inline-flex items-center justify-center">
              <Icon name="message" size={19} />
              {navBadge('enquiries', badgeCounts.enquiriesCount) > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center border-2 border-white dark:border-[#161926] shadow-xs">
                  {navBadge('enquiries', badgeCounts.enquiriesCount)}
                </span>
              )}
            </div>
            <span>Leads</span>
          </NavLink> */}

          <NavLink
            to="quotes"
            className={({ isActive }) =>
              `flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl text-[10px] font-bold transition ${
                isActive ? 'text-primary dark:text-[#a5b4fc]' : 'text-muted dark:text-slate-400 hover:text-navy dark:hover:text-white'
              }`
            }
          >
            <div className="relative inline-flex items-center justify-center">
              <Icon name="quotes" size={19} />
              {navBadge('quotes', badgeCounts.quotesCount) > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[15px] px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold flex items-center justify-center border-2 border-white dark:border-[#161926] shadow-xs">
                  {navBadge('quotes', badgeCounts.quotesCount)}
                </span>
              )}
            </div>
            <span>Quotes</span>
          </NavLink>

          <button type="button" aria-label="Aura+" aria-pressed={auraOpen} onClick={(event) => { event.stopPropagation(); setAuraOpen((open) => !open); }} className="aura-nav-button relative flex min-w-0 flex-1 flex-col items-center -mt-5 text-[10px] font-bold text-primary dark:text-[#c4b5fd]">
            <AuraMark variant="orb" motion size={60} state={auraOpen ? 'active' : 'idle'} />
            <span>Aura+</span>
          </button>

          <button
            onClick={() => setNavOpen(true)}
            className="flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1.5 py-1 rounded-xl text-[10px] font-bold text-muted dark:text-slate-400 hover:text-navy dark:hover:text-white transition cursor-pointer"
          >
            <Icon name="menu" size={19} />
            <span>More</span>
          </button>
        </div>

      </div>

      <VendorAura open={auraOpen} onOpen={() => setAuraOpen(true)} onClose={() => setAuraOpen(false)} page={currentPage} userId={user?.id} prompt={auraPrompt} setup={setup} conversationRequest={auraConversationRequest} />
    </div>
  );
}
