import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Search } from 'lucide-react';
import { apiRequest, type EventThemeDef } from '../lib/api';

interface TemplatesExplorerViewProps {
  selectedThemeKey?: string;
  isAuthenticated?: boolean;
  onSelectTheme: (themeKey: string, family: EventThemeDef['family']) => void;
}

const FAMILIES: Array<{ key: 'ALL' | EventThemeDef['family']; label: string }> = [
  { key: 'ALL', label: 'All Styles' },
  { key: 'WEDDING', label: 'Wedding' },
  { key: 'BIRTHDAY', label: 'Birthday' },
  { key: 'ANNIVERSARY', label: 'Anniversary' },
  { key: 'CORPORATE', label: 'Corporate' },
  { key: 'ENTERTAINMENT', label: 'Entertainment' },
  { key: 'UNIVERSAL', label: 'Universal' },
];

export const TemplatesExplorerView: React.FC<TemplatesExplorerViewProps> = ({
  selectedThemeKey,
  isAuthenticated = false,
  onSelectTheme,
}) => {
  const [themes, setThemes] = useState<EventThemeDef[]>([]);
  const [loading, setLoading] = useState(true);
  const [family, setFamily] = useState<'ALL' | EventThemeDef['family']>('ALL');
  const [query, setQuery] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{ themes: EventThemeDef[] }>('/api/v1/templates')
      .then((res) => {
        if (active && res.ok && res.data?.themes) {
          setThemes(res.data.themes);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return themes.filter((t) => {
      if (family !== 'ALL' && t.family !== family) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.family.toLowerCase().includes(q)
      );
    });
  }, [themes, family, query]);

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#181512]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-[#E6DCCB]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E6F2B]">
              The STARVNT Signature Collection · 100% FREE
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-semibold text-[#181512] mt-1">
              Explore Free Invitation Designs
            </h1>
            <p className="text-sm text-[#5E564D] mt-2 max-w-xl">
              Premium designs at zero cost. Every theme adapts automatically to your language, real photos, and mobile screens. Free account required to customize and publish.
            </p>
          </div>
          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#857A6D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Royal, Floral, Minimal..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-[#DED3BF] bg-white text-sm text-[#181512] focus:outline-none focus:border-[#8E6F2B]"
            />
          </div>
        </div>

        {/* Clean Family Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2 py-6">
          {FAMILIES.map((f) => {
            const active = family === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFamily(f.key)}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#0A0A0F] text-[#FAF6EE]'
                    : 'bg-white border border-[#E2D8C7] text-[#4E463E] hover:border-[#8E6F2B]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-72 rounded-2xl bg-[#EFE8DA] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filtered.map((theme) => {
              const isSelected = selectedThemeKey === theme.key;
              return (
                <article
                  key={theme.key}
                  className={`rounded-2xl border bg-white overflow-hidden transition flex flex-col ${
                    isSelected ? 'border-[#8E6F2B] ring-2 ring-[#C6A64F]/40' : 'border-[#E6DCCB] hover:border-[#B69853]'
                  }`}
                >
                  {/* Authentic Stationery Card Preview rendered from real theme tokens */}
                  <div
                    className="p-6 min-h-[188px] flex flex-col items-center justify-center text-center relative"
                    style={{
                      backgroundColor: theme.tokens.bg,
                      color: theme.tokens.ink,
                      borderBottom: `1px solid ${theme.tokens.border}`,
                    }}
                  >
                    <div
                      className="w-full h-full rounded-xl p-5 flex flex-col items-center justify-center"
                      style={{
                        backgroundColor: theme.tokens.surface,
                        border: `1px solid ${theme.tokens.border}`,
                        borderRadius: theme.tokens.radius,
                      }}
                    >
                      <div
                        className="text-[10px] uppercase tracking-[0.22em] font-semibold"
                        style={{ color: theme.tokens.accent }}
                      >
                        {theme.family} INVITATION
                      </div>
                      <div
                        className="mt-2 text-2xl font-semibold leading-tight"
                        style={{
                          fontFamily: theme.tokens.fontDisplay,
                          color: theme.tokens.primary,
                        }}
                      >
                        {theme.name}
                      </div>
                      <div
                        className="mt-2 w-12 h-[1px]"
                        style={{ backgroundColor: theme.tokens.accent }}
                      />
                      <div
                        className="mt-2 text-xs"
                        style={{ color: theme.tokens.muted, fontFamily: theme.tokens.fontBody }}
                      >
                        Your Event Title · Date · Venue
                      </div>
                    </div>
                  </div>

                  {/* Card Details & Single Clear CTA */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-semibold text-base text-[#181512]">{theme.name}</h2>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-[#7A6F62]">
                          {theme.family}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#61594F] leading-relaxed">{theme.description}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectTheme(theme.key, theme.family)}
                      className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer ${
                        isSelected
                          ? 'bg-[#C6A64F] text-[#0A0A0F]'
                          : 'bg-[#0A0A0F] text-[#FAF6EE] hover:bg-[#23222E]'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="w-4 h-4" />
                          <span>Selected Design</span>
                        </>
                      ) : (
                        <>
                          <span>{isAuthenticated ? 'Use This Free Design' : 'Sign Up Free to Customize'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
