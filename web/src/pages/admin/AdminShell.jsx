import '../../workspace.css';
import './adminResponsive.css';
import { Routes, Route, NavLink, Navigate, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { lazy, Suspense, useState, useEffect, useRef, useCallback } from 'react';
import { useAdminAuth } from '../../auth/AdminAuthContext.jsx';
import { useTheme } from '../../lib/ThemeContext.jsx';
import { adminApi } from '../../lib/api.js';
import Icon from '../../components/Icon.jsx';
import { LogoWord } from '../../components/ui.jsx';
import Dashboard from './Dashboard.jsx';
import Notifications from './Notifications.jsx';
import { loadAdminNotifications, notificationReadKey } from '../../lib/adminNotifications.js';

const BookingWorkflow = lazy(() => import('../../components/BookingWorkflow.jsx'));
const VendorCompliance = lazy(() => import('./VendorCompliance.jsx'));
const RevenueCrm = lazy(() => import('./RevenueCrm.jsx'));
const ProductMetrics = lazy(() => import('./ProductMetrics.jsx'));
const ExperienceControls = lazy(() => import('./ExperienceControls.jsx'));
const DiscoveryRewardsAdmin = lazy(() => import('./DiscoveryRewardsAdmin.jsx'));
const AcademyAdmin = lazy(() => import('./AcademyAdmin.jsx'));
const GrowthMeetingsAdmin = lazy(() => import('./GrowthMeetingsAdmin.jsx'));
const Foundation = lazy(() => import('./Foundation.jsx'));
const ExternalBookingRegistry = lazy(() => import('./ExternalBookingRegistry.jsx'));
const Availability = lazy(() => import('./Availability.jsx'));
const ModuleTable = lazy(() => import('./ModuleTable.jsx'));
const UsersAccess = lazy(() => import('./UsersAccess.jsx'));
const AuditLogs = lazy(() => import('./AuditLogs.jsx'));
const Operations = lazy(() => import('./Operations.jsx'));
const WeddingOffers = lazy(() => import('./WeddingOffers.jsx'));
const Finance = lazy(() => import('./Finance.jsx'));

/**
 * Core Admin shell — light theme per the Complete Screen Set.
 * Navigation is generated from the signed-in admin's permissions
 * (UX only; every API enforces permissions itself on the backend).
 */
const MODULES = [
  { path: 'dashboard', label: 'Dashboard', icon: 'dashboard', anyOf: null },
  { path: 'notifications', label: 'Notifications', icon: 'bell', anyOf: null },
  { path: 'customers', label: 'Customers', icon: 'customers', anyOf: ['customers.read'] },
  { path: 'external-bookings', label: 'External Bookings', icon: 'bookings', anyOf: ['vendors.read'] },
  { path: 'availability', label: 'Availability & External Commitments', icon: 'calendar', anyOf: ['vendors.read'] },
  { path: 'vendors', label: 'Vendors', icon: 'vendors', anyOf: ['vendors.read'] },
  { path: 'vendor-compliance', label: 'Vendor compliance', icon: 'documents', anyOf: ['vendorCompliance.read'] },
  { path: 'events', label: 'Events', icon: 'events', anyOf: ['events.read'] },
  { path: 'bookings', label: 'Bookings', icon: 'bookings', anyOf: ['bookings.read'] },
  { path: 'wedding-offers', label: 'Wedding Lucky Coupons', icon: 'star', anyOf: ['financeCoupons.read', 'financeCoupons.manage'] },
  { path: 'finance', label: 'Finance', icon: 'payments', anyOf: ['payments.read', 'settlements.read', 'financePolicies.read', 'financeCoupons.read', 'settings.read'] },
  { path: 'execution', label: 'Service review', icon: 'bookings', anyOf: ['operations.read', 'operations.manage', 'bookings.read', 'settlements.read', 'payments.refund', 'settlements.release', 'settlements.approve'] },
  { path: 'crm', label: 'Revenue CRM', icon: 'customers', anyOf: ['leads.read'] },
  { path: 'operations', label: 'Operations', icon: 'operations', anyOf: ['execution.read', 'automation.read'] },
  { path: 'product-outcomes', label: 'Product outcomes', icon: 'reports', anyOf: ['analytics.read', 'reports.read'] },
  { path: 'reports', label: 'Reports', icon: 'reports', anyOf: ['analytics.read', 'reports.read'] },
  { path: 'automation', label: 'Automation', icon: 'automation', anyOf: ['automation.read'] },
  { path: 'users', label: 'Users & Access', icon: 'access', superOnly: true },
  { path: 'audit', label: 'Audit Logs', icon: 'audit', anyOf: ['audit.read'] },
  { path: 'foundation', label: 'Data & identity', icon: 'access', anyOf: ['privacy.read', 'identity.read', 'bookings.reconcile'] },
  { path: 'experience', label: 'Customer experience', icon: 'customers', anyOf: ['reviews.read', 'issues.read', 'growth.read', 'growth.manage', 'customerContacts.read'] },
  { path: 'discovery-rewards', label: 'Discovery & rewards', icon: 'star', anyOf: ['discovery.review', 'growth.read', 'growth.manage', 'analytics.read'] },
  { path: 'academy', label: 'Partner Academy', icon: 'documents', anyOf: ['academy.read', 'academy.edit', 'academy.publish'] },
  { path: 'growth-meetings', label: 'Growth Meetings', icon: 'calendar', anyOf: ['growthMeetings.read', 'growthMeetings.schedule', 'growthMeetings.run'] },
  { path: 'settings', label: 'Settings', icon: 'settings', anyOf: ['settings.read'] },
];


const MAIN_ADMIN_SECTIONS = [
  { label: 'Workspace', paths: ['dashboard', 'customers', 'vendors', 'events', 'bookings', 'finance', 'wedding-offers', 'external-bookings', 'availability'] },
  { label: 'Administration', paths: ['users', 'audit', 'settings'] },
];
const SEARCHABLE_MODULES = ['vendors', 'customers', 'events', 'bookings'];

export default function AdminShell() {
  const { admin, logout, can } = useAdminAuth();
  const { dark, toggle: toggleTheme } = useTheme();
  const [navOpen, setNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [readState, setReadState] = useState({ owner: '', keys: [] });
  const notificationRequest = useRef(0);
  const accessKey = JSON.stringify([admin.id, admin.role, admin.roleKey, admin.permissions]);
  const readStorageKey = `starvnt-admin-notifications-read:${admin.id}`;
  const readKeys = readState.owner === readStorageKey ? readState.keys : [];
  const notificationItems = notifications.map((item) => ({ ...item, read: readKeys.includes(notificationReadKey(item)) }));

  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const visible = MODULES.filter((m) => {
    if (m.superOnly) return admin.role === 'SUPER_ADMIN';
    if (!m.anyOf) return true;
    return m.anyOf.some((p) => can(p));
  });
  const activeModule = visible.find(m => location.pathname === `/admin/${m.path}` || location.pathname.startsWith(`/admin/${m.path}/`));
  const sidebarSections = admin.role === 'SUPER_ADMIN'
    ? MAIN_ADMIN_SECTIONS.map(({ label, paths }) => ({
        label,
        items: paths.map(path => visible.find(module => module.path === path)).filter(Boolean),
      }))
    : [{ label: 'Workspace', items: visible }];
  const activeModuleSearchable = SEARCHABLE_MODULES.includes(activeModule?.path);
  const searchModule = activeModuleSearchable
    ? activeModule
    : SEARCHABLE_MODULES.map(path => visible.find(module => module.path === path)).find(Boolean);
  const searchPath = searchModule ? `/admin/${searchModule.path}` : '';
  const currentSearch = searchParams.get('search') || '';
  const [topbarSearch, setTopbarSearch] = useState(currentSearch);

  useEffect(() => {
    setTopbarSearch(currentSearch);
  }, [currentSearch]);

  function handleTopbarSearch(e) {
    e.preventDefault();
    applySearch(topbarSearch.trim());
  }

  function applySearch(query) {
    if (!searchPath) return;
    const params = new URLSearchParams(location.pathname === searchPath ? searchParams : '');
    if (query) params.set('search', query);
    else params.delete('search');
    const nextQuery = params.toString();
    navigate(searchPath + (nextQuery ? `?${nextQuery}` : ''));
  }

  const loadNotifications = useCallback(async () => {
    const request = ++notificationRequest.current;
    setNotificationsLoading(true);
    setNotificationError('');
    try {
      const { items, incomplete } = await loadAdminNotifications(can, (path) => adminApi.call(path));
      if (request !== notificationRequest.current) return;
      setNotifications(items);
      if (incomplete) setNotificationError('Some notification sources could not be loaded. Try Refresh.');
    } catch {
      if (request === notificationRequest.current) setNotificationError('Notifications could not be loaded. Try Refresh.');
    } finally {
      if (request === notificationRequest.current) setNotificationsLoading(false);
    }
  }, [accessKey]);

  function markRead(items) {
    setReadState((previous) => {
      const keys = [...new Set([...(previous.owner === readStorageKey ? previous.keys : []), ...items.map(notificationReadKey)])].slice(-500);
      try { localStorage.setItem(readStorageKey, JSON.stringify(keys)); } catch { /* Read state still works for this session. */ }
      return { owner: readStorageKey, keys };
    });
  }

  function openNotifications() {
    if (!notificationsOpen) loadNotifications();
    setNotificationsOpen(!notificationsOpen);
  }

  function goNotification(item) {
    markRead([item]);
    setNotificationsOpen(false);
    navigate(item.to);
  }

  useEffect(() => {
    let keys = [];
    try {
      const stored = JSON.parse(localStorage.getItem(readStorageKey) || '[]');
      if (Array.isArray(stored)) keys = stored.filter((key) => typeof key === 'string').slice(-500);
    } catch { /* Ignore unavailable or malformed local storage. */ }
    setReadState({ owner: readStorageKey, keys });
  }, [readStorageKey]);

  useEffect(() => {
    setNotifications([]);
    setNotificationsOpen(false);
    loadNotifications();
    const refresh = () => { if (document.visibilityState === 'visible') loadNotifications(); };
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      ++notificationRequest.current;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [loadNotifications]);

  const sidebarSurface = dark
    ? 'border-slate-800/80 bg-slate-950'
    : 'border-gray-200 bg-white';
  const sidebarHeaderBorder = dark ? 'border-slate-900' : 'border-gray-100';
  const sidebarFooterBorder = dark ? 'border-slate-800' : 'border-gray-100';
  const navIdle = dark
    ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
    : 'text-slate-600 hover:bg-lavender hover:text-navy';
  const navActive = dark
    ? 'bg-primary text-white shadow-lg shadow-primary/30'
    : 'bg-primary-soft text-primary shadow-sm ring-1 ring-primary/10';
  const utilityButton = dark
    ? 'text-slate-400 hover:bg-slate-900 hover:text-slate-200'
    : 'text-slate-600 hover:bg-lavender hover:text-navy';
  const notificationCount = notificationItems.filter((item) => !item.read).length;

  return (
    <div className="h-dvh overflow-hidden bg-[#f5f6fb] dark:bg-[#0f1117] flex">
      {navOpen && <div className="fixed inset-0 bg-navy/40 z-30 lg:hidden" onClick={() => setNavOpen(false)} />}

      {/* Sidebar */}
      <aside id="admin-navigation-drawer" className={`fixed lg:sticky top-0 h-dvh z-40 w-64 max-w-[85vw] shrink-0 border-r ${sidebarSurface} flex flex-col transform transition-transform lg:visible lg:translate-x-0 ${navOpen ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'}`}>
        <div className={`px-6 py-5 flex items-center justify-between border-b ${sidebarHeaderBorder}`}>
          <LogoWord sub="Admin" light={dark} />
          <button
            onClick={() => setNavOpen(false)}
            className={`lg:hidden w-10 h-10 rounded-lg grid place-items-center transition ${utilityButton}`}
            aria-label="Close navigation"
          >
            <Icon name="close" size={16} />
          </button>
        </div>
        <nav aria-label="Admin navigation" className="admin-sidebar-nav flex-1 overflow-y-auto px-4 py-4 space-y-5">
          {sidebarSections.map(({ label, items }) => (
            <section key={label} aria-label={label} className="space-y-1">
              <h2 className="px-3 pb-1 text-[11px] font-semibold text-muted">{label}</h2>
              {items.map((m) => (
                  <NavLink
                    key={m.path}
                    to={`/admin/${m.path}`}
                    onClick={() => setNavOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition duration-200 ${isActive ? navActive : navIdle}`
                    }
                  >
                    <Icon name={m.icon} size={18} />
                    <span>{m.label}</span>
                    {m.path === 'notifications' && notificationCount > 0 && <span className="ml-auto rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-bold">{notificationCount}</span>}
                  </NavLink>
              ))}
            </section>
          ))}
        </nav>
        <div className={`p-4 border-t ${sidebarFooterBorder} flex flex-col gap-2`}>
          <button
            onClick={toggleTheme}
            className={`w-full rounded-xl px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 transition cursor-pointer ${utilityButton}`}
            title={dark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            <Icon name={dark ? 'sun' : 'moon'} size={18} />
            <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button onClick={logout} className={`w-full rounded-xl px-4 py-2.5 text-[13px] font-semibold flex items-center gap-3 cursor-pointer transition ${dark ? 'text-slate-400 hover:bg-slate-900 hover:text-red-400' : 'text-slate-600 hover:bg-rose-50 hover:text-red-600'}`}>
            <Icon name="logout" size={18} />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topbar */}
        <header className="admin-topbar shrink-0 bg-white/90 backdrop-blur sticky top-0 z-20 border-b border-gray-100 px-3 sm:px-6 py-2.5 flex flex-wrap items-center gap-x-2 gap-y-2 sm:gap-x-3">
          <button
            type="button"
            className="lg:hidden grid size-11 shrink-0 place-items-center rounded-xl text-ink/70 hover:bg-lavender"
            onClick={() => setNavOpen(true)}
            aria-label="Open admin navigation"
            aria-expanded={navOpen}
            aria-controls="admin-navigation-drawer"
          >
            <Icon name="menu" size={20} />
          </button>
          <div className="min-w-0 flex-1 lg:flex-none">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-muted">Admin Panel</div>
            <div className="text-sm font-extrabold text-navy">{activeModule?.label || 'Dashboard'}</div>
          </div>
          {searchModule && (
            <form role="search" onSubmit={handleTopbarSearch} className={`order-last basis-full sm:order-none sm:basis-auto sm:flex-1 max-w-xl min-w-0 items-center gap-2 bg-lavender rounded-xl px-3 py-2 text-sm text-muted ${activeModuleSearchable || !activeModule || activeModule.path === 'dashboard' ? 'flex' : 'hidden sm:flex'}`}>
              <Icon name="search" size={16} />
              <input
                type="search"
                aria-label={`Search ${searchModule.label.toLowerCase()}`}
                value={topbarSearch}
                onChange={(e) => setTopbarSearch(e.target.value)}
                className="bg-transparent min-w-0 flex-1 outline-none placeholder:text-muted/70 text-navy"
                placeholder={`Search ${searchModule.label.toLowerCase()}`}
              />
              {topbarSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setTopbarSearch('');
                    applySearch('');
                  }}
                  className="text-muted hover:text-navy text-xs font-bold px-1 cursor-pointer"
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </form>
          )}
          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <div className="relative">
              <button
                type="button"
                onClick={openNotifications}
                className="relative size-11 grid place-items-center rounded-xl hover:bg-lavender text-ink/60"
                aria-label={`Notifications, ${notificationCount} unread`}
                aria-expanded={notificationsOpen}
              >
                <Icon name="bell" size={18} />
                {notificationCount > 0 ? (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-extrabold grid place-items-center">
                    {notificationCount > 99 ? '99+' : notificationCount}
                  </span>
                ) : null}
              </button>
              {notificationsOpen && (
                <div className="admin-notification-panel right-0 w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-gray-100 bg-white shadow-2xl shadow-navy/10 z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-extrabold text-navy">Admin Notifications</div>
                      <div className="text-[10px] text-muted">{notificationCount} unread · Updates for your role</div>
                    </div>
                    <button
                      type="button"
                      onClick={loadNotifications}
                      disabled={notificationsLoading}
                      className="text-[11px] font-bold text-primary hover:text-primary-dark disabled:opacity-50"
                    >
                      Refresh
                    </button>
                  </div>
                  <div className="max-h-96 overflow-y-auto">
                    {notificationsLoading ? (
                      <div className="px-4 py-5 text-xs text-muted">Loading notifications...</div>
                    ) : notificationItems.length ? (
                      notificationItems.slice(0, 6).map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => goNotification(item)}
                          className="w-full text-left px-4 py-3 flex gap-3 hover:bg-lavender/60 border-b border-gray-50 last:border-b-0 transition"
                        >
                          <span
                            className={`mt-1 w-2.5 h-2.5 rounded-full shrink-0 ${
                              item.read ? 'bg-slate-400/40' : item.tone === 'rose'
                                ? 'bg-rose-500'
                                : item.tone === 'amber'
                                ? 'bg-amber-500'
                                : item.tone === 'blue'
                                ? 'bg-sky-500'
                                : item.tone === 'violet'
                                ? 'bg-primary'
                                : 'bg-slate-400'
                            }`}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-extrabold text-navy leading-5">{item.title}</span>
                            <span className="block text-[11px] text-muted leading-4 truncate">{item.body}</span>
                          </span>
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-5 text-xs text-muted">{notificationError || 'No admin notifications right now.'}</div>
                    )}
                  </div>
                  {notificationError && notificationItems.length > 0 && <p role="alert" className="px-4 py-2 text-xs text-amber-600 dark:text-amber-300">{notificationError}</p>}
                  <div className="flex justify-between gap-3 border-t border-gray-100 px-4 py-3 text-xs font-bold text-primary">
                    <button onClick={() => { setNotificationsOpen(false); navigate('/admin/notifications'); }}>View all notifications →</button>
                    <button disabled={!notificationCount} className="disabled:opacity-40" onClick={() => markRead(notificationItems)}>Mark all read</button>
                  </div>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2.5 pl-2">
              {admin.avatarUrl ? (
                <img src={admin.avatarUrl} alt="Admin" className="w-9 h-9 rounded-full object-cover shrink-0 border border-gray-200" />
              ) : (
                <div className="w-9 h-9 rounded-full bg-gradient-to-br from-primary to-primary-dark text-white grid place-items-center text-sm font-bold shrink-0">
                  {admin.fullName.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}
                </div>
              )}
              <div className="hidden xl:block">
                <div className="text-[13px] font-bold leading-tight">{admin.fullName}</div>
                <div className="text-[10px] text-muted">{admin.role === 'SUPER_ADMIN' ? 'Super Admin' : 'Admin'}</div>
              </div>
              <button onClick={logout} className="hidden md:inline text-[11px] text-muted hover:text-ink ml-1 cursor-pointer">Sign out</button>
            </div>
          </div>
        </header>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-4 sm:px-6 lg:px-8 lg:py-6">
          <div className="admin-workspace mx-auto min-w-0 w-full max-w-[1500px] pb-8">
            <Suspense fallback={<p role="status" className="text-sm text-muted">Loading workspace…</p>}>
              <Routes>
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<Dashboard />} />
                <Route path="notifications" element={<Notifications items={notificationItems} loading={notificationsLoading} error={notificationError} refresh={loadNotifications} open={goNotification} markAllRead={() => markRead(notificationItems)} />} />
                <Route path="customers" element={<ModuleTable kind="customers" />} />
                <Route path="external-bookings" element={<ExternalBookingRegistry />} />
                <Route path="availability" element={<Availability />} />
                <Route path="vendors" element={<ModuleTable kind="vendors" />} />
                <Route path="vendor-compliance" element={<VendorCompliance />} />
                <Route path="events" element={<ModuleTable kind="events" />} />
                <Route path="bookings" element={<ModuleTable kind="bookings" />} />
                <Route path="wedding-offers" element={<WeddingOffers />} />
                <Route path="finance" element={<Finance />} />
                <Route path="payments" element={<Navigate to="/admin/finance" replace />} />
                <Route path="operations" element={<Operations />} />
                <Route path="execution" element={<BookingWorkflow admin />} />
                <Route path="crm" element={<RevenueCrm />} />
                <Route path="product-outcomes" element={<ProductMetrics />} />
                <Route path="reports" element={<ModuleTable kind="reports" />} />
                <Route path="automation" element={<ModuleTable kind="automation" />} />
                <Route path="coupons" element={<Navigate to="/admin/finance?view=coupons" replace />} />
                <Route path="users" element={<UsersAccess />} />
                <Route path="audit" element={<AuditLogs />} />
                <Route path="foundation" element={<Foundation />} />
                <Route path="experience" element={<ExperienceControls />} />
                <Route path="discovery-rewards" element={<DiscoveryRewardsAdmin />} />
                <Route path="academy" element={<AcademyAdmin />} />
                <Route path="growth-meetings" element={<GrowthMeetingsAdmin />} />
                <Route path="settings" element={<ModuleTable kind="settings" />} />
              </Routes>
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  );
}
