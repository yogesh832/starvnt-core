import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Crown,
  Gift,
  Globe2,
  Palette,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Store,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest, formatBytes, type WeddingThemeItem } from '../lib/api';
import { AdminEnterprisePanels } from './AdminEnterprisePanels';
import { AdminSeoGeoPanel } from './AdminSeoGeoPanel';
import { AdminRewardsPanel } from './rewards/AdminRewardsPanel';

interface SuperAdminViewProps {
  token: string | null;
}

interface OverviewStats {
  totalClients: number;
  suspendedClients: number;
  totalWorkspaces: number;
  publishedWeddings: number;
  totalRsvps: number;
  totalBlessings: number;
  pendingModeration: number;
  totalMediaAssets: number;
  totalStorageBytes: number;
  totalVisits: number;
  totalEvents?: number;
  publishedEvents?: number;
  totalEventRegistrations?: number;
  totalAiCalls?: number;
  totalAiTokens?: number;
  totalVendors?: number;
  verifiedVendors?: number;
  totalBookings?: number;
  pendingOrders?: number;
  openIncidents?: number;
  activeEntitlements?: number;
}

interface AdminEventRow {
  id: string;
  slug: string;
  categoryKey: string;
  titleEn: string;
  status: string;
  visibility: string;
  enabledLocales: string[];
  owner: { id: string; name: string; email: string };
  counts: { registrations: number; translations: number; mediaAssets: number };
  updatedAt: string;
}

interface AdminCategoryRow {
  id: string;
  key: string;
  group: string;
  label: string;
  description: string;
  rsvpMode: string;
  defaultThemeFamily: string;
}

interface AiUsageLogRow {
  id: string;
  provider: string;
  model: string;
  operation: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  status: string;
  errorMessage: string;
  createdAt: string;
  user: { name: string; email: string } | null;
  event: { slug: string; titleEn: string } | null;
}

interface AdminClientRow {
  id: string;
  name: string;
  email: string;
  phoneE164: string | null;
  emailVerified: boolean;
  isSuspended: boolean;
  createdAt: string;
  weddings: Array<{
    id: string;
    slug: string;
    status: string;
    visibility: string;
    customDomain: string | null;
    _count: { rsvps: number; mediaAssets: number };
  }>;
}

interface AdminWeddingRow {
  id: string;
  slug: string;
  customDomain: string | null;
  status: string;
  visibility: string;
  coupleLabel: string;
  owner: { id: string; name: string; email: string; isSuspended: boolean };
  theme: { key: string; nameBn: string; nameEn: string };
  subscription: { plan: string; status: string; storageQuotaBytes: number; customDomainEnabled: boolean } | null;
  storageUsedBytes: number;
  counts: { rsvps: number; blessings: number; guestUploads: number };
  updatedAt: string;
}

interface AuditLogRow {
  id: string;
  action: string;
  metadataJson: string;
  createdAt: string;
  actor: { name: string; email: string; role: string } | null;
  wedding: { slug: string } | null;
}

interface SystemErrorRow {
  id: string;
  method: string;
  route: string;
  statusCode: number;
  message: string;
  createdAt: string;
}

export function SuperAdminView({ token }: SuperAdminViewProps) {
  const [tab, setTab] = useState<
    | 'overview'
    | 'welcome-rewards'
    | 'events'
    | 'services'
    | 'vendors'
    | 'finance'
    | 'governance'
    | 'seo-geo'
    | 'categories'
    | 'ai'
    | 'clients'
    | 'workspaces'
    | 'themes'
    | 'moderation'
    | 'audit'
  >('overview');
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [clients, setClients] = useState<AdminClientRow[]>([]);
  const [weddings, setWeddings] = useState<AdminWeddingRow[]>([]);
  const [adminEvents, setAdminEvents] = useState<AdminEventRow[]>([]);
  const [customCategories, setCustomCategories] = useState<AdminCategoryRow[]>([]);
  const [aiLogs, setAiLogs] = useState<AiUsageLogRow[]>([]);
  const [themes, setThemes] = useState<WeddingThemeItem[]>([]);
  const [modBlessings, setModBlessings] = useState<Array<{ id: string; authorName: string; message: string; status: string; wedding: { slug: string } }>>([]);
  const [modUploads, setModUploads] = useState<Array<{ id: string; uploaderName: string; caption: string; status: string; wedding: { slug: string }; mediaAsset: { url: string; originalName: string } }>>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [systemErrors, setSystemErrors] = useState<SystemErrorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  // New Custom Category Form
  const [catKey, setCatKey] = useState('');
  const [catLabel, setCatLabel] = useState('');
  const [catGroup, setCatGroup] = useState<'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT' | 'CUSTOM'>('CUSTOM');
  const [catRsvpMode, setCatRsvpMode] = useState<'PERSONAL_RSVP' | 'CORPORATE_REGISTRATION' | 'ENTERTAINMENT_TICKETS'>('PERSONAL_RSVP');
  const [catDesc, setCatDesc] = useState('');

  // New Theme form
  const [newThemeKey, setNewThemeKey] = useState('');
  const [newThemeBn, setNewThemeBn] = useState('');
  const [newThemeEn, setNewThemeEn] = useState('');
  const [newThemePrimary, setNewThemePrimary] = useState('#7B1E32');
  const [newThemeAccent, setNewThemeAccent] = useState('#C9A24B');

  // Workspace domain/quota editor state
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [editDomain, setEditDomain] = useState('');
  const [editPlan, setEditPlan] = useState<'STARTER' | 'ROYAL' | 'HERITAGE_CUSTOM'>('ROYAL');
  const [editQuotaMb, setEditQuotaMb] = useState(500);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, cl, ws, evs, cats, ai, th, mod, au, er] = await Promise.all([
        apiRequest<OverviewStats>('/api/admin/overview', { token }),
        apiRequest<{ clients: AdminClientRow[] }>('/api/admin/clients', { token }),
        apiRequest<{ weddings: AdminWeddingRow[] }>('/api/admin/weddings', { token }),
        apiRequest<{ events: AdminEventRow[] }>('/api/admin/events', { token }),
        apiRequest<{ categories: AdminCategoryRow[] }>('/api/admin/categories', { token }),
        apiRequest<{ logs: AiUsageLogRow[] }>('/api/admin/ai-usage', { token }),
        apiRequest<{ themes: WeddingThemeItem[] }>('/api/admin/themes', { token }),
        apiRequest<{ blessings: typeof modBlessings; guestUploads: typeof modUploads }>('/api/admin/moderation', { token }),
        apiRequest<{ logs: AuditLogRow[] }>('/api/admin/audit-logs', { token }),
        apiRequest<{ errors: SystemErrorRow[] }>('/api/admin/system-errors', { token }),
      ]);
      if (ov.ok && ov.data) setOverview(ov.data);
      if (cl.ok && cl.data) setClients(cl.data.clients);
      if (ws.ok && ws.data) setWeddings(ws.data.weddings);
      if (evs.ok && evs.data) setAdminEvents(evs.data.events);
      if (cats.ok && cats.data) setCustomCategories(cats.data.categories);
      if (ai.ok && ai.data) setAiLogs(ai.data.logs);
      if (th.ok && th.data) setThemes(th.data.themes);
      if (mod.ok && mod.data) {
        setModBlessings(mod.data.blessings);
        setModUploads(mod.data.guestUploads);
      }
      if (au.ok && au.data) setAuditLogs(au.data.logs);
      if (er.ok && er.data) setSystemErrors(er.data.errors);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function toggleClientSuspension(client: AdminClientRow) {
    const res = await apiRequest(`/api/admin/clients/${client.id}/status`, {
      method: 'PATCH',
      token,
      body: { isSuspended: !client.isSuspended },
    });
    if (res.ok) {
      setFeedback(`${client.email} ${!client.isSuspended ? 'suspended' : 'restored'}.`);
      await loadAll();
    }
  }

  async function saveWorkspaceUpdate(id: string) {
    const res = await apiRequest(`/api/admin/weddings/${id}`, {
      method: 'PATCH',
      token,
      body: {
        customDomain: editDomain.trim() || null,
        plan: editPlan,
        storageQuotaMb: editQuotaMb,
        customDomainEnabled: Boolean(editDomain.trim()),
      },
    });
    if (res.ok) {
      setEditingWsId(null);
      setFeedback('Workspace settings saved.');
      await loadAll();
    } else {
      setFeedback(res.error?.message || 'Unable to update workspace.');
    }
  }

  async function toggleThemeActive(theme: WeddingThemeItem) {
    const res = await apiRequest(`/api/admin/themes/${theme.id}`, {
      method: 'PATCH',
      token,
      body: { isActive: !theme.isActive },
    });
    if (res.ok) await loadAll();
  }

  async function createTheme(e: FormEvent) {
    e.preventDefault();
    const res = await apiRequest('/api/admin/themes', {
      method: 'POST',
      token,
      body: {
        key: newThemeKey.trim().toLowerCase(),
        nameBn: newThemeBn.trim(),
        nameEn: newThemeEn.trim(),
        descriptionBn: 'কাস্টম বাংলা বিবাহের থিম',
        descriptionEn: 'Custom Bengali wedding theme curated by StarVnt.',
        motifStyle: 'alpana-royal',
        palette: {
          bg: '#FBF7F0',
          surface: '#FFFDF8',
          primary: newThemePrimary,
          secondary: '#8A5A2B',
          accent: newThemeAccent,
          ink: '#2A1D18',
          muted: '#6E5B52',
          border: '#E4D5BE',
        },
      },
    });
    if (res.ok) {
      setNewThemeKey('');
      setNewThemeBn('');
      setNewThemeEn('');
      setFeedback('New Bengali theme added.');
      await loadAll();
    } else {
      setFeedback(res.error?.message || 'Failed to add theme.');
    }
  }

  async function moderateItem(type: 'blessing' | 'upload', id: string, status: 'APPROVED' | 'REJECTED') {
    await apiRequest(`/api/admin/moderation/${type}/${id}`, { method: 'PATCH', token, body: { status } });
    await loadAll();
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#0C0B0A] text-[#FAF6EE]">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-[rgba(201,162,75,0.2)] pb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.2em] text-[#C9A24B] uppercase">
              <Crown className="h-3.5 w-3.5" /> StarVnt Entertainment · Super Admin Panel
            </div>
            <h1 className="font-editorial mt-1 text-3xl text-[#FAF6EE]">Platform Governance &amp; Live Operations</h1>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#151311] px-3.5 py-2 text-xs text-[#D8CFC2] hover:border-[#C9A24B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Live Data
          </button>
        </div>

        {feedback && (
          <div className="mb-5 flex items-center justify-between rounded-md border border-[rgba(201,162,75,0.35)] bg-[#1A1713] px-4 py-2.5 text-xs text-[#E5C77B]">
            <span>{feedback}</span>
            <button type="button" onClick={() => setFeedback(null)}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Section Navigation */}
        <div className="mb-6 flex flex-wrap gap-2 border-b border-white/10 pb-3 text-xs font-medium">
          {[
            { id: 'overview', label: 'Overview', icon: Activity },
            { id: 'welcome-rewards', label: 'Welcome Rewards', icon: Gift },
            { id: 'services', label: 'Services Catalog', icon: Store },
            { id: 'vendors', label: 'Vendors & KYC', icon: ShieldCheck },
            { id: 'finance', label: 'Finance & Ledger', icon: Wallet },
            { id: 'governance', label: 'Governance & RBAC', icon: Settings },
            { id: 'seo-geo', label: 'Search & GEO', icon: Search },
            { id: 'events', label: `EventVerse (${adminEvents.length})`, icon: Globe2 },
            { id: 'categories', label: `Categories (${customCategories.length})`, icon: Palette },
            { id: 'ai', label: `Aura+ AI (${aiLogs.length})`, icon: Activity },
            { id: 'clients', label: `Clients (${clients.length})`, icon: Users },
            { id: 'workspaces', label: `Weddings (${weddings.length})`, icon: Globe2 },
            { id: 'themes', label: `Themes (${themes.length})`, icon: Palette },
            { id: 'moderation', label: `Moderation (${modBlessings.length + modUploads.length})`, icon: ShieldAlert },
            { id: 'audit', label: `Audit & Errors (${systemErrors.length})`, icon: AlertTriangle },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 transition ${
                  tab === item.id
                    ? 'bg-[#C9A24B] font-semibold text-[#0C0B0A]'
                    : 'bg-[#151311] text-[#B6AA99] hover:text-[#FAF6EE]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {item.label}
              </button>
            );
          })}
        </div>

        {/* OVERVIEW */}
        {tab === 'overview' && overview && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'EventVerse Events', value: overview.totalEvents || 0, sub: `${overview.publishedEvents || 0} published live` },
              { label: 'Event Registrations', value: overview.totalEventRegistrations || 0, sub: `+ ${overview.totalRsvps} wedding RSVPs` },
              { label: 'Verified Vendors', value: overview.verifiedVendors || 0, sub: `of ${overview.totalVendors || 0} onboarded partners` },
              { label: 'Confirmed Bookings', value: overview.totalBookings || 0, sub: `${overview.activeEntitlements || 0} active workspace entitlements` },
              { label: 'Pending Payment Orders', value: overview.pendingOrders || 0, sub: `${overview.openIncidents || 0} open event incidents` },
              { label: 'Aura+ AI Requests', value: overview.totalAiCalls || 0, sub: `${(overview.totalAiTokens || 0).toLocaleString()} total tokens` },
              { label: 'Registered Clients', value: overview.totalClients, sub: `${overview.suspendedClients} suspended` },
              { label: 'Published Weddings', value: overview.publishedWeddings, sub: `of ${overview.totalWorkspaces} workspaces` },
              { label: 'Real Storage Used', value: formatBytes(overview.totalStorageBytes), sub: `${overview.totalMediaAssets} verified files` },
              { label: 'Total Live Visits', value: overview.totalVisits, sub: 'Privacy-first counters' },
              { label: 'Pending Moderation', value: overview.pendingModeration, sub: 'Wishes & guest photos' },
            ].map((card) => (
              <div key={card.label} className="sv-card p-5">
                <div className="text-[11px] font-semibold tracking-wider text-[#9C9080] uppercase">{card.label}</div>
                <div className="font-mono-tabular mt-2 text-3xl font-semibold text-[#FAF6EE]">{card.value}</div>
                <div className="mt-1 text-xs text-[#B6AA99]">{card.sub}</div>
              </div>
            ))}
          </div>
        )}

        {/* WELCOME REWARDS & OFFICE LUCKY COUPON CAMPAIGN */}
        {tab === 'welcome-rewards' && <AdminRewardsPanel token={token} onFeedback={setFeedback} />}

        {/* ENTERPRISE ADMIN OS PANELS */}
        {(tab === 'services' || tab === 'vendors' || tab === 'finance' || tab === 'governance') && (
          <AdminEnterprisePanels token={token} section={tab} onFeedback={setFeedback} />
        )}

        {/* SEARCH EVERYWHERE, SEO & GEO CONSOLE */}
        {tab === 'seo-geo' && <AdminSeoGeoPanel token={token} onFeedback={setFeedback} />}

        {/* EVENTVERSE EVENTS */}
        {tab === 'events' && (
          <div className="space-y-3">
            {adminEvents.length === 0 ? (
              <div className="sv-card p-8 text-center text-xs text-[#9C9080]">No EventVerse events created yet.</div>
            ) : (
              adminEvents.map((ev) => (
                <div key={ev.id} className="sv-card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="text-sm font-semibold text-[#FAF6EE]">
                      {ev.titleEn} <span className="text-[10px] text-[#C6A64F] uppercase">[{ev.categoryKey}]</span>
                    </div>
                    <div className="mt-0.5 text-xs text-[#9C9080]">
                      Owner: {ev.owner.name} ({ev.owner.email}) · Locales: {ev.enabledLocales.join(', ').toUpperCase()}
                    </div>
                    <div className="font-mono-tabular mt-1 text-xs text-[#E5C77B]">
                      /e/{ev.slug} · {ev.status} · {ev.counts.registrations} Regs · {ev.counts.translations} Translations
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {ev.status === 'PUBLISHED' && (
                      <a
                        href={`/e/${ev.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded border border-[rgba(201,162,75,0.4)] px-3 py-1.5 text-xs text-[#E5C77B]"
                      >
                        View Live
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus = ev.status === 'PUBLISHED' ? 'UNPUBLISHED' : 'PUBLISHED';
                        await apiRequest(`/api/admin/events/${ev.id}`, { method: 'PATCH', token, body: { status: nextStatus } });
                        setFeedback(`Event /e/${ev.slug} set to ${nextStatus}.`);
                        await loadAll();
                      }}
                      className="rounded bg-[#1D1A17] px-3 py-1.5 text-xs text-[#FAF6EE]"
                    >
                      {ev.status === 'PUBLISHED' ? 'Unpublish' : 'Set Published'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* CUSTOM CATEGORY REGISTRY */}
        {tab === 'categories' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await apiRequest('/api/admin/categories', {
                  method: 'POST',
                  token,
                  body: {
                    key: catKey.trim().toLowerCase(),
                    label: catLabel.trim(),
                    group: catGroup,
                    rsvpMode: catRsvpMode,
                    description: catDesc.trim(),
                  },
                });
                if (res.ok) {
                  setCatKey('');
                  setCatLabel('');
                  setCatDesc('');
                  setFeedback('Custom event category registered live.');
                  await loadAll();
                } else {
                  setFeedback(res.error?.message || 'Failed to save category.');
                }
              }}
              className="sv-card-gold grid gap-3 p-5 sm:grid-cols-2"
            >
              <div className="sm:col-span-2">
                <h3 className="font-editorial text-lg text-[#FAF6EE]">Register Custom Event Category (Zero Code Deploy)</h3>
              </div>
              <input
                className="sv-input font-mono-tabular"
                required
                placeholder="category-slug (e.g. art-auction)"
                value={catKey}
                onChange={(e) => setCatKey(e.target.value)}
              />
              <input
                className="sv-input"
                required
                placeholder="Display Label (e.g. Fine Art Auction)"
                value={catLabel}
                onChange={(e) => setCatLabel(e.target.value)}
              />
              <select className="sv-input" value={catGroup} onChange={(e) => setCatGroup(e.target.value as typeof catGroup)}>
                <option value="PERSONAL">PERSONAL</option>
                <option value="CORPORATE">CORPORATE</option>
                <option value="ENTERTAINMENT">ENTERTAINMENT</option>
                <option value="CUSTOM">CUSTOM</option>
              </select>
              <select className="sv-input" value={catRsvpMode} onChange={(e) => setCatRsvpMode(e.target.value as typeof catRsvpMode)}>
                <option value="PERSONAL_RSVP">PERSONAL_RSVP</option>
                <option value="CORPORATE_REGISTRATION">CORPORATE_REGISTRATION</option>
                <option value="ENTERTAINMENT_TICKETS">ENTERTAINMENT_TICKETS</option>
              </select>
              <input
                className="sv-input sm:col-span-2"
                placeholder="Category description"
                value={catDesc}
                onChange={(e) => setCatDesc(e.target.value)}
              />
              <button type="submit" className="rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A] sm:col-span-2">
                Save Custom Category
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2">
              {customCategories.map((c) => (
                <div key={c.id} className="sv-card p-4">
                  <div className="text-sm font-semibold text-[#FAF6EE]">{c.label}</div>
                  <div className="font-mono-tabular text-[11px] text-[#C6A64F]">
                    {c.key} · {c.group} · {c.rsvpMode}
                  </div>
                  <div className="mt-1 text-xs text-[#9C9080]">{c.description}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AURA+ AI USAGE & TOKEN MONITOR */}
        {tab === 'ai' && (
          <div className="sv-card overflow-x-auto">
            {aiLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#9C9080]">No Aura+ AI calls recorded yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[10px] text-[#9C9080] uppercase">
                  <tr>
                    <th className="px-4 py-3">Operation</th>
                    <th className="px-4 py-3">Model</th>
                    <th className="px-4 py-3">Tokens (In/Out)</th>
                    <th className="px-4 py-3">Latency</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {aiLogs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-semibold text-[#FAF6EE]">
                        {l.operation}
                        {l.event ? <div className="text-[10px] text-[#C6A64F]">/e/{l.event.slug}</div> : null}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-[#D8CFC2]">{l.model}</td>
                      <td className="font-mono-tabular px-4 py-2.5">
                        {l.inputTokens} / {l.outputTokens}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5">{l.latencyMs}ms</td>
                      <td className="px-4 py-2.5">
                        <span className={l.status === 'SUCCESS' ? 'text-emerald-400' : 'text-red-400'}>{l.status}</span>
                        {l.errorMessage ? <div className="max-w-xs truncate text-[10px] text-red-300">{l.errorMessage}</div> : null}
                      </td>
                      <td className="font-mono-tabular px-4 py-2.5 text-[10px] text-[#9C9080]">
                        {new Date(l.createdAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* CLIENTS */}
        {tab === 'clients' && (
          <div className="sv-card overflow-x-auto">
            {clients.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#9C9080]">No clients registered yet.</div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-[11px] tracking-wider text-[#9C9080] uppercase">
                  <tr>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Workspace</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {clients.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-[#FAF6EE]">{c.name}</div>
                        <div className="text-[#9C9080]">{c.email}</div>
                      </td>
                      <td className="px-4 py-3 font-mono-tabular text-[#D8CFC2]">
                        {c.weddings[0] ? `/${c.weddings[0].slug} (${c.weddings[0].status})` : 'None'}
                      </td>
                      <td className="px-4 py-3">
                        {c.isSuspended ? (
                          <span className="text-red-400">SUSPENDED</span>
                        ) : (
                          <span className="text-emerald-400">ACTIVE</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void toggleClientSuspension(c)}
                          className={`rounded px-3 py-1.5 text-xs font-medium ${
                            c.isSuspended
                              ? 'bg-emerald-700/30 text-emerald-200 hover:bg-emerald-700/50'
                              : 'bg-red-900/40 text-red-200 hover:bg-red-900/60'
                          }`}
                        >
                          {c.isSuspended ? 'Restore Account' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {/* WORKSPACES */}
        {tab === 'workspaces' && (
          <div className="space-y-3">
            {weddings.length === 0 ? (
              <div className="sv-card p-8 text-center text-xs text-[#9C9080]">No wedding workspaces created yet.</div>
            ) : (
              weddings.map((w) => {
                const isEditing = editingWsId === w.id;
                return (
                  <div key={w.id} className="sv-card p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-bengali text-base font-semibold text-[#FAF6EE]">{w.coupleLabel}</div>
                        <div className="mt-0.5 text-xs text-[#9C9080]">
                          Owner: {w.owner.name} ({w.owner.email}) · Theme: {w.theme.nameEn}
                        </div>
                        <div className="font-mono-tabular mt-1 text-xs text-[#E5C77B]">
                          /{w.slug} · {w.status} · {w.visibility} · {w.counts.rsvps} RSVPs · {formatBytes(w.storageUsedBytes)} used
                          {w.customDomain ? ` · Domain: ${w.customDomain}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {w.status === 'PUBLISHED' && (
                          <a
                            href={`/${w.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded border border-[rgba(201,162,75,0.4)] px-3 py-1.5 text-xs text-[#E5C77B] hover:border-[#C9A24B]"
                          >
                            View Live
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingWsId(null);
                            } else {
                              setEditingWsId(w.id);
                              setEditDomain(w.customDomain || '');
                              setEditPlan((w.subscription?.plan as 'STARTER' | 'ROYAL' | 'HERITAGE_CUSTOM') || 'ROYAL');
                              setEditQuotaMb(Math.round((w.subscription?.storageQuotaBytes || 524288000) / (1024 * 1024)));
                            }
                          }}
                          className="rounded bg-[#1D1A17] px-3 py-1.5 text-xs text-[#FAF6EE] hover:bg-[#2A2520]"
                        >
                          {isEditing ? 'Close' : 'Plan & Domain'}
                        </button>
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-4 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-4">
                        <div>
                          <label className="sv-label">Custom Domain</label>
                          <input
                            className="sv-input font-mono-tabular"
                            value={editDomain}
                            onChange={(e) => setEditDomain(e.target.value)}
                            placeholder="wedding.familydomain.com"
                          />
                        </div>
                        <div>
                          <label className="sv-label">Plan</label>
                          <select
                            className="sv-input"
                            value={editPlan}
                            onChange={(e) => setEditPlan(e.target.value as 'STARTER' | 'ROYAL' | 'HERITAGE_CUSTOM')}
                          >
                            <option value="STARTER">STARTER</option>
                            <option value="ROYAL">ROYAL</option>
                            <option value="HERITAGE_CUSTOM">HERITAGE_CUSTOM</option>
                          </select>
                        </div>
                        <div>
                          <label className="sv-label">Storage Quota (MB)</label>
                          <input
                            type="number"
                            min={50}
                            max={50000}
                            className="sv-input font-mono-tabular"
                            value={editQuotaMb}
                            onChange={(e) => setEditQuotaMb(Number(e.target.value))}
                          />
                        </div>
                        <div className="flex items-end">
                          <button
                            type="button"
                            onClick={() => void saveWorkspaceUpdate(w.id)}
                            className="w-full rounded-md bg-[#C9A24B] py-2.5 text-xs font-semibold text-[#0C0B0A]"
                          >
                            Save Changes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* THEMES */}
        {tab === 'themes' && (
          <div className="space-y-6">
            <form onSubmit={createTheme} className="sv-card-gold grid gap-3 p-5 sm:grid-cols-6">
              <div className="sm:col-span-6">
                <h3 className="font-editorial text-lg text-[#FAF6EE]">Add Bengali Wedding Theme</h3>
              </div>
              <input
                className="sv-input font-mono-tabular sm:col-span-2"
                required
                placeholder="theme-slug-key"
                value={newThemeKey}
                onChange={(e) => setNewThemeKey(e.target.value)}
              />
              <input
                className="sv-input font-bengali sm:col-span-2"
                required
                placeholder="বাংলা নাম"
                value={newThemeBn}
                onChange={(e) => setNewThemeBn(e.target.value)}
              />
              <input
                className="sv-input sm:col-span-2"
                required
                placeholder="English Title"
                value={newThemeEn}
                onChange={(e) => setNewThemeEn(e.target.value)}
              />
              <div className="flex items-center gap-2 sm:col-span-2">
                <label className="text-xs text-[#9C9080]">Primary</label>
                <input type="color" value={newThemePrimary} onChange={(e) => setNewThemePrimary(e.target.value)} />
                <label className="ml-2 text-xs text-[#9C9080]">Accent</label>
                <input type="color" value={newThemeAccent} onChange={(e) => setNewThemeAccent(e.target.value)} />
              </div>
              <button
                type="submit"
                className="rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A] sm:col-span-4"
              >
                Create Theme
              </button>
            </form>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {themes.map((t) => (
                <div key={t.id} className="sv-card p-4">
                  <div className="font-bengali text-sm font-semibold text-[#FAF6EE]">{t.nameBn}</div>
                  <div className="text-xs text-[#C9A24B]">{t.nameEn}</div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className={t.isActive ? 'text-emerald-400' : 'text-[#8E8273]'}>
                      {t.isActive ? 'Active' : 'Disabled'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void toggleThemeActive(t)}
                      className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#C9A24B]"
                    >
                      {t.isActive ? 'Disable' : 'Enable'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODERATION */}
        {tab === 'moderation' && (
          <div className="space-y-4">
            {modBlessings.length === 0 && modUploads.length === 0 ? (
              <div className="sv-card flex items-center justify-center gap-2 p-8 text-xs text-emerald-300">
                <ShieldCheck className="h-4 w-4" /> Moderation queue is clear.
              </div>
            ) : (
              <>
                {modBlessings.map((b) => (
                  <div key={b.id} className="sv-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <div className="text-xs font-semibold text-[#FAF6EE]">
                        Blessing · {b.authorName} <span className="font-mono-tabular text-[#C9A24B]">/{b.wedding.slug}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#D8CFC2]">{b.message}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void moderateItem('blessing', b.id, 'APPROVED')}
                        className="inline-flex items-center gap-1 rounded bg-emerald-700/30 px-3 py-1.5 text-xs text-emerald-200"
                      >
                        <Check className="h-3.5 w-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void moderateItem('blessing', b.id, 'REJECTED')}
                        className="inline-flex items-center gap-1 rounded bg-red-900/40 px-3 py-1.5 text-xs text-red-200"
                      >
                        <X className="h-3.5 w-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ))}
                {modUploads.map((u) => (
                  <div key={u.id} className="sv-card flex flex-wrap items-center justify-between gap-3 p-4">
                    <div className="flex items-center gap-3">
                      <img src={u.mediaAsset.url} alt={u.uploaderName} className="h-14 w-14 rounded object-cover" />
                      <div>
                        <div className="text-xs font-semibold text-[#FAF6EE]">
                          Guest Photo · {u.uploaderName}{' '}
                          <span className="font-mono-tabular text-[#C9A24B]">/{u.wedding.slug}</span>
                        </div>
                        <div className="text-xs text-[#9C9080]">{u.caption || u.mediaAsset.originalName}</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void moderateItem('upload', u.id, 'APPROVED')}
                        className="rounded bg-emerald-700/30 px-3 py-1.5 text-xs text-emerald-200"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => void moderateItem('upload', u.id, 'REJECTED')}
                        className="rounded bg-red-900/40 px-3 py-1.5 text-xs text-red-200"
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}
          </div>
        )}

        {/* AUDIT & ERRORS */}
        {tab === 'audit' && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="sv-card p-5">
              <h3 className="font-editorial mb-3 text-xl text-[#FAF6EE]">Immutable Audit Log</h3>
              <div className="max-h-[420px] space-y-2 overflow-y-auto text-xs">
                {auditLogs.map((l) => (
                  <div key={l.id} className="rounded border border-white/10 bg-[#11100E] p-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tabular font-semibold text-[#E5C77B]">{l.action}</span>
                      <span className="font-mono-tabular text-[10px] text-[#8E8273]">
                        {new Date(l.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-1 text-[#9C9080]">
                      {l.actor ? `${l.actor.email} (${l.actor.role})` : 'System'}
                      {l.wedding ? ` · /${l.wedding.slug}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="sv-card p-5">
              <h3 className="font-editorial mb-3 text-xl text-[#FAF6EE]">System Error Monitor</h3>
              {systemErrors.length === 0 ? (
                <div className="rounded border border-white/10 bg-[#11100E] p-6 text-center text-xs text-emerald-300">
                  Zero recorded server errors.
                </div>
              ) : (
                <div className="max-h-[420px] space-y-2 overflow-y-auto text-xs">
                  {systemErrors.map((er) => (
                    <div key={er.id} className="rounded border border-red-500/20 bg-red-950/20 p-3">
                      <div className="flex items-center justify-between font-mono-tabular text-red-300">
                        <span>
                          {er.statusCode} {er.method} {er.route}
                        </span>
                        <span className="text-[10px]">{new Date(er.createdAt).toLocaleString()}</span>
                      </div>
                      <div className="mt-1 text-red-100">{er.message}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
