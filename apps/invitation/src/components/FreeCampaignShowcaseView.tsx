import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import {
  FREE_CAMPAIGN_VISUALS,
  MANDATORY_CAMPAIGN_FOOTER,
  type FreeCampaignVisual,
} from '../data/freeCampaignAssets';
import type { AuthUser } from '../lib/api';

interface FreeCampaignShowcaseViewProps {
  user: AuthUser | null;
  onStartSignUp: () => void;
  onStartCreate: () => void;
}

type CopyLang = 'en' | 'bn' | 'hinglish';

const LANG_LABELS: Array<{ key: CopyLang; label: string }> = [
  { key: 'en', label: 'English' },
  { key: 'bn', label: 'বাংলা (Bengali)' },
  { key: 'hinglish', label: 'Hinglish' },
];

export const FreeCampaignShowcaseView: React.FC<FreeCampaignShowcaseViewProps> = ({
  user,
  onStartSignUp,
  onStartCreate,
}) => {
  const [activeLang, setActiveLang] = useState<CopyLang>('en');
  const [selectedVisual, setSelectedVisual] = useState<FreeCampaignVisual | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    setCopiedId(key);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const formatFullAdPack = (visual: FreeCampaignVisual, lang: CopyLang) => {
    const c = visual.copy[lang];
    return [
      `STARVNT INVITE — Visual ${visual.number}: ${visual.title} (${lang.toUpperCase()})`,
      `Headline: ${c.headline}`,
      `Description: ${c.description}`,
      `Primary Ad Copy:\n${c.primaryText}`,
      `CTA: ${c.cta}`,
      `Footer: ${MANDATORY_CAMPAIGN_FOOTER.brand} · ${MANDATORY_CAMPAIGN_FOOTER.poweredBy} · ${MANDATORY_CAMPAIGN_FOOTER.company} · ${MANDATORY_CAMPAIGN_FOOTER.authNotice}`,
    ].join('\n\n');
  };

  return (
    <div className="min-h-screen bg-[#0A0A0F] text-[#FAF6EE]">
      {/* Hero Banner — Midnight Black & Metallic Gold */}
      <section className="border-b border-[#C6A64F]/25">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8">
            <div className="max-w-3xl">
              <p className="text-xs font-semibold tracking-[0.22em] text-[#C6A64F]">
                STARVNT INVITE · Official 10-Visual Launch Campaign
              </p>
              <h1 className="mt-3 font-display text-4xl sm:text-6xl font-semibold leading-[1.06] text-[#FAF6EE]">
                Create Your Digital Invitation{' '}
                <span className="bg-gradient-to-r from-[#FFF1B8] via-[#DFC16E] to-[#C6A64F] bg-clip-text text-transparent">
                  100% FREE
                </span>
              </h1>
              <p className="mt-4 text-base sm:text-lg text-[#CFC7BC] max-w-2xl leading-relaxed">
                Premium experience. Zero cost. Free registration. Explore all 10 studio-rendered 4:5
                (1080 × 1350 px) advertisements with ready-to-publish English, Bengali, and Hinglish ad copy.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A9A094]">
                <span>10 Separate 4:5 Visuals</span>
                <span aria-hidden="true">·</span>
                <span>1080 × 1350 px PNG</span>
                <span aria-hidden="true">·</span>
                <span>English, বাংলা & Hinglish Copy</span>
                <span aria-hidden="true">·</span>
                <span>Free Account Required to Create</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={user ? onStartCreate : onStartSignUp}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#F0D582] to-[#C6A64F] text-[#0A0A0F] text-sm font-bold hover:brightness-105 transition inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
              >
                {user ? <Sparkles className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>{user ? 'Open Free Invitation Builder' : 'Sign Up & Create Free'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Language Switcher Bar */}
          <div className="mt-10 pt-6 border-t border-[#C6A64F]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-[#CFC7BC]">
              <span className="font-semibold text-[#E8CE82]">Ad Copy Language:</span>
              <span>Switch to preview and copy headlines, descriptions, and CTAs.</span>
            </div>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#14141D] border border-[#C6A64F]/25 self-start sm:self-auto">
              {LANG_LABELS.map((lang) => (
                <button
                  key={lang.key}
                  type="button"
                  onClick={() => setActiveLang(lang.key)}
                  className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    activeLang === lang.key
                      ? 'bg-[#C6A64F] text-[#0A0A0F]'
                      : 'text-[#CFC7BC] hover:text-[#FAF6EE]'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 10-Visual 4:5 Campaign Grid */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {FREE_CAMPAIGN_VISUALS.map((visual) => {
            const copy = visual.copy[activeLang];
            const copyKey = `${visual.id}-${activeLang}`;
            return (
              <article
                key={visual.id}
                className="rounded-2xl bg-[#12121A] border border-[#C6A64F]/25 overflow-hidden flex flex-col"
              >
                {/* Exact 4:5 Visual Preview */}
                <div className="relative bg-[#07070B] aspect-[4/5] w-full overflow-hidden border-b border-[#C6A64F]/20">
                  <img
                    src={visual.imageUrl}
                    alt={`Visual ${visual.number} — ${visual.title}: ${visual.onImageHeadline} ${visual.onImageHero}`}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-3 right-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedVisual(visual)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0A0A0F]/85 border border-[#C6A64F]/50 text-[#FAF6EE] text-xs font-semibold hover:bg-[#0A0A0F] transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#C6A64F]" />
                      <span>Inspect</span>
                    </button>
                    <a
                      href={visual.imageUrl}
                      download={visual.downloadName}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#C6A64F] text-[#0A0A0F] text-xs font-bold hover:bg-[#DFC16E] transition inline-flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>1080×1350 PNG</span>
                    </a>
                  </div>
                </div>

                {/* Trilingual Ad Copy & Metadata */}
                <div className="p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#A9A094]">
                      <span>
                        Visual {visual.number} · {visual.title}
                      </span>
                      <span className="tabular-nums">
                        {visual.aspectRatio} · {visual.resolution}
                      </span>
                    </div>

                    <h2 className="font-display text-2xl font-semibold text-[#FAF6EE] leading-snug">
                      {copy.headline}
                    </h2>

                    <p className="text-xs font-medium text-[#E8CE82]">{copy.description}</p>

                    <p className="text-sm text-[#CFC7BC] leading-relaxed">{copy.primaryText}</p>
                  </div>

                  <div className="pt-4 border-t border-[#C6A64F]/15 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-[#CFC7BC]">
                      <span className="text-[#8E8579]">CTA: </span>
                      <span className="font-semibold text-[#FAF6EE]">{copy.cta}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(copyKey, formatFullAdPack(visual, activeLang))}
                      className="min-h-[40px] px-4 py-2 rounded-lg border border-[#C6A64F]/40 text-[#E8CE82] text-xs font-semibold hover:bg-[#C6A64F]/10 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {copiedId === copyKey ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied Ad Copy</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy {activeLang === 'bn' ? 'বাংলা' : activeLang === 'hinglish' ? 'Hinglish' : 'English'} Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Truth-in-Advertising & Mandatory Footer Banner */}
        <div className="mt-14 rounded-2xl bg-[#12121A] border border-[#C6A64F]/25 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="text-xs font-semibold tracking-[0.2em] text-[#C6A64F]">
              {MANDATORY_CAMPAIGN_FOOTER.brand} · {MANDATORY_CAMPAIGN_FOOTER.poweredBy}
            </div>
            <h3 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE]">
              STARVNT INVITE — Don&apos;t Just Invite. Create an Experience.
            </h3>
            <p className="text-xs sm:text-sm text-[#BDB5AA] leading-relaxed">
              {MANDATORY_CAMPAIGN_FOOTER.disclosure}
            </p>
          </div>
          <button
            type="button"
            onClick={user ? onStartCreate : onStartSignUp}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#F0D582] to-[#C6A64F] text-[#0A0A0F] text-sm font-bold hover:brightness-105 transition inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{user ? 'Create Your Free Invitation' : 'Register Free. Celebrate Beautifully.'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Lightbox Modal for Full Visual + All 3 Languages Side by Side */}
      {selectedVisual && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Visual ${selectedVisual.number} preview`}
        >
          <div className="w-full max-w-5xl rounded-2xl bg-[#12121A] border border-[#C6A64F]/35 overflow-hidden grid grid-cols-1 lg:grid-cols-12 max-h-[92vh]">
            <div className="lg:col-span-5 bg-[#07070B] flex items-center justify-center p-4 border-b lg:border-b-0 lg:border-r border-[#C6A64F]/20">
              <img
                src={selectedVisual.imageUrl}
                alt={`Visual ${selectedVisual.number} — ${selectedVisual.title}`}
                referrerPolicy="no-referrer"
                className="max-h-[76vh] w-auto object-contain rounded-lg"
              />
            </div>
            <div className="lg:col-span-7 p-6 overflow-y-auto space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold tracking-wider text-[#C6A64F]">
                    Visual {selectedVisual.number} · {selectedVisual.pillar} · {selectedVisual.resolution} ({selectedVisual.aspectRatio})
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#FAF6EE] mt-1">
                    {selectedVisual.title}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedVisual(null)}
                  aria-label="Close preview"
                  className="min-h-[40px] min-w-[40px] rounded-lg border border-[#C6A64F]/30 text-[#FAF6EE] hover:bg-[#1E1E2B] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {(['en', 'bn', 'hinglish'] as CopyLang[]).map((lang) => {
                const c = selectedVisual.copy[lang];
                const modalKey = `modal-${selectedVisual.id}-${lang}`;
                return (
                  <div
                    key={lang}
                    className="rounded-xl bg-[#0A0A0F] border border-[#C6A64F]/20 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#E8CE82]">
                        {lang === 'en' ? 'English Copy' : lang === 'bn' ? 'বাংলা (Bengali) Copy' : 'Hinglish Copy'}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(modalKey, formatFullAdPack(selectedVisual, lang))}
                        className="text-xs font-semibold text-[#CFC7BC] hover:text-[#FAF6EE] inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedId === modalKey ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === modalKey ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="text-sm font-semibold text-[#FAF6EE]">{c.headline}</div>
                    <div className="text-xs text-[#C6A64F]">{c.description}</div>
                    <p className="text-xs text-[#CFC7BC] leading-relaxed">{c.primaryText}</p>
                    <div className="text-xs text-[#A9A094]">
                      CTA: <span className="text-[#FAF6EE] font-semibold">{c.cta}</span>
                    </div>
                  </div>
                );
              })}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <a
                  href={selectedVisual.imageUrl}
                  download={selectedVisual.downloadName}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#C6A64F] text-[#0A0A0F] text-xs font-bold hover:bg-[#DFC16E] transition inline-flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  <span>Download 1080×1350 PNG</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedVisual(null);
                    if (user) onStartCreate();
                    else onStartSignUp();
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#C6A64F]/40 text-[#FAF6EE] text-xs font-semibold hover:bg-[#1C1C28] transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>{user ? 'Create Your Free Invitation' : 'Sign Up & Create Free'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
