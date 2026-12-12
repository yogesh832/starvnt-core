import { appPath } from '../lib/appPath';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Globe2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

export type PublicDiscoverySection = 'discover' | 'vendors' | 'vendor-detail' | 'about' | 'guides';

interface PublicDiscoveryViewProps {
  section: PublicDiscoverySection;
  vendorSlug?: string | null;
  onNavigate: (section: PublicDiscoverySection, path: string, slug?: string | null) => void;
  onStartAuth: (mode: 'login' | 'register' | 'register-vendor') => void;
}

interface DiscoverEventItem {
  id: string;
  slug: string;
  categoryKey: string;
  categoryLabel: string;
  categoryGroup: string;
  title: string;
  subtitle: string;
  hostName: string;
  startUtc: string | null;
  endUtc: string | null;
  displayTimezone: string;
  venueName: string;
  venueAddress: string;
  isVirtual: boolean;
  locales: string[];
  coverUrl: string | null;
  liveUrl: string;
}

interface DiscoverVendorItem {
  id: string;
  slug: string;
  businessName: string;
  city: string;
  bio: string;
  portfolioUrl: string | null;
  profileStatus: string;
  verificationStatus: string;
  bookingEligible: boolean;
  verifiedAt: string | null;
  services: Array<{
    id: string;
    serviceId: string;
    serviceName: string;
    categoryKey: string;
    startingPriceMinor: number;
    currency: string;
    notes: string;
  }>;
}

interface DiscoverCategory {
  key: string;
  label: string;
  group: string;
  description: string;
}

interface VendorDetailData {
  id: string;
  slug: string;
  businessName: string;
  city: string;
  bio: string;
  portfolioUrl: string | null;
  verificationBreakdown: {
    profileComplete: boolean;
    kycReviewedByAdmin: boolean;
    activeListing: boolean;
    bookingEligible: boolean;
    verifiedAt: string | null;
  };
  services: Array<{
    id: string;
    serviceId: string;
    serviceKey: string;
    serviceName: string;
    categoryKey: string;
    serviceDescription: string;
    startingPriceMinor: number;
    currency: string;
    notes: string;
  }>;
}

interface EntityKnowledgeResponse {
  entity: {
    brandName: string;
    legalCompany: string;
    tagline: string;
    taglineBn: string;
    officialWebsite: string;
    founderAndCeo: string;
    launchMarket: string;
    expansionPath: string[];
    category: string;
    summary: string;
    productTruthAudit: {
      liveCapabilities: Array<{ area: string; status: string; detail: string }>;
      plannedCapabilities: Array<{ area: string; status: string; detail: string }>;
    };
    editorialGuides: Array<{
      slug: string;
      category: string;
      title: string;
      summary: string;
      keyPoints: string[];
    }>;
  };
  liveCounts: {
    publicEvents: number;
    verifiedVendors: number;
    publishedWeddings: number;
    activeServices: number;
  };
  publishedCmsPages: Array<{
    slug: string;
    title: string;
    summary: string;
    body: string;
    updatedAt: string;
  }>;
}

function formatMoney(minor: number, currency = 'INR'): string {
  const major = Math.round(minor / 100);
  try {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(major);
  } catch {
    return `${currency} ${major.toLocaleString()}`;
  }
}

export function PublicDiscoveryView({
  section,
  vendorSlug,
  onNavigate,
  onStartAuth,
}: PublicDiscoveryViewProps) {
  const initialParams = new URLSearchParams(window.location.search);
  const [query, setQuery] = useState(initialParams.get('q') || '');
  const [cityFilter, setCityFilter] = useState(initialParams.get('city') || '');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT'>('ALL');
  const [categoryFilter, setCategoryFilter] = useState(initialParams.get('category') || '');

  const [events, setEvents] = useState<DiscoverEventItem[]>([]);
  const [vendors, setVendors] = useState<DiscoverVendorItem[]>([]);
  const [categories, setCategories] = useState<DiscoverCategory[]>([]);
  const [vendorDetail, setVendorDetail] = useState<VendorDetailData | null>(null);
  const [entityData, setEntityData] = useState<EntityKnowledgeResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync dynamic document title per public page for clean SPA SEO hygiene
  useEffect(() => {
    if (section === 'discover') {
      document.title = 'Discover Public Events & Verified Vendors | STARVNT Entertainment';
    } else if (section === 'vendors') {
      document.title = 'Verified Event Vendors in Kolkata & India | STARVNT';
    } else if (section === 'vendor-detail') {
      document.title = vendorDetail
        ? `${vendorDetail.businessName} (${vendorDetail.city}) — Verified Vendor | STARVNT`
        : 'Verified Vendor Profile | STARVNT';
    } else if (section === 'about') {
      document.title = 'About STARVNT Entertainment — Brand Knowledge & Product Truth Audit';
    } else if (section === 'guides') {
      document.title = 'Kolkata & India Event Planning Guides & Quotation Checklists | STARVNT';
    }
  }, [section, vendorDetail]);

  const loadDiscovery = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const qs = new URLSearchParams();
    if (query.trim()) qs.set('q', query.trim());
    if (cityFilter.trim()) qs.set('city', cityFilter.trim());
    if (groupFilter !== 'ALL') qs.set('group', groupFilter);
    if (categoryFilter.trim()) qs.set('category', categoryFilter.trim());

    const res = await apiRequest<{
      events: DiscoverEventItem[];
      vendors: DiscoverVendorItem[];
      categories: DiscoverCategory[];
    }>(`/api/v1/public/discover${qs.toString() ? `?${qs.toString()}` : ''}`);

    if (res.ok && res.data) {
      setEvents(res.data.events);
      setVendors(res.data.vendors);
      setCategories(res.data.categories);
    } else {
      setErrorMsg(res.error?.message || 'Unable to load discovery directory.');
    }
    setLoading(false);
  }, [query, cityFilter, groupFilter, categoryFilter]);

  const loadVendorDetail = useCallback(async (slug: string) => {
    setLoading(true);
    setErrorMsg(null);
    const res = await apiRequest<{ vendor: VendorDetailData }>(`/api/v1/public/vendors/${encodeURIComponent(slug)}`);
    if (res.ok && res.data) {
      setVendorDetail(res.data.vendor);
    } else {
      setVendorDetail(null);
      setErrorMsg(res.error?.message || 'This verified vendor profile is not currently available.');
    }
    setLoading(false);
  }, []);

  const loadEntityKnowledge = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await apiRequest<EntityKnowledgeResponse>('/api/v1/public/entity-knowledge');
    if (res.ok && res.data) {
      setEntityData(res.data);
    } else {
      setErrorMsg(res.error?.message || 'Unable to load STARVNT brand knowledge.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (section === 'discover' || section === 'vendors') {
      void loadDiscovery();
    } else if (section === 'vendor-detail' && vendorSlug) {
      void loadVendorDetail(vendorSlug);
    } else if (section === 'about' || section === 'guides') {
      void loadEntityKnowledge();
    }
  }, [section, vendorSlug, loadDiscovery, loadVendorDetail, loadEntityKnowledge]);

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    void loadDiscovery();
  }

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[var(--sv-bg)] text-[var(--sv-ink)]">
      {/* Sub-navigation bar for Public Discovery Universe */}
      <div className="border-b border-[var(--sv-border-subtle)] bg-[var(--sv-surface)]/70">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'discover' as const, path: '/discover', label: 'Discover Events', icon: Search },
              { id: 'vendors' as const, path: '/vendors', label: 'Verified Vendors', icon: Store },
              { id: 'guides' as const, path: '/guides', label: 'Planning Guides', icon: BookOpen },
              { id: 'about' as const, path: '/about', label: 'Brand & Product Truth', icon: ShieldCheck },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id || (section === 'vendor-detail' && item.id === 'vendors');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id, item.path, null)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                    active
                      ? 'bg-[#C6A64F] text-[#0A0A0F]'
                      : 'text-[var(--sv-ink-muted)] hover:bg-white/5 hover:text-[var(--sv-ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[var(--sv-ink-muted)]">
            <span>Kolkata, West Bengal · India</span>
            <a
              href={appPath('/llms.txt')}
              target="_blank"
              rel="noreferrer"
              className="font-mono-tabular text-[#C6A64F] hover:underline"
            >
              /llms.txt
            </a>
            <a
              href={appPath('/sitemap.xml')}
              target="_blank"
              rel="noreferrer"
              className="font-mono-tabular text-[#C6A64F] hover:underline"
            >
              /sitemap.xml
            </a>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-6 py-10">
        {errorMsg && (
          <div className="mb-6 rounded-md border border-red-500/30 bg-red-950/25 px-4 py-3 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        {/* ================================================================ */}
        {/* 1. PUBLIC EVENT & VENDOR DISCOVERY                               */}
        {/* ================================================================ */}
        {(section === 'discover' || section === 'vendors') && (
          <div className="space-y-8">
            <div className="space-y-3">
              <div className="text-[11px] font-semibold tracking-[0.22em] text-[#C6A64F] uppercase">
                STARVNT Entertainment · Verified Public Directory
              </div>
              <h1 className="font-editorial text-3xl leading-tight sm:text-4xl">
                {section === 'discover'
                  ? 'Discover Public Events & Verified Event Professionals'
                  : 'Verified Event Vendors & Service Specialists'}
              </h1>
              <p className="max-w-3xl text-sm text-[var(--sv-ink-muted)]">
                Every listing below comes directly from the live STARVNT database. Only{' '}
                <strong className="text-[var(--sv-ink)]">published public events</strong> and{' '}
                <strong className="text-[var(--sv-ink)]">KYC-verified, profile-complete vendors</strong> appear here—zero
                fictional events, zero stock portfolios, and zero unverified listings.
              </p>
            </div>

            {/* Search & Filters */}
            <form onSubmit={handleSearchSubmit} className="sv-card grid gap-3 p-4 md:grid-cols-12">
              <div className="relative md:col-span-5">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--sv-ink-muted)]" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    section === 'discover'
                      ? 'Search events, venues, wedding, summit, concert...'
                      : 'Search vendor name, photography, catering, decor...'
                  }
                  className="sv-input pl-9"
                />
              </div>
              <div className="md:col-span-3">
                <input
                  type="text"
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  placeholder="City (e.g. Kolkata)"
                  className="sv-input"
                />
              </div>
              <div className="md:col-span-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="sv-input"
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68] md:col-span-2"
              >
                Search Live
              </button>

              {section === 'discover' && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--sv-border-subtle)] pt-3 md:col-span-12">
                  {(['ALL', 'PERSONAL', 'CORPORATE', 'ENTERTAINMENT'] as const).map((grp) => (
                    <button
                      key={grp}
                      type="button"
                      onClick={() => setGroupFilter(grp)}
                      className={`rounded px-3 py-1 text-[11px] font-medium transition ${
                        groupFilter === grp
                          ? 'bg-[#C6A64F]/20 text-[#E5C77B] ring-1 ring-[#C6A64F]/50'
                          : 'bg-white/5 text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]'
                      }`}
                    >
                      {grp === 'ALL'
                        ? 'All Universes'
                        : grp === 'PERSONAL'
                          ? 'Personal & Weddings'
                          : grp === 'CORPORATE'
                            ? 'Corporate & Conferences'
                            : 'Concerts & Live Shows'}
                    </button>
                  ))}
                  {(query || cityFilter || categoryFilter || groupFilter !== 'ALL') && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        setCityFilter('');
                        setCategoryFilter('');
                        setGroupFilter('ALL');
                      }}
                      className="ml-auto text-[11px] text-[#C6A64F] hover:underline"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              )}
            </form>

            {loading ? (
              <div className="sv-card p-10 text-center text-xs text-[var(--sv-ink-muted)]">
                Querying live verified directory...
              </div>
            ) : (
              <>
                {/* PUBLIC EVENTS SECTION */}
                {section === 'discover' && (
                  <section className="space-y-4">
                    <div className="flex items-center justify-between border-b border-[var(--sv-border-subtle)] pb-2">
                      <h2 className="font-editorial text-2xl">
                        Published Public Events{' '}
                        <span className="font-mono-tabular text-sm text-[#C6A64F]">({events.length})</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => onStartAuth('register')}
                        className="text-xs font-medium text-[#C6A64F] hover:underline"
                      >
                        + Host &amp; Publish an Event
                      </button>
                    </div>

                    {events.length === 0 ? (
                      <div className="sv-card p-8 text-center">
                        <Calendar className="mx-auto h-7 w-7 text-[#C6A64F]/70" />
                        <h3 className="mt-3 text-sm font-semibold">No public events match your current filter yet</h3>
                        <p className="mx-auto mt-1 max-w-md text-xs text-[var(--sv-ink-muted)]">
                          STARVNT never displays fabricated demo events. Private, draft, and password-protected events
                          remain strictly excluded from public discovery.
                        </p>
                        <button
                          type="button"
                          onClick={() => onStartAuth('register')}
                          className="mt-4 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                        >
                          Create Your Event Website
                        </button>
                      </div>
                    ) : (
                      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {events.map((ev) => (
                          <article key={ev.id} className="sv-card flex flex-col justify-between overflow-hidden">
                            <div>
                              {ev.coverUrl ? (
                                <img
                                  src={ev.coverUrl}
                                  alt={ev.title}
                                  className="h-40 w-full object-cover"
                                  loading="lazy"
                                />
                              ) : (
                                <div className="flex h-24 items-center justify-between border-b border-[var(--sv-border-subtle)] bg-[#141218] px-4">
                                  <span className="text-[10px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
                                    {ev.categoryLabel}
                                  </span>
                                  <span className="font-mono-tabular text-[10px] text-[var(--sv-ink-muted)]">
                                    {ev.locales.join(' · ').toUpperCase()}
                                  </span>
                                </div>
                              )}
                              <div className="p-4">
                                <div className="text-[10px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                                  {ev.categoryLabel}
                                </div>
                                <h3 className="font-editorial mt-1 text-lg leading-snug">{ev.title}</h3>
                                {ev.subtitle && (
                                  <p className="mt-1 line-clamp-2 text-xs text-[var(--sv-ink-muted)]">{ev.subtitle}</p>
                                )}
                                <div className="mt-3 space-y-1 text-[11px] text-[var(--sv-ink-muted)]">
                                  {ev.startUtc && (
                                    <div className="flex items-center gap-1.5">
                                      <Clock className="h-3.5 w-3.5 text-[#C6A64F]" />
                                      <span>
                                        {new Date(ev.startUtc).toLocaleDateString(undefined, {
                                          year: 'numeric',
                                          month: 'short',
                                          day: 'numeric',
                                        })}{' '}
                                        ({ev.displayTimezone})
                                      </span>
                                    </div>
                                  )}
                                  <div className="flex items-center gap-1.5">
                                    <MapPin className="h-3.5 w-3.5 text-[#C6A64F]" />
                                    <span className="truncate">
                                      {ev.isVirtual ? 'Online / Virtual Event' : ev.venueName || ev.venueAddress || 'Venue announced on invite'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center justify-between border-t border-[var(--sv-border-subtle)] px-4 py-3 text-xs">
                              <span className="truncate text-[11px] text-[var(--sv-ink-muted)]">
                                Hosted by {ev.hostName || 'STARVNT Host'}
                              </span>
                              <a
                                href={ev.liveUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-[#C6A64F] hover:underline"
                              >
                                View Event <ArrowUpRight className="h-3.5 w-3.5" />
                              </a>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}

                {/* VERIFIED VENDORS SECTION */}
                <section className="space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--sv-border-subtle)] pb-2">
                    <h2 className="font-editorial text-2xl">
                      Verified Event Professionals{' '}
                      <span className="font-mono-tabular text-sm text-[#C6A64F]">({vendors.length})</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => onStartAuth('register-vendor')}
                      className="text-xs font-medium text-[#C6A64F] hover:underline"
                    >
                      + Apply as a Verified Vendor
                    </button>
                  </div>

                  {vendors.length === 0 ? (
                    <div className="sv-card p-8 text-center">
                      <Briefcase className="mx-auto h-7 w-7 text-[#C6A64F]/70" />
                      <h3 className="mt-3 text-sm font-semibold">No verified vendors match this filter yet</h3>
                      <p className="mx-auto mt-1 max-w-md text-xs text-[var(--sv-ink-muted)]">
                        STARVNT enforces strict Profile ≠ Verified ≠ Active ≠ Bookable governance. Vendors appear here
                        only after completing their business profile and passing Super Admin KYC verification.
                      </p>
                      <button
                        type="button"
                        onClick={() => onStartAuth('register-vendor')}
                        className="mt-4 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                      >
                        Register Your Event Business
                      </button>
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                      {vendors.map((v) => (
                        <article key={v.id} className="sv-card flex flex-col justify-between p-5">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-editorial text-lg leading-snug">{v.businessName}</h3>
                                <div className="mt-0.5 flex items-center gap-1 text-xs text-[var(--sv-ink-muted)]">
                                  <MapPin className="h-3 w-3 text-[#C6A64F]" />
                                  {v.city || 'Kolkata, India'}
                                </div>
                              </div>
                              <span className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-950/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                                <ShieldCheck className="h-3 w-3" /> KYC Verified
                              </span>
                            </div>
                            {v.bio && (
                              <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[var(--sv-ink-muted)]">
                                {v.bio}
                              </p>
                            )}
                            {v.services.length > 0 && (
                              <div className="mt-4 space-y-1.5 border-t border-[var(--sv-border-subtle)] pt-3">
                                {v.services.slice(0, 3).map((s) => (
                                  <div key={s.id} className="flex items-center justify-between text-[11px]">
                                    <span className="truncate text-[var(--sv-ink)]">{s.serviceName}</span>
                                    <span className="font-mono-tabular text-[#C6A64F]">
                                      From {formatMoney(s.startingPriceMinor, s.currency)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                          <div className="mt-4 flex items-center justify-between border-t border-[var(--sv-border-subtle)] pt-3">
                            <span className="text-[11px] text-[var(--sv-ink-muted)]">
                              {v.bookingEligible ? 'Accepting Enquiries' : 'Directory Listed'}
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigate('vendor-detail', `/vendors/${v.slug}`, v.slug)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C6A64F] hover:underline"
                            >
                              Inspect Profile <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* 2. VERIFIED VENDOR DETAIL SHOWCASE                               */}
        {/* ================================================================ */}
        {section === 'vendor-detail' && (
          <div className="space-y-6">
            <button
              type="button"
              onClick={() => onNavigate('vendors', '/vendors', null)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--sv-ink-muted)] hover:text-[#C6A64F]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Verified Vendors
            </button>

            {loading ? (
              <div className="sv-card p-10 text-center text-xs text-[var(--sv-ink-muted)]">
                Loading verified vendor record...
              </div>
            ) : !vendorDetail ? (
              <div className="sv-card p-10 text-center text-sm text-[var(--sv-ink-muted)]">
                Verified vendor profile not found or not currently active.
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="space-y-6 lg:col-span-2">
                  <div className="sv-card-gold p-6">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <div className="text-[11px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
                          STARVNT Verified Partner
                        </div>
                        <h1 className="font-editorial mt-1 text-3xl">{vendorDetail.businessName}</h1>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[var(--sv-ink-muted)]">
                          <MapPin className="h-3.5 w-3.5 text-[#C6A64F]" />
                          <span>{vendorDetail.city || 'Kolkata, West Bengal, India'}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onStartAuth('register')}
                        className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                      >
                        Request Quotation via Studio
                      </button>
                    </div>
                    <p className="mt-4 text-sm leading-relaxed text-[var(--sv-ink-muted)]">
                      {vendorDetail.bio || 'Verified event partner registered on STARVNT Entertainment.'}
                    </p>
                    {vendorDetail.portfolioUrl && (
                      <a
                        href={vendorDetail.portfolioUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-[#C6A64F] hover:underline"
                      >
                        External Portfolio <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>

                  {/* Attached Services & Transparent Pricing */}
                  <div className="sv-card p-6">
                    <h2 className="font-editorial text-xl">Attached Services &amp; Starting Quotations</h2>
                    {vendorDetail.services.length === 0 ? (
                      <p className="mt-3 text-xs text-[var(--sv-ink-muted)]">
                        This vendor has not published individual service line items yet. Contact through STARVNT Studio
                        for a bespoke quotation.
                      </p>
                    ) : (
                      <div className="mt-4 divide-y divide-[var(--sv-border-subtle)]">
                        {vendorDetail.services.map((s) => (
                          <div key={s.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                            <div>
                              <div className="text-sm font-semibold">{s.serviceName}</div>
                              <div className="text-[11px] text-[#C6A64F] uppercase">{s.categoryKey}</div>
                              {s.notes || s.serviceDescription ? (
                                <p className="mt-1 max-w-xl text-xs text-[var(--sv-ink-muted)]">
                                  {s.notes || s.serviceDescription}
                                </p>
                              ) : null}
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] text-[var(--sv-ink-muted)] uppercase">Starting From</div>
                              <div className="font-mono-tabular text-base font-semibold text-[#E5C77B]">
                                {formatMoney(s.startingPriceMinor, s.currency)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Transparent Verification Breakdown */}
                <aside className="space-y-4">
                  <div className="sv-card p-5">
                    <h3 className="text-xs font-semibold tracking-wider text-[#C6A64F] uppercase">
                      Transparent Verification Breakdown
                    </h3>
                    <p className="mt-1 text-[11px] text-[var(--sv-ink-muted)]">
                      STARVNT separates profile creation, KYC review, active listing, and booking eligibility.
                    </p>
                    <ul className="mt-4 space-y-2.5 text-xs">
                      {[
                        { label: 'Business Profile Complete', ok: vendorDetail.verificationBreakdown.profileComplete },
                        { label: 'KYC Reviewed by Super Admin', ok: vendorDetail.verificationBreakdown.kycReviewedByAdmin },
                        { label: 'Active Directory Listing', ok: vendorDetail.verificationBreakdown.activeListing },
                        { label: 'Booking & Quotation Eligible', ok: vendorDetail.verificationBreakdown.bookingEligible },
                      ].map((row) => (
                        <li key={row.label} className="flex items-center justify-between">
                          <span className="text-[var(--sv-ink-muted)]">{row.label}</span>
                          <span className={row.ok ? 'inline-flex items-center gap-1 text-emerald-400' : 'text-amber-400'}>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {row.ok ? 'Verified' : 'Pending'}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {vendorDetail.verificationBreakdown.verifiedAt && (
                      <div className="mt-4 border-t border-[var(--sv-border-subtle)] pt-3 text-[11px] text-[var(--sv-ink-muted)]">
                        Verified on{' '}
                        <span className="font-mono-tabular text-[var(--sv-ink)]">
                          {new Date(vendorDetail.verificationBreakdown.verifiedAt).toLocaleDateString()}
                        </span>
                      </div>
                    )}
                  </div>
                </aside>
              </div>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* 3. OFFICIAL BRAND KNOWLEDGE & PRODUCT TRUTH AUDIT (/about)       */}
        {/* ================================================================ */}
        {section === 'about' && (
          <div className="space-y-8">
            {loading || !entityData ? (
              <div className="sv-card p-10 text-center text-xs text-[var(--sv-ink-muted)]">
                Loading STARVNT Entity Knowledge...
              </div>
            ) : (
              <>
                <div className="sv-card-gold p-7">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
                    <Sparkles className="h-3.5 w-3.5" /> Official Brand Entity &amp; Truth Record
                  </div>
                  <h1 className="font-editorial mt-2 text-3xl sm:text-4xl">{entityData.entity.tagline}</h1>
                  <p className="font-bengali mt-1 text-lg text-[#E5C77B]">{entityData.entity.taglineBn}</p>
                  <p className="mt-4 max-w-3xl text-sm leading-relaxed text-[var(--sv-ink-muted)]">
                    {entityData.entity.summary}
                  </p>

                  <div className="mt-6 grid gap-3 border-t border-[var(--sv-border-subtle)] pt-5 text-xs sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <div className="text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Company</div>
                      <div className="mt-0.5 font-semibold">{entityData.entity.legalCompany}</div>
                    </div>
                    <div>
                      <div className="text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Founder &amp; CEO</div>
                      <div className="mt-0.5 font-semibold">{entityData.entity.founderAndCeo}</div>
                    </div>
                    <div>
                      <div className="text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Launch Market</div>
                      <div className="mt-0.5 font-semibold">{entityData.entity.launchMarket}</div>
                    </div>
                    <div>
                      <div className="text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Official Domain</div>
                      <a
                        href={entityData.entity.officialWebsite}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-0.5 inline-block font-mono-tabular font-semibold text-[#C6A64F] hover:underline"
                      >
                        {entityData.entity.officialWebsite}
                      </a>
                    </div>
                  </div>
                </div>

                {/* Live Verified Database Counts */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Published Public Events', value: entityData.liveCounts.publicEvents },
                    { label: 'KYC-Verified Active Vendors', value: entityData.liveCounts.verifiedVendors },
                    { label: 'Published Public Weddings', value: entityData.liveCounts.publishedWeddings },
                    { label: 'Active Service Categories', value: entityData.liveCounts.activeServices },
                  ].map((stat) => (
                    <div key={stat.label} className="sv-card p-5">
                      <div className="text-[10px] font-semibold tracking-wider text-[var(--sv-ink-muted)] uppercase">
                        {stat.label}
                      </div>
                      <div className="font-mono-tabular mt-2 text-3xl font-semibold text-[#E5C77B]">{stat.value}</div>
                      <div className="mt-1 text-[11px] text-[var(--sv-ink-muted)]">Real live database count</div>
                    </div>
                  ))}
                </div>

                {/* Product Truth Audit: Live vs Planned */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="sv-card p-6">
                    <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-emerald-400 uppercase">
                      <CheckCircle2 className="h-4 w-4" /> Live Operational Capabilities Today
                    </div>
                    <div className="mt-4 space-y-4">
                      {entityData.entity.productTruthAudit.liveCapabilities.map((item) => (
                        <div key={item.area} className="border-b border-[var(--sv-border-subtle)] pb-3 last:border-b-0">
                          <div className="text-sm font-semibold">{item.area}</div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--sv-ink-muted)]">{item.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="sv-card p-6">
                    <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-amber-300 uppercase">
                      <Globe2 className="h-4 w-4" /> Planned Roadmap (Transparently Disclosed)
                    </div>
                    <p className="mt-1 text-xs text-[var(--sv-ink-muted)]">
                      STARVNT never claims unbuilt features as live. The capabilities below are explicitly planned for
                      later validated expansion stages.
                    </p>
                    <div className="mt-4 space-y-4">
                      {entityData.entity.productTruthAudit.plannedCapabilities.map((item) => (
                        <div key={item.area} className="border-b border-[var(--sv-border-subtle)] pb-3 last:border-b-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold">{item.area}</span>
                            <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono-tabular text-[10px] text-amber-300">
                              {item.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--sv-ink-muted)]">{item.detail}</p>
                        </div>
                      ))}
                    </div>

                    {/* Machine-Readable Discovery Links */}
                    <div className="mt-6 rounded-md border border-[var(--sv-border-subtle)] bg-black/20 p-4">
                      <div className="text-[11px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                        Public Search &amp; AI Crawler Endpoints
                      </div>
                      <div className="mt-2 flex flex-wrap gap-3 text-xs font-mono-tabular">
                        <a href={appPath('/robots.txt')} target="_blank" rel="noreferrer" className="text-[#E5C77B] hover:underline">
                          /robots.txt
                        </a>
                        <a href={appPath('/sitemap.xml')} target="_blank" rel="noreferrer" className="text-[#E5C77B] hover:underline">
                          /sitemap.xml
                        </a>
                        <a href={appPath('/llms.txt')} target="_blank" rel="noreferrer" className="text-[#E5C77B] hover:underline">
                          /llms.txt
                        </a>
                        <a
                          href={appPath('/api/v1/public/entity-knowledge')}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#E5C77B] hover:underline"
                        >
                          /api/v1/public/entity-knowledge
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ================================================================ */}
        {/* 4. ORIGINAL EVENT PLANNING & QUOTATION GUIDES (/guides)          */}
        {/* ================================================================ */}
        {section === 'guides' && (
          <div className="space-y-8">
            <div className="space-y-2">
              <div className="text-[11px] font-semibold tracking-[0.22em] text-[#C6A64F] uppercase">
                STARVNT Event Intelligence · Original Editorial Resources
              </div>
              <h1 className="font-editorial text-3xl sm:text-4xl">
                Event Planning, Vendor Verification &amp; Quotation Guides
              </h1>
              <p className="max-w-3xl text-sm text-[var(--sv-ink-muted)]">
                Practical, evidence-based frameworks crafted for Kolkata and India event hosts, wedding families, and
                corporate organizers.
              </p>
            </div>

            {loading || !entityData ? (
              <div className="sv-card p-10 text-center text-xs text-[var(--sv-ink-muted)]">Loading guides...</div>
            ) : (
              <>
                <div className="grid gap-5 md:grid-cols-2">
                  {entityData.entity.editorialGuides.map((guide) => (
                    <article key={guide.slug} className="sv-card p-6">
                      <div className="text-[10px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                        {guide.category}
                      </div>
                      <h2 className="font-editorial mt-1 text-xl">{guide.title}</h2>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--sv-ink-muted)]">{guide.summary}</p>
                      <ul className="mt-4 space-y-2 border-t border-[var(--sv-border-subtle)] pt-4 text-xs text-[var(--sv-ink-muted)]">
                        {guide.keyPoints.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C6A64F]" />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </article>
                  ))}
                </div>

                {entityData.publishedCmsPages.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="font-editorial flex items-center gap-2 text-2xl">
                      <FileText className="h-5 w-5 text-[#C6A64F]" /> Published Knowledge Pages
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2">
                      {entityData.publishedCmsPages.map((pg) => (
                        <article key={pg.slug} className="sv-card p-5">
                          <h3 className="font-editorial text-lg">{pg.title}</h3>
                          {pg.summary && <p className="mt-1 text-xs text-[#C6A64F]">{pg.summary}</p>}
                          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[var(--sv-ink-muted)]">
                            {pg.body}
                          </p>
                        </article>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
