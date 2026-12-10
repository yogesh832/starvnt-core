import WorkspaceSidebar, { sidebarActionIcons } from '../../components/navigation/WorkspaceSidebar.tsx';
import SidebarIcon from '../../components/navigation/SidebarIcon.tsx';
import { SIDEBAR_GROUPS, SIDEBAR_BY_KEY } from './customerNavigation.ts';


import AuraMark from '../../components/AuraMark.jsx';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useExternalAuth } from '../../auth/ExternalAuthContext.jsx';
import { useTheme } from '../../lib/ThemeContext.jsx';
import Icon from '../../components/Icon.jsx';
import './customerDesign.css';
import { LogoMark, LogoWord } from '../../components/ui.jsx';

import EventSwitcher from './EventSwitcher.jsx';

import { CurrentEventProvider, GoToSection, useCurrentEvent } from './currentEvent.jsx';
import { customerApi } from './customerApi.js';
import { CUSTOMER_INBOX_EVENT, useCustomerLiveUpdates } from './useCustomerLiveUpdates.js';
import { CustomerErrorScreen } from './customerUi.jsx';
import { takePendingPrompt } from './pendingPrompt.js';

const Customer360 = lazy(() => import('./Customer360.jsx'));
const Discovery = lazy(() => import('./Discovery.jsx'));
const NearbyServices = lazy(() => import('./NearbyServices.jsx'));
const AuraChat = lazy(() => import('./AuraChat.jsx'));
const HomePage = lazy(() => import('./HomePage.jsx'));
const EventsPage = lazy(() => import('./EventsPage.jsx'));
const EventPage = lazy(() => import('./EventPage.jsx'));
const ProposalPage = lazy(() => import('./ProposalPage.jsx'));
const EventPlanPage = lazy(() => import('./EventPlanPage.jsx'));
const EventHistoryPage = lazy(() => import('./EventHistoryPage.jsx'));
const ServicesPage = lazy(() => import('./ServicesPage.jsx'));
const ServiceDetailPage = lazy(() => import('./ServiceDetailPage.jsx'));
const ComparePage = lazy(() => import('./ComparePage.jsx'));
const QuotesPage = lazy(() => import('./QuotesPage.jsx'));
const BookingsPage = lazy(() => import('./BookingsPage.jsx'));
const EventDayPage = lazy(() => import('./EventDayPage.jsx'));
const CirclePage = lazy(() => import('./CirclePage.jsx'));
const BudgetPage = lazy(() => import('./BudgetPage.jsx'));
const ManualPlanPage = lazy(() => import('./ManualPlanPage.jsx'));
const UpdatesPage = lazy(() => import('./UpdatesPage.jsx'));
const MePage = lazy(() => import('./MePage.jsx'));
const RemindersPage = lazy(() => import('./RemindersPage.jsx'));
const VendorsPage = lazy(() => import('./VendorsPage.jsx'));
const NotificationSettingsPage = lazy(() => import('./NotificationSettingsPage.jsx'));
const EventMediaPage = lazy(() => import('./EventMediaPage.jsx'));
const BookingWorkflowPage = lazy(() => import('./BookingWorkflowPage.jsx'));
const DocumentsPage = lazy(() => import('./PlaceholderPages.jsx').then(module => ({ default: module.DocumentsPage })));
const FavoritesPage = lazy(() => import('./PlaceholderPages.jsx').then(module => ({ default: module.FavoritesPage })));
const SettingsPage = lazy(() => import('./PlaceholderPages.jsx').then(module => ({ default: module.SettingsPage })));
const EventCollaborationPage = lazy(() => import('./EventCollaborationPage.jsx').then(module => ({ default: module.default })));
const CircleInvitationsPage = lazy(() => import('./EventCollaborationPage.jsx').then(module => ({ default: module.CircleInvitationsPage })));

/* Sidebar (reference screen set 4). Per-event sections open the current event. */
/* Mobile bottom bar keeps five primary destinations. */
const MOBILE_NAV = [
  { key: 'home', label: 'Home', icon: 'dashboard', to: '/customer' },
  { key: 'events', label: 'Events', icon: 'events', to: '/customer/events' },
  { key: 'aura', label: 'Aura+', icon: 'aura', to: '/customer/aura' },
  { key: 'messages', label: 'Updates', icon: 'bell', to: '/customer/updates', badge: true },
  { key: 'me', label: 'Me', icon: 'profile', to: '/customer/me' },
];

function activeKey(pathname) {
  const p = pathname.replace(/^\/customer\/?/, '');
  if (!p) return 'home';
  if (p.startsWith('aura')) return 'aura';
  if (p === 'events/new') return 'new';
  if (p.startsWith('updates')) return 'messages';
  if (p.startsWith('go/')) return p.slice(3).split('/')[0];
  const m = /^events\/[^/]+\/([^/?]+)/.exec(p);
  if (m) {
    const section = { quotes: 'quotes', bookings: 'bookings', payments: 'payments', vendors: 'vendors', history: 'timeline' }[m[1]];
    if (section) return section;
  }
  if (p.startsWith('events')) return 'events';
  return p.split('/')[0];
}

function Badge({ n }) {
  if (!n) return null;
  return (
    <span className="min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-bold grid place-items-center leading-none">
      {n > 9 ? '9+' : n}
    </span>
  );
}

function Avatar({ user, firstName, size = 'w-8 h-8' }) {
  return user?.avatarUrl ? (
    <img src={user.avatarUrl} alt="" className={`${size} rounded-full object-cover shrink-0 border border-gray-200`} />
  ) : (
    <div className={`${size} rounded-full bg-gradient-to-br from-primary to-sky-500 text-white grid place-items-center text-xs font-bold shrink-0`}>
      {firstName[0]?.toUpperCase()}
    </div>
  );
}

/** Accessible Light/Dark theme switcher button for desktop and mobile headers. */
function ThemeToggleButton({ showLabel = false, className = '' }) {
  const { dark, toggle: toggleTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-gray-200/80 dark:border-gray-700/80 bg-lavender/70 dark:bg-[#1f2336] hover:bg-lavender dark:hover:bg-white/10 text-navy dark:text-slate-200 transition shrink-0 cursor-pointer ${
        showLabel ? 'h-9 px-2.5 text-xs font-semibold' : 'h-9 w-9'
      } ${className}`}
    >
      <Icon name={dark ? 'sun' : 'moon'} size={16} className={dark ? 'text-amber-400' : 'text-indigo-500'} />
      {showLabel && <span className="hidden lg:inline">{dark ? 'Light' : 'Dark'}</span>}
    </button>
  );
}

/** Top bar: Ask STARVNT, event switcher, theme toggle, updates bell, profile menu. */
function TopBar({ user, firstName, unread, logout }) {
  const navigate = useNavigate();
  const isProfile = useLocation().pathname === '/customer/me';
  const { dark, toggle: toggleTheme } = useTheme();
  const { events, current, setCurrent } = useCurrentEvent();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  function ask(e) {
    e.preventDefault();
    const text = q.trim();
    if (!text) return;
    const p = new URLSearchParams({ ask: text });
    if (current) p.set('event', current.id);
    setQ('');
    navigate(`/customer/aura?${p}`);
  }

  return (
    <header className="hidden md:flex items-center gap-3 px-6 py-3 bg-white/80 dark:bg-[#161926]/80 backdrop-blur border-b border-gray-100 dark:border-gray-800 shrink-0">
      <form onSubmit={ask} className="flex-1 max-w-xl flex items-center gap-2 bg-lavender dark:bg-[#1f2336] rounded-2xl px-4 py-2 border border-transparent focus-within:border-primary/40 transition">
        <Icon name="search" size={15} className="text-muted dark:text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask STARVNT anything…" className="flex-1 bg-transparent outline-none text-sm text-navy dark:text-white placeholder:text-muted/70 dark:placeholder:text-slate-400 font-medium" />
      </form>
      {!isProfile && <EventSwitcher />}
      <ThemeToggleButton showLabel />
      <button onClick={() => navigate('/customer/updates')} className="relative w-9 h-9 grid place-items-center rounded-xl hover:bg-lavender dark:hover:bg-white/10 text-muted dark:text-slate-300 transition" aria-label="Updates">
        <Icon name="bell" size={18} />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5"><Badge n={unread} /></span>}
      </button>
      <div className="relative" ref={menuRef}>
        <button onClick={() => setOpen((v) => !v)} className="flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-lavender dark:hover:bg-white/10 transition">
          <Avatar user={user} firstName={firstName} />
          <div className="text-left hidden lg:block">
            <div className="text-xs font-bold text-navy dark:text-white leading-tight">{user?.fullName || firstName}</div>
            <div className="text-[10px] text-muted dark:text-slate-400 leading-tight">Customer</div>
          </div>
          <span className="text-muted dark:text-slate-400 text-xs">▾</span>
        </button>
        {open && (
          <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-[#1e2235] rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 p-1.5 z-40 text-sm">
            {[
              ['profile', 'Profile', () => navigate('/customer/me')],
              ['settings', 'Settings', () => navigate('/customer/settings')],
              [dark ? 'sun' : 'moon', dark ? 'Light mode' : 'Dark mode', toggleTheme],
              ['logout', 'Log out', logout],
            ].map(([icon, label, fn]) => (
              <button
                key={label}
                onClick={() => {
                  setOpen(false);
                  fn();
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-lavender dark:hover:bg-white/10 transition ${label === 'Log out' ? 'text-red-500 dark:text-red-400 font-semibold' : 'text-navy dark:text-slate-200'}`}
              >
                <Icon name={icon} size={14} /> {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

function Shell() {
  const { user, logout } = useExternalAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { current, error: eventLoadError, refresh: refreshEvents } = useCurrentEvent();
  const firstName = user?.fullName?.split(' ')[0] || 'there';
  const tab = activeKey(pathname);
  const canOpenWithoutEventList = tab === 'messages' || ['me', 'settings', 'documents', 'favorites', 'events', 'new', 'reminders'].includes(tab);

  const [unread, setUnread] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const shellContentRef = useRef(null);
  const menuButtonRef = useRef(null);

  const refreshUnread = useCallback(() => {
    customerApi.home().then((h) => setUnread(h.unreadUpdates || 0)).catch(() => {});
  }, []);
  const liveStatus = useCustomerLiveUpdates();
  useEffect(() => { window.addEventListener(CUSTOMER_INBOX_EVENT, refreshUnread); return () => window.removeEventListener(CUSTOMER_INBOX_EVENT, refreshUnread); }, [refreshUnread]);

  // What a visitor typed on the landing page before signing in.
  useEffect(() => {
    const pending = takePendingPrompt();
    if (pending) navigate(`/customer/aura?new=1&ask=${encodeURIComponent(pending)}`, { replace: true });
  }, [navigate]);

  // Unread badge + event list stay fresh as the customer moves around.
  useEffect(() => {
    refreshUnread();
    refreshEvents();
  }, [pathname, refreshUnread, refreshEvents]);
  useEffect(() => {
    const t = setInterval(refreshUnread, 60000);
    return () => clearInterval(t);
  }, [refreshUnread]);

  return (
    <div className="customer-shell h-dvh bg-lavender dark:bg-[#0b0d14] flex overflow-hidden">
      <WorkspaceSidebar
        platform="customer" id="customer-navigation" open={menuOpen} onOpenChange={setMenuOpen}
        triggerRef={menuButtonRef} contentRef={shellContentRef} logo={<LogoMark size={34} />}
        groups={SIDEBAR_GROUPS.filter(group => group.label !== 'Current Event' || current).map(group => ({
          label: group.label,
          items: group.keys.map(key => SIDEBAR_BY_KEY[key]).filter(Boolean).map(item => ({ ...item,
            active: tab === item.key, icon: <SidebarIcon name={item.icon} />, badge: item.badge ? unread : undefined,
          })),
        }))}
        actions={[
          { key: 'new-event', label: 'New Event', to: '/customer/events/new', icon: sidebarActionIcons.newEvent },
          { key: 'plan-aura', label: 'Plan with Aura+', to: '/customer/aura?new=1', icon: sidebarActionIcons.aura },
        ]}
        account={{ name: user?.fullName || firstName, detail: user?.email, avatar: user?.avatarUrl, to: '/customer/me' }}
        onLogout={logout}
        themeAction={<button type="button" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Light mode' : 'Dark mode'}><Icon name={dark ? 'sun' : 'moon'} size={18} /></button>}
      />

      {/* Main column */}
      <div ref={shellContentRef} className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
        <TopBar user={user} firstName={firstName} unread={unread} logout={logout} />
        {/* Mobile top bar */}
        <header className="md:hidden bg-white dark:bg-[#161926] border-b border-gray-100 dark:border-gray-800 px-3 py-2 flex items-center gap-2 shrink-0">
          <button ref={menuButtonRef} type="button" onClick={() => setMenuOpen(true)} aria-label="Open customer navigation" aria-expanded={menuOpen} aria-controls="customer-navigation" aria-haspopup="dialog" className="h-10 w-10 shrink-0 grid place-items-center rounded-xl text-muted dark:text-slate-300 hover:bg-lavender dark:hover:bg-white/10"><Icon name="menu" size={21} /></button>
          <LogoWord size="text-base" markSize={28} />
          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <ThemeToggleButton />
            <button onClick={() => navigate('/customer/updates')} className="h-10 w-10 shrink-0 grid place-items-center text-muted dark:text-slate-300 relative" aria-label="Updates">
              <Icon name="bell" size={18} />
              {unread > 0 && <span className="absolute -top-1.5 -right-2"><Badge n={unread} /></span>}
            </button>
          </div>
          <button onClick={() => navigate('/customer/me')} className="h-10 w-10 shrink-0 grid place-items-center" aria-label="Profile"><Avatar user={user} firstName={firstName} /></button>
        </header>

        {pathname !== '/customer/me' && <div className="md:hidden customer-mobile-context"><EventSwitcher /></div>}

        {tab === 'aura' ? (
          <main className="flex-1 min-h-0 flex flex-col pb-28 md:pb-0">
            <Suspense fallback={<div role="status" className="p-6 text-muted">Loading Aura+…</div>}><AuraChat firstName={firstName} /></Suspense>
          </main>
        ) : eventLoadError && !canOpenWithoutEventList ? (
          <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 pb-28 md:pb-6">
            <CustomerErrorScreen
              title="We couldn't load your workspace"
              message="There is a temporary issue reaching STARVNT servers from our side. Please try again in a moment, or report it to customer care."
              onRetry={refreshEvents}
            />
          </main>
        ) : (
          <main className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 pb-28 md:pb-6">
            <Suspense fallback={<div role="status" className="p-6 text-muted">Loading your workspace…</div>}><Routes>
              <Route index element={<HomePage firstName={firstName} />} />
              <Route path="events" element={<EventsPage />} />
              <Route path="events/new" element={<ManualPlanPage />} />
              <Route path="events/:id" element={<EventPage />} />
              <Route path="events/:id/requirements" element={<EventPlanPage />} />
              <Route path="events/:id/history" element={<EventHistoryPage />} />
              <Route path="events/:id/services" element={<ServicesPage />} />
              <Route path="events/:id/services/:serviceId" element={<ServiceDetailPage />} />
              <Route path="events/:id/compare" element={<ComparePage />} />
              <Route path="events/:id/quotes" element={<QuotesPage />} />
              <Route path="events/:id/proposals" element={<ProposalPage />} />
              <Route path="events/:id/bookings" element={<BookingsPage />} />
              <Route path="events/:id/bookings/:bookingId" element={<BookingWorkflowPage />} />
              <Route path="events/:id/payments" element={<BookingsPage />} />
              <Route path="events/:id/vendors" element={<VendorsPage />} />
              <Route path="events/:id/event-day" element={<EventDayPage />} />
              <Route path="events/:id/circle" element={<CirclePage />} />
              <Route path="events/:id/collaboration" element={<EventCollaborationPage />} />
              <Route path="events/:id/media" element={<EventMediaPage />} />
              <Route path="events/:id/memory" element={<EventMediaPage memoryView />} />
              <Route path="invitations" element={<CircleInvitationsPage />} />
              <Route path="events/:id/budget" element={<BudgetPage />} />
              <Route path="go/:section" element={<GoToSection />} />
              <Route path="updates" element={<UpdatesPage onRead={refreshUnread} liveStatus={liveStatus} />} />
              <Route path="documents" element={<DocumentsPage />} />
              <Route path="proposals" element={<ProposalPage />} />
              <Route path="proposals/:id" element={<ProposalPage />} />
              <Route path="favorites" element={<FavoritesPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="settings/notifications" element={<NotificationSettingsPage />} />
              <Route path="me" element={<MePage user={user} logout={logout} />} />
              <Route path="reminders" element={<RemindersPage />} />
              <Route path="customer-360" element={<Customer360 />} />
              <Route path="discovery" element={<Discovery />} />
              <Route path="nearby" element={<NearbyServices />} />
              <Route path="*" element={<Navigate to="/customer" replace />} />
            </Routes></Suspense>
          </main>
        )}

        {/* Mobile bottom tab bar with a raised centre Aura+ button */}
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-[#161926] border-t border-gray-100 dark:border-gray-800 grid grid-cols-5 z-20 shadow-[0_-10px_30px_rgba(15,23,42,0.08)] dark:shadow-[0_-10px_30px_rgba(0,0,0,0.35)]" style={{ paddingBottom: 'calc(0.375rem + env(safe-area-inset-bottom))' }}>
          {MOBILE_NAV.map((n) =>
            n.key === 'aura' ? (
              <button key={n.key} onClick={() => navigate(n.to)} aria-current={tab === 'aura' ? 'page' : undefined} className="aura-nav-button relative flex flex-col items-center -mt-5 text-[10px] font-semibold text-primary dark:text-[#c4b5fd]">
                <AuraMark variant="orb" motion size={60} state={tab === 'aura' ? 'active' : 'idle'} />
                {n.label}
              </button>
            ) : (
              <button
                key={n.key}
                onClick={() => navigate(n.to)}
                className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition ${tab === n.key ? 'text-primary dark:text-[#a5b4fc]' : 'text-muted dark:text-slate-400'}`}
              >
                <Icon name={n.icon} size={18} />
                {n.label}
                {n.badge && <span className="absolute top-1 left-1/2 ml-1.5"><Badge n={unread} /></span>}
              </button>
            )
          )}
        </nav>
      </div>
    </div>
  );
}

/* ── Portal shell (reference screen set 4) ─────────────────────────────── */
export default function CustomerPortal() {
  const { user } = useExternalAuth();
  return (
    <CurrentEventProvider key={user?.id || user?._id || 'guest'}>
      <Shell />
    </CurrentEventProvider>
  );
}
