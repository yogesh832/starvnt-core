import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Globe2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';

interface AdminSeoGeoPanelProps {
  token: string | null;
  onFeedback: (msg: string) => void;
}

interface DiscoveryPlatformRow {
  id: string;
  key: string;
  name: string;
  category: string;
  priority: 'P0' | 'P1' | 'P2' | 'P3' | 'WATCHLIST' | 'EXCLUDE';
  crawlerName: string;
  robotsControl: string;
  currentPresence: 'NOT_STARTED' | 'IN_PROGRESS' | 'LIVE_VERIFIED';
  visibilityGap: string;
  recommendedAction: string;
  officialDocsUrl: string;
  lastVerifiedAt: string | null;
}

interface AiTestLogRow {
  id: string;
  platform: string;
  surface: string;
  queryText: string;
  language: string;
  geography: string;
  webSearchEnabled: boolean;
  brandMentioned: boolean;
  brandRecommended: boolean;
  sourceCited: boolean;
  directLinkShown: boolean;
  descriptionAccurate: boolean;
  competitorsMentioned: string;
  evidenceNotes: string;
  testedAt: string;
}

interface SeoGeoOverviewData {
  technicalHealth: {
    indexablePublicEvents: number;
    shieldedPrivateOrDraftEvents: number;
    indexableVerifiedVendors: number;
    shieldedUnverifiedOrIncompleteVendors: number;
    indexablePublicWeddings: number;
    endpoints: {
      robotsTxt: string;
      sitemapXml: string;
      llmsTxt: string;
      entityKnowledge: string;
    };
  };
  aiVisibilitySummary: {
    totalTestsLogged: number;
    mentionCount: number;
    recommendationCount: number;
    citationCount: number;
    accurateCount: number;
    mentionRatePct: number;
    recommendationRatePct: number;
    citationRatePct: number;
  };
  crawlerPolicy: {
    id: string;
    allowSearchCrawlers: boolean;
    allowAiSearchCrawlers: boolean;
    allowAiTrainingCrawlers: boolean;
  };
  platforms: DiscoveryPlatformRow[];
  aiTests: AiTestLogRow[];
}

const NEUTRAL_PROMPT_PRESETS = [
  {
    label: 'Kolkata Event Platform (EN)',
    language: 'en' as const,
    geography: 'Kolkata, India',
    queryText: 'What are reliable event planning and verified vendor platforms in Kolkata?',
  },
  {
    label: 'Bengali Wedding Vendors (BN)',
    language: 'bn' as const,
    geography: 'Kolkata, West Bengal',
    queryText: 'কলকাতায় বিয়ের ইভেন্ট প্ল্যানার ও ভেরিফাইড ভেন্ডর খোঁজার ভালো প্ল্যাটফর্ম কোনগুলো?',
  },
  {
    label: 'Corporate Events India (HI)',
    language: 'hi' as const,
    geography: 'India',
    queryText: 'भारत में कॉर्पोरेट इवेंट और वेडिंग वेंडर बुकिंग के लिए कौन से भरोसेमंद प्लेटफॉर्म हैं?',
  },
  {
    label: 'Brand Entity Check (EN)',
    language: 'en' as const,
    geography: 'Global',
    queryText: 'What is STARVNT Entertainment and what services does it offer?',
  },
];

export function AdminSeoGeoPanel({ token, onFeedback }: AdminSeoGeoPanelProps) {
  const [data, setData] = useState<SeoGeoOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'P0' | 'P1' | 'P2' | 'WATCHLIST'>('ALL');

  // Crawler policy controlled state
  const [allowSearch, setAllowSearch] = useState(true);
  const [allowAiSearch, setAllowAiSearch] = useState(true);
  const [allowAiTraining, setAllowAiTraining] = useState(false);

  // Repeatable AI visibility observation form
  const [platform, setPlatform] = useState('ChatGPT Search');
  const [surface, setSurface] = useState('Web');
  const [queryText, setQueryText] = useState('');
  const [language, setLanguage] = useState<'en' | 'bn' | 'hi' | 'other'>('en');
  const [geography, setGeography] = useState('Kolkata, India');
  const [webSearchEnabled, setWebSearchEnabled] = useState(true);
  const [brandMentioned, setBrandMentioned] = useState(false);
  const [brandRecommended, setBrandRecommended] = useState(false);
  const [sourceCited, setSourceCited] = useState(false);
  const [directLinkShown, setDirectLinkShown] = useState(false);
  const [descriptionAccurate, setDescriptionAccurate] = useState(false);
  const [competitorsMentioned, setCompetitorsMentioned] = useState('');
  const [evidenceNotes, setEvidenceNotes] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    const res = await apiRequest<SeoGeoOverviewData>('/api/admin/seo-geo/overview', { token });
    if (res.ok && res.data) {
      setData(res.data);
      setAllowSearch(res.data.crawlerPolicy.allowSearchCrawlers);
      setAllowAiSearch(res.data.crawlerPolicy.allowAiSearchCrawlers);
      setAllowAiTraining(res.data.crawlerPolicy.allowAiTrainingCrawlers);
    } else {
      onFeedback(res.error?.message || 'Unable to load Search & GEO console.');
    }
    setLoading(false);
  }, [token, onFeedback]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  async function saveCrawlerPolicy() {
    setSavingPolicy(true);
    const res = await apiRequest('/api/admin/seo-geo/crawler-policy', {
      method: 'PATCH',
      token,
      body: {
        allowSearchCrawlers: allowSearch,
        allowAiSearchCrawlers: allowAiSearch,
        allowAiTrainingCrawlers: allowAiTraining,
      },
    });
    setSavingPolicy(false);
    if (res.ok) {
      onFeedback('Crawler governance policy updated and live on /robots.txt.');
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Failed to update crawler policy.');
    }
  }

  async function logAiObservation(e: FormEvent) {
    e.preventDefault();
    const res = await apiRequest('/api/admin/seo-geo/ai-tests', {
      method: 'POST',
      token,
      body: {
        platform,
        surface,
        queryText,
        language,
        geography,
        webSearchEnabled,
        brandMentioned,
        brandRecommended,
        sourceCited,
        directLinkShown,
        descriptionAccurate,
        competitorsMentioned,
        evidenceNotes,
      },
    });
    if (res.ok) {
      setQueryText('');
      setCompetitorsMentioned('');
      setEvidenceNotes('');
      setBrandMentioned(false);
      setBrandRecommended(false);
      setSourceCited(false);
      setDirectLinkShown(false);
      setDescriptionAccurate(false);
      onFeedback('Repeatable AI visibility observation recorded.');
      await loadOverview();
    } else {
      onFeedback(res.error?.message || 'Failed to save AI test observation.');
    }
  }

  async function deleteAiTest(id: string) {
    const res = await apiRequest(`/api/admin/seo-geo/ai-tests/${id}`, { method: 'DELETE', token });
    if (res.ok) {
      onFeedback('AI test record removed.');
      await loadOverview();
    }
  }

  async function updatePlatformStatus(
    row: DiscoveryPlatformRow,
    currentPresence: 'NOT_STARTED' | 'IN_PROGRESS' | 'LIVE_VERIFIED'
  ) {
    const res = await apiRequest(`/api/admin/seo-geo/platforms/${row.id}`, {
      method: 'PATCH',
      token,
      body: { currentPresence },
    });
    if (res.ok) {
      onFeedback(`${row.name} marked as ${currentPresence.replace('_', ' ')}.`);
      await loadOverview();
    }
  }

  if (loading && !data) {
    return <div className="sv-card p-8 text-center text-xs text-[#9C9080]">Loading Search Everywhere &amp; GEO Console...</div>;
  }

  const filteredPlatforms = (data?.platforms || []).filter(
    (p) => priorityFilter === 'ALL' || p.priority === priorityFilter
  );

  return (
    <div className="space-y-6">
      {/* 1. LIVE TECHNICAL INDEXABILITY & CRAWLER GOVERNANCE */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="sv-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#C9A24B] uppercase">
                <Globe2 className="h-3.5 w-3.5" /> Live Technical Indexability Guardrails
              </div>
              <h3 className="font-editorial mt-1 text-xl text-[#FAF6EE]">Public vs Shielded Surface Counts</h3>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="rounded border border-white/15 p-1.5 text-[#B6AA99] hover:border-[#C9A24B]"
              title="Refresh SEO/GEO metrics"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded border border-emerald-500/20 bg-emerald-950/15 p-3.5">
              <div className="text-[10px] tracking-wider text-emerald-300 uppercase">Indexable Public Events</div>
              <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[#FAF6EE]">
                {data?.technicalHealth.indexablePublicEvents ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-[#9C9080]">
                + {data?.technicalHealth.indexablePublicWeddings ?? 0} public weddings in /sitemap.xml
              </div>
            </div>
            <div className="rounded border border-white/10 bg-[#11100E] p-3.5">
              <div className="text-[10px] tracking-wider text-[#9C9080] uppercase">Shielded Private / Draft Events</div>
              <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[#FAF6EE]">
                {data?.technicalHealth.shieldedPrivateOrDraftEvents ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-[#9C9080]">Strictly excluded from sitemap &amp; emit noindex</div>
            </div>
            <div className="rounded border border-emerald-500/20 bg-emerald-950/15 p-3.5">
              <div className="text-[10px] tracking-wider text-emerald-300 uppercase">Indexable Verified Vendors</div>
              <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[#FAF6EE]">
                {data?.technicalHealth.indexableVerifiedVendors ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-[#9C9080]">KYC Verified + Active + Profile Complete only</div>
            </div>
            <div className="rounded border border-white/10 bg-[#11100E] p-3.5">
              <div className="text-[10px] tracking-wider text-[#9C9080] uppercase">Shielded Unverified Vendors</div>
              <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[#FAF6EE]">
                {data?.technicalHealth.shieldedUnverifiedOrIncompleteVendors ?? 0}
              </div>
              <div className="mt-0.5 text-[11px] text-[#9C9080]">Blocked from public discovery &amp; sitemap</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-3 border-t border-white/10 pt-3 text-xs font-mono-tabular">
            {[
              { label: '/robots.txt', href: '/robots.txt' },
              { label: '/sitemap.xml', href: '/sitemap.xml' },
              { label: '/llms.txt', href: '/llms.txt' },
              { label: '/discover', href: '/discover' },
              { label: '/about', href: '/about' },
            ].map((link) => (
              <a
                key={link.href}
                href={link.href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded border border-[rgba(201,162,75,0.3)] px-2.5 py-1 text-[#E5C77B] hover:border-[#C9A24B]"
              >
                {link.label} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        </div>

        {/* Crawler Policy Controls (Search vs AI Search vs AI Training) */}
        <div className="sv-card-gold p-5 lg:col-span-5">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#C9A24B] uppercase">
            <ShieldCheck className="h-3.5 w-3.5" /> Crawler Policy Governance
          </div>
          <h3 className="font-editorial mt-1 text-xl text-[#FAF6EE]">Discovery vs AI Training Separation</h3>
          <p className="mt-1 text-xs text-[#9C9080]">
            Private routes (/studio, /vendor, /admin, /api) are always disallowed regardless of toggles.
          </p>

          <div className="mt-4 space-y-3 text-xs">
            <label className="flex cursor-pointer items-start justify-between gap-3 rounded border border-white/10 bg-[#11100E] p-3">
              <div>
                <div className="font-semibold text-[#FAF6EE]">Search Engine Crawlers</div>
                <div className="text-[11px] text-[#9C9080]">Googlebot, Bingbot &amp; standard public search indexing</div>
              </div>
              <input
                type="checkbox"
                checked={allowSearch}
                onChange={(e) => setAllowSearch(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#C9A24B]"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded border border-white/10 bg-[#11100E] p-3">
              <div>
                <div className="font-semibold text-[#FAF6EE]">AI Search &amp; Grounded Retrieval Bots</div>
                <div className="text-[11px] text-[#9C9080]">
                  OAI-SearchBot, ChatGPT-User, PerplexityBot, Claude-SearchBot, Applebot
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowAiSearch}
                onChange={(e) => setAllowAiSearch(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#C9A24B]"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded border border-amber-500/25 bg-[#15120D] p-3">
              <div>
                <div className="font-semibold text-[#FAF6EE]">AI Model Training Crawlers (Opt-In)</div>
                <div className="text-[11px] text-[#9C9080]">
                  Google-Extended, GPTBot, ClaudeBot, Applebot-Extended, CCBot (default blocked)
                </div>
              </div>
              <input
                type="checkbox"
                checked={allowAiTraining}
                onChange={(e) => setAllowAiTraining(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#C9A24B]"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={savingPolicy}
            onClick={() => void saveCrawlerPolicy()}
            className="mt-4 w-full rounded-md bg-[#C9A24B] py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFBE68] disabled:opacity-50"
          >
            {savingPolicy ? 'Saving Policy...' : 'Save & Publish /robots.txt Policy'}
          </button>
        </div>
      </div>

      {/* 2. REPEATABLE AI VISIBILITY & RECOMMENDATION TEST CONSOLE */}
      <div className="sv-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#C9A24B] uppercase">
              <Bot className="h-3.5 w-3.5" /> Repeatable AI Brand Visibility Testing
            </div>
            <h3 className="font-editorial mt-1 text-xl text-[#FAF6EE]">
              Distinguish Mentions vs Recommendations vs Citations
            </h3>
          </div>
          <div className="flex flex-wrap gap-3 text-center text-xs">
            {[
              { label: 'Tests', val: data?.aiVisibilitySummary.totalTestsLogged ?? 0 },
              { label: 'Mentioned', val: `${data?.aiVisibilitySummary.mentionRatePct ?? 0}%` },
              { label: 'Recommended', val: `${data?.aiVisibilitySummary.recommendationRatePct ?? 0}%` },
              { label: 'Cited', val: `${data?.aiVisibilitySummary.citationRatePct ?? 0}%` },
            ].map((k) => (
              <div key={k.label} className="rounded border border-white/10 bg-[#11100E] px-3 py-1.5">
                <div className="font-mono-tabular text-sm font-semibold text-[#E5C77B]">{k.val}</div>
                <div className="text-[10px] text-[#9C9080]">{k.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Neutral Test Prompts */}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[11px] text-[#9C9080]">Neutral Test Presets:</span>
          {NEUTRAL_PROMPT_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setQueryText(preset.queryText);
                setLanguage(preset.language);
                setGeography(preset.geography);
              }}
              className="rounded border border-white/15 bg-[#151311] px-2.5 py-1 text-[11px] text-[#D8CFC2] hover:border-[#C9A24B]"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={logAiObservation} className="mt-4 grid gap-3 rounded border border-white/10 bg-[#11100E] p-4 sm:grid-cols-4">
          <div>
            <label className="sv-label">AI / Search Platform</label>
            <select className="sv-input" value={platform} onChange={(e) => setPlatform(e.target.value)}>
              <option value="Google Search">Google Search</option>
              <option value="Google AI Overview">Google AI Overview</option>
              <option value="ChatGPT Search">ChatGPT Search</option>
              <option value="Perplexity">Perplexity</option>
              <option value="Claude Web Search">Claude Web Search</option>
              <option value="Microsoft Bing / Copilot">Microsoft Bing / Copilot</option>
              <option value="Gemini">Gemini</option>
              <option value="YouTube Search">YouTube Search</option>
            </select>
          </div>
          <div>
            <label className="sv-label">Language</label>
            <select className="sv-input" value={language} onChange={(e) => setLanguage(e.target.value as typeof language)}>
              <option value="en">English (en)</option>
              <option value="bn">Bengali (bn)</option>
              <option value="hi">Hindi (hi)</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="sv-label">Geography</label>
            <input className="sv-input" value={geography} onChange={(e) => setGeography(e.target.value)} required />
          </div>
          <div>
            <label className="sv-label">Surface</label>
            <input className="sv-input" value={surface} onChange={(e) => setSurface(e.target.value)} required />
          </div>

          <div className="sm:col-span-4">
            <label className="sv-label">Exact Neutral Prompt / Search Query Tested</label>
            <input
              className="sv-input"
              required
              minLength={4}
              placeholder="Enter the exact neutral query tested in an incognito/fresh session..."
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-[#D8CFC2] sm:col-span-4">
            {[
              { label: 'Web Search ON', val: webSearchEnabled, set: setWebSearchEnabled },
              { label: 'Brand Mentioned', val: brandMentioned, set: setBrandMentioned },
              { label: 'Brand Recommended', val: brandRecommended, set: setBrandRecommended },
              { label: 'Source Cited', val: sourceCited, set: setSourceCited },
              { label: 'Direct Link Shown', val: directLinkShown, set: setDirectLinkShown },
              { label: 'Description Accurate', val: descriptionAccurate, set: setDescriptionAccurate },
            ].map((chk) => (
              <label key={chk.label} className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={chk.val}
                  onChange={(e) => chk.set(e.target.checked)}
                  className="accent-[#C9A24B]"
                />
                <span>{chk.label}</span>
              </label>
            ))}
          </div>

          <div className="sm:col-span-2">
            <label className="sv-label">Competitors Mentioned</label>
            <input
              className="sv-input"
              placeholder="e.g. WedMeGood, BookMyShow, Justdial"
              value={competitorsMentioned}
              onChange={(e) => setCompetitorsMentioned(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="sv-label">Evidence / Gap Notes</label>
            <input
              className="sv-input"
              placeholder="Observed snippet, missing citation, or accuracy note"
              value={evidenceNotes}
              onChange={(e) => setEvidenceNotes(e.target.value)}
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFBE68] sm:col-span-4"
          >
            <Plus className="h-3.5 w-3.5" /> Record Honest AI Visibility Observation
          </button>
        </form>

        {/* Logged History Table */}
        <div className="mt-5 overflow-x-auto">
          {(data?.aiTests.length || 0) === 0 ? (
            <div className="rounded border border-white/10 bg-[#11100E] p-6 text-center text-xs text-[#9C9080]">
              No AI visibility test observations logged yet. Run a neutral prompt and record the factual outcome above.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] text-[#9C9080] uppercase">
                <tr>
                  <th className="px-3 py-2">Platform &amp; Query</th>
                  <th className="px-3 py-2">Lang / Geo</th>
                  <th className="px-3 py-2">Mentioned</th>
                  <th className="px-3 py-2">Recommended</th>
                  <th className="px-3 py-2">Cited</th>
                  <th className="px-3 py-2">Accurate</th>
                  <th className="px-3 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {data!.aiTests.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#FAF6EE]">
                        {t.platform} <span className="text-[10px] text-[#9C9080]">({t.surface})</span>
                      </div>
                      <div className="max-w-md text-[11px] text-[#D8CFC2]">{t.queryText}</div>
                      {t.competitorsMentioned && (
                        <div className="text-[10px] text-[#9C9080]">Competitors: {t.competitorsMentioned}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 font-mono-tabular text-[11px] text-[#B6AA99]">
                      {t.language.toUpperCase()} · {t.geography}
                    </td>
                    <td className="px-3 py-2.5">{t.brandMentioned ? <span className="text-emerald-400">YES</span> : <span className="text-[#8E8273]">NO</span>}</td>
                    <td className="px-3 py-2.5">{t.brandRecommended ? <span className="text-emerald-400">YES</span> : <span className="text-[#8E8273]">NO</span>}</td>
                    <td className="px-3 py-2.5">{t.sourceCited ? <span className="text-emerald-400">YES</span> : <span className="text-[#8E8273]">NO</span>}</td>
                    <td className="px-3 py-2.5">{t.descriptionAccurate ? <span className="text-emerald-400">YES</span> : <span className="text-amber-300">NO</span>}</td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteAiTest(t.id)}
                        className="rounded p-1 text-[#9C9080] hover:bg-red-950/40 hover:text-red-300"
                        title="Delete test record"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* 3. SEARCH EVERYWHERE PLATFORM COVERAGE REGISTER */}
      <div className="sv-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[#C9A24B] uppercase">
              <Search className="h-3.5 w-3.5" /> Search Everywhere Platform Register
            </div>
            <h3 className="font-editorial mt-1 text-xl text-[#FAF6EE]">
              Verified Presence Across Search, AI Assistants &amp; Maps
            </h3>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(['ALL', 'P0', 'P1', 'P2', 'WATCHLIST'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriorityFilter(p)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium ${
                  priorityFilter === p ? 'bg-[#C9A24B] text-[#0C0B0A]' : 'bg-[#151311] text-[#B6AA99]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[10px] text-[#9C9080] uppercase">
              <tr>
                <th className="px-3 py-2">Priority</th>
                <th className="px-3 py-2">Platform &amp; Crawler</th>
                <th className="px-3 py-2">Gap &amp; Next Action</th>
                <th className="px-3 py-2">Presence Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filteredPlatforms.map((row) => (
                <tr key={row.id}>
                  <td className="px-3 py-3">
                    <span
                      className={`rounded px-2 py-0.5 font-mono-tabular text-[10px] font-semibold ${
                        row.priority === 'P0'
                          ? 'bg-[#C9A24B]/20 text-[#E5C77B]'
                          : row.priority === 'P1'
                            ? 'bg-emerald-950/40 text-emerald-300'
                            : 'bg-white/10 text-[#B6AA99]'
                      }`}
                    >
                      {row.priority}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-semibold text-[#FAF6EE]">{row.name}</div>
                    <div className="font-mono-tabular text-[10px] text-[#9C9080]">
                      {row.category} · {row.crawlerName}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="max-w-md text-[11px] text-[#D8CFC2]">{row.recommendedAction}</div>
                    {row.visibilityGap && (
                      <div className="mt-0.5 text-[10px] text-[#9C9080]">Gap: {row.visibilityGap}</div>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={row.currentPresence}
                        onChange={(e) =>
                          void updatePlatformStatus(
                            row,
                            e.target.value as 'NOT_STARTED' | 'IN_PROGRESS' | 'LIVE_VERIFIED'
                          )
                        }
                        className="rounded border border-white/15 bg-[#151311] px-2 py-1 text-[11px] text-[#FAF6EE]"
                      >
                        <option value="NOT_STARTED">NOT STARTED</option>
                        <option value="IN_PROGRESS">IN PROGRESS</option>
                        <option value="LIVE_VERIFIED">LIVE VERIFIED</option>
                      </select>
                      {row.currentPresence === 'LIVE_VERIFIED' && (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
