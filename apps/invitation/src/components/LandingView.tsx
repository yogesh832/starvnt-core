import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe,
  Mic,
  Music,
  QrCode,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { apiRequest, type EventVerseMeta } from '../lib/api';

interface LandingViewProps {
  currentUserRole: 'CLIENT' | 'VENDOR' | 'PLANNER' | 'SUPER_ADMIN' | null;
  onNavigateAuth: (mode: 'register' | 'register-vendor' | 'login') => void;
  onNavigateStudio: () => void;
  onNavigateVendor: () => void;
  onNavigateAdmin: () => void;
}

export function LandingView({
  currentUserRole,
  onNavigateAuth,
  onNavigateStudio,
  onNavigateVendor,
  onNavigateAdmin,
}: LandingViewProps) {
  const [meta, setMeta] = useState<EventVerseMeta | null>(null);
  const [activeGroup, setActiveGroup] = useState<'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT'>('PERSONAL');
  const [selectedThemeKey, setSelectedThemeKey] = useState('royal-bengal');

  useEffect(() => {
    apiRequest<EventVerseMeta>('/api/v1/public/meta').then((res) => {
      if (res.ok && res.data) {
        setMeta(res.data);
      }
    });
  }, []);

  const groupCategories = (meta?.categories || []).filter((c) => c.group === activeGroup);
  const selectedTheme = meta?.themes.find((t) => t.key === selectedThemeKey) || meta?.themes[0] || null;

  return (
    <div className="bg-[var(--sv-bg)] text-[var(--sv-ink)]">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[var(--sv-border-subtle)] px-6 py-20 lg:py-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(198,166,79,0.14),_transparent_62%)]" />
        <div className="relative mx-auto max-w-6xl">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold tracking-[0.22em] text-[#C6A64F] uppercase">
              <Sparkles className="h-3.5 w-3.5" /> Powered by StarVnt Entertainment · Aura+ AI Engine
            </div>
            <h1 className="font-editorial mt-5 text-5xl leading-[1.04] font-semibold tracking-tight text-[var(--sv-ink)] sm:text-6xl lg:text-7xl">
              One Input. Any Language. <span className="text-[#C6A64F]">Every Celebration.</span>
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-relaxed text-[var(--sv-ink-muted)] sm:text-lg">
              Build authentic, live multilingual event websites for weddings, milestones, corporate summits, product launches, and concerts. Enter details once in English — Aura+ AI adapts across 28 Indian &amp; international languages with side-by-side approval, synchronized RSVP capacity, and QR check-in.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              {currentUserRole === 'CLIENT' || currentUserRole === 'PLANNER' ? (
                <button
                  type="button"
                  onClick={onNavigateStudio}
                  className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-6 py-3 text-sm font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                >
                  Open EventVerse Studio <ArrowRight className="h-4 w-4" />
                </button>
              ) : currentUserRole === 'VENDOR' ? (
                <button
                  type="button"
                  onClick={onNavigateVendor}
                  className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-6 py-3 text-sm font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                >
                  Open Vendor Portal <ArrowRight className="h-4 w-4" />
                </button>
              ) : currentUserRole === 'SUPER_ADMIN' ? (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-6 py-3 text-sm font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                >
                  Open Super Admin Panel <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register')}
                    className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-6 py-3 text-sm font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
                  >
                    Create Your Event Workspace <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register-vendor')}
                    className="rounded-md border border-[var(--sv-border)] px-6 py-3 text-sm font-semibold text-[var(--sv-ink)] hover:border-[#C6A64F]"
                  >
                    Join as Vendor Partner
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('login')}
                    className="px-3 py-3 text-sm font-medium text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]"
                  >
                    Sign In
                  </button>
                </>
              )}
            </div>

            <div className="mt-10 grid max-w-2xl grid-cols-2 gap-4 border-t border-[var(--sv-border-subtle)] pt-6 text-xs text-[var(--sv-ink-muted)] sm:grid-cols-4">
              <div>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--sv-ink)]">31+</div>
                Event Categories
              </div>
              <div>
                <div className="font-mono-tabular text-lg font-semibold text-[#C6A64F]">28</div>
                Indian &amp; Global Locales
              </div>
              <div>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--sv-ink)]">16</div>
                Curated Theme Systems
              </div>
              <div>
                <div className="font-mono-tabular text-lg font-semibold text-[var(--sv-ink)]">100%</div>
                Authentic Client Data
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Strip */}
      <section className="border-b border-[var(--sv-border-subtle)] px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Globe,
                title: 'English-First Translation Studio',
                desc: 'Edit in English once. Aura+ AI protects dates, links, and proper names via Glossary Locks with side-by-side approval before publishing.',
              },
              {
                icon: Mic,
                title: '4 Creation Modes',
                desc: 'Start with category forms, describe naturally in English, dictate by voice, or scan a printed invitation/poster with Aura+ Vision.',
              },
              {
                icon: QrCode,
                title: 'GuestVerse & Atomic Check-In',
                desc: 'Generate personalized opaque guest links, enforce shared RSVP/ticket capacity across all languages, and reject duplicate scans at the door.',
              },
              {
                icon: ShieldCheck,
                title: 'Zero Fake Data Guarantee',
                desc: 'Strict multi-tenant accounts, real media uploads, atomic revision snapshots with rollback, and grounded Aura+ Guest Concierge.',
              },
            ].map((item) => (
              <div key={item.title} className="sv-card p-5">
                <item.icon className="h-5 w-5 text-[#C6A64F]" />
                <h3 className="mt-3 text-sm font-semibold text-[var(--sv-ink)]">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--sv-ink-muted)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Interactive Universal Event Category Explorer */}
      <section className="border-b border-[var(--sv-border-subtle)] px-6 py-16">
        <div className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="text-[11px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
                Universal Event Engine
              </div>
              <h2 className="font-editorial mt-1 text-3xl font-semibold text-[var(--sv-ink)] sm:text-4xl">
                Dynamic Schemas Tailored to Every Event Type
              </h2>
            </div>
            <div className="flex gap-2">
              {[
                { id: 'PERSONAL', label: 'Personal & Family', icon: Users },
                { id: 'CORPORATE', label: 'Corporate & Business', icon: Building2 },
                { id: 'ENTERTAINMENT', label: 'Entertainment & Public', icon: Music },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGroup(g.id as typeof activeGroup)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-semibold transition ${
                    activeGroup === g.id
                      ? 'border-[#C6A64F] bg-[#C6A64F] text-[#0A0A0F]'
                      : 'border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]'
                  }`}
                >
                  <g.icon className="h-3.5 w-3.5" /> {g.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {groupCategories.map((cat) => (
              <div key={cat.key} className="sv-card p-4">
                <div className="text-sm font-semibold text-[var(--sv-ink)]">{cat.label}</div>
                <p className="mt-1 text-xs text-[var(--sv-ink-muted)]">{cat.description}</p>
                <div className="mt-3 flex items-center justify-between text-[10px] text-[#C6A64F] uppercase">
                  <span>{cat.rsvpMode.replace('_', ' ')}</span>
                  <span>{cat.defaultTone}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Multi-Category Theme Previewer & 28-Language Showcase */}
      <section className="px-6 py-16">
        <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-2">
          {/* Theme Palette Inspector */}
          <div className="sv-card-gold p-6">
            <div className="text-[11px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
              Curated Theme Design Tokens
            </div>
            <h3 className="font-editorial mt-1 text-2xl font-semibold text-[var(--sv-ink)]">
              16 Purpose-Built Visual Systems
            </h3>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {(meta?.themes || []).map((th) => (
                <button
                  key={th.key}
                  type="button"
                  onClick={() => setSelectedThemeKey(th.key)}
                  className={`rounded border px-2.5 py-1 text-[11px] font-medium transition ${
                    selectedTheme?.key === th.key
                      ? 'border-[#C6A64F] bg-[#C6A64F] text-[#0A0A0F]'
                      : 'border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]'
                  }`}
                >
                  {th.name}
                </button>
              ))}
            </div>

            {selectedTheme && (
              <div
                className="mt-5 rounded-xl border p-6"
                style={{
                  backgroundColor: selectedTheme.tokens.bg,
                  color: selectedTheme.tokens.ink,
                  borderColor: selectedTheme.tokens.border,
                }}
              >
                <div
                  className="text-[10px] font-bold tracking-[0.18em] uppercase"
                  style={{ color: selectedTheme.tokens.secondary }}
                >
                  {selectedTheme.family} THEME SYSTEM
                </div>
                <div
                  className="mt-2 text-3xl font-semibold"
                  style={{ color: selectedTheme.tokens.primary, fontFamily: selectedTheme.tokens.fontDisplay }}
                >
                  {selectedTheme.name}
                </div>
                <p className="mt-2 text-xs" style={{ color: selectedTheme.tokens.muted }}>
                  {selectedTheme.description}
                </p>
                <div className="mt-4 flex items-center gap-2">
                  {[
                    selectedTheme.tokens.primary,
                    selectedTheme.tokens.secondary,
                    selectedTheme.tokens.accent,
                    selectedTheme.tokens.surface,
                  ].map((hex, i) => (
                    <span
                      key={i}
                      className="h-5 w-5 rounded-full border border-black/20"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 28 Supported Languages */}
          <div className="sv-card p-6">
            <div className="text-[11px] font-semibold tracking-[0.2em] text-[#C6A64F] uppercase">
              Global &amp; Indian Language Coverage
            </div>
            <h3 className="font-editorial mt-1 text-2xl font-semibold text-[var(--sv-ink)]">
              Native Scripts + Automatic RTL Layout
            </h3>
            <p className="mt-2 text-xs text-[var(--sv-ink-muted)]">
              Serve each guest at clean localized URLs (`/e/your-event/bn`, `/hi`, `/ar`, `/fr`, `/ja`) with hreflang SEO, localized date formatting, and shared atomic RSVP counts.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(meta?.locales || []).map((loc) => (
                <div
                  key={loc.code}
                  className="rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-2.5 py-1.5 text-xs"
                >
                  <span className="font-semibold text-[var(--sv-ink)]">{loc.nativeName}</span>{' '}
                  <span className="text-[10px] text-[var(--sv-ink-muted)]">
                    {loc.nameEn}
                    {loc.dir === 'rtl' ? ' · RTL' : ''}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-2 text-xs text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Language selection never imposes religious or cultural assumptions.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
