import { appPath } from '../lib/appPath';
import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  FileImage,
  Globe,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Trash2,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  apiRequest,
  compressImageFile,
  type AuthUser,
  type EventSummaryItem,
  type EventVerseMeta,
  type ExtractedEventPayload,
} from '../lib/api';

interface EventVerseDashboardProps {
  user: AuthUser;
  token: string | null;
  onOpenEvent: (eventId: string) => void;
  onOpenGuestIntelligence?: (eventId: string) => void;
  onOpenLegacyWeddingStudio: () => void;
}

type CreateMode = 'guided' | 'aura-chat' | 'voice' | 'scanner';

export function EventVerseDashboard({
  user,
  token,
  onOpenEvent,
  onOpenGuestIntelligence,
  onOpenLegacyWeddingStudio,
}: EventVerseDashboardProps) {
  const [meta, setMeta] = useState<EventVerseMeta | null>(null);
  const [events, setEvents] = useState<EventSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [createMode, setCreateMode] = useState<CreateMode>('guided');
  const [catGroup, setCatGroup] = useState<'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT' | 'CUSTOM'>('PERSONAL');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState('wedding');
  const [newTitle, setNewTitle] = useState('');
  const [newVenue, setNewVenue] = useState('');
  const [newStartLocal, setNewStartLocal] = useState('');
  const [creating, setCreating] = useState(false);

  // Aura+ Conversational / Voice / Scanner state
  const [auraPrompt, setAuraPrompt] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extracted, setExtracted] = useState<ExtractedEventPayload | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError(null);
    const [mRes, eRes] = await Promise.all([
      apiRequest<EventVerseMeta>('/api/v1/meta', { token }),
      apiRequest<{ events: EventSummaryItem[] }>('/api/v1/events', { token }),
    ]);
    if (mRes.ok && mRes.data) setMeta(mRes.data);
    if (eRes.ok && eRes.data) setEvents(eRes.data.events);
    else if (eRes.error) setError(eRes.error.message);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
    const w = window as unknown as Record<string, unknown>;
    setVoiceSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);

  async function handleGuidedCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    const res = await apiRequest<{ event: { id: string } }>('/api/v1/events', {
      method: 'POST',
      token,
      body: {
        categoryKey: selectedCategoryKey,
        titleEn: newTitle.trim(),
        venueName: newVenue.trim(),
        startUtc: newStartLocal ? new Date(newStartLocal).toISOString() : null,
      },
    });
    setCreating(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Could not create event.');
      return;
    }
    setCreateOpen(false);
    setNewTitle('');
    setNewVenue('');
    setNewStartLocal('');
    onOpenEvent(res.data.event.id);
  }

  async function handleAuraExtract() {
    if (auraPrompt.trim().length < 10) {
      setError('Describe your event in at least 10 characters of English.');
      return;
    }
    setExtracting(true);
    setError(null);
    const res = await apiRequest<{ extracted: ExtractedEventPayload }>('/api/v1/ai/extract-event', {
      method: 'POST',
      token,
      body: { description: auraPrompt.trim() },
    });
    setExtracting(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Aura+ AI extraction failed.');
      return;
    }
    setExtracted(res.data.extracted);
  }

  async function handleScanDocument(file: File) {
    setExtracting(true);
    setError(null);
    const compressed = await compressImageFile(file, 1600, 0.85);
    const fd = new FormData();
    fd.append('file', compressed);
    const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(appPath('/api/v1/ai/scan-document'), {
      method: 'POST',
      headers,
      credentials: 'include',
      body: fd,
    });
    const j = await res.json();
    setExtracting(false);
    if (!res.ok || !j.ok || !j.data?.extracted) {
      setError(j.error?.message || 'Document scan failed.');
      return;
    }
    setExtracted(j.data.extracted);
  }

  async function handleCreateFromExtracted() {
    if (!extracted) return;
    setCreating(true);
    setError(null);
    const validStart =
      extracted.startIso && !Number.isNaN(Date.parse(extracted.startIso))
        ? new Date(extracted.startIso).toISOString()
        : null;
    const res = await apiRequest<{ event: { id: string } }>('/api/v1/events', {
      method: 'POST',
      token,
      body: {
        categoryKey: extracted.categoryKey,
        titleEn: extracted.titleEn,
        subtitleEn: extracted.subtitleEn,
        descriptionEn: extracted.descriptionEn,
        welcomeMessageEn: extracted.welcomeMessageEn,
        hostNameEn: extracted.hostNameEn,
        startUtc: validStart,
        venueName: extracted.venueName,
        venueAddress: extracted.venueAddress,
        themeKey: extracted.recommendedThemeKey,
        preferredTone: extracted.recommendedTone,
        categoryData: extracted.categoryData,
        scheduleItems: extracted.scheduleItems,
      },
    });
    setCreating(false);
    if (!res.ok || !res.data) {
      setError(res.error?.message || 'Could not create event from extracted details.');
      return;
    }
    setCreateOpen(false);
    setExtracted(null);
    setAuraPrompt('');
    onOpenEvent(res.data.event.id);
  }

  function toggleVoiceDictation() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as Record<string, unknown>;
    const SpeechRec = (w.SpeechRecognition || w.webkitSpeechRecognition) as
      | (new () => {
          lang: string;
          continuous: boolean;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        })
      | undefined;
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (e) => {
      let text = '';
      for (let i = 0; i < e.results.length; i++) {
        text += e.results[i][0].transcript + ' ';
      }
      setAuraPrompt((prev) => `${prev.trim()} ${text.trim()}`.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  }

  async function handleDeleteEvent(id: string, title: string) {
    if (!window.confirm(`Delete "${title || 'Untitled Event'}" and all uploaded media permanently?`)) return;
    const res = await apiRequest(`/api/v1/events/${id}`, { method: 'DELETE', token });
    if (res.ok) {
      setEvents((prev) => prev.filter((e) => e.id !== id));
    }
  }

  const totalRegs = events.reduce((s, e) => s + e.counts.registrations, 0);
  const totalVisits = events.reduce((s, e) => s + e.totalVisits, 0);
  const publishedCount = events.filter((e) => e.status === 'PUBLISHED').length;

  return (
    <div className="mx-auto max-w-[1380px] px-4 py-8 lg:px-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--sv-border-subtle)] pb-6">
        <div>
          <div className="text-[11px] font-semibold tracking-[0.2em] text-[var(--sv-gold)] uppercase">
            STARVNT EventVerse AI · Client Hub
          </div>
          <h1 className="font-editorial mt-1 text-3xl font-semibold text-[var(--sv-ink)] sm:text-4xl">
            Welcome, {user.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--sv-ink-muted)]">
            Enter event details once in English. Let Aura+ AI localize across 28 languages and publish live microsites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenLegacyWeddingStudio}
            className="rounded-md border border-[var(--sv-border)] px-3.5 py-2 text-xs font-medium text-[var(--sv-ink)] hover:border-[var(--sv-gold)]"
          >
            Classic Bengali Wedding Studio
          </button>
          <button
            type="button"
            onClick={() => {
              setExtracted(null);
              setError(null);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68]"
          >
            <Plus className="h-4 w-4" /> Create New Event
          </button>
        </div>
      </div>

      {/* Real Database KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="sv-card p-4">
          <div className="text-[11px] tracking-wider text-[var(--sv-ink-muted)] uppercase">My Events</div>
          <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[var(--sv-ink)]">{events.length}</div>
        </div>
        <div className="sv-card p-4">
          <div className="text-[11px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Live Published</div>
          <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[#C6A64F]">{publishedCount}</div>
        </div>
        <div className="sv-card p-4">
          <div className="text-[11px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Total RSVPs / Regs</div>
          <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[var(--sv-ink)]">{totalRegs}</div>
        </div>
        <div className="sv-card p-4">
          <div className="text-[11px] tracking-wider text-[var(--sv-ink-muted)] uppercase">Total Microsite Visits</div>
          <div className="font-mono-tabular mt-1 text-2xl font-semibold text-[var(--sv-ink)]">{totalVisits}</div>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Event Cards Grid */}
      <div className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-editorial text-2xl font-semibold text-[var(--sv-ink)]">Your Event Workspaces</h2>
          {meta && (
            <span className="text-xs text-[var(--sv-ink-muted)]">
              Aura+ AI ({meta.ai.activeModel}):{' '}
              <strong className={meta.ai.geminiConfigured ? 'text-emerald-400' : 'text-amber-400'}>
                {meta.ai.geminiConfigured ? 'Active' : 'Needs GEMINI_API_KEY'}
              </strong>
            </span>
          )}
        </div>

        {loading ? (
          <div className="sv-card p-10 text-center text-sm text-[var(--sv-ink-muted)]">Loading your events...</div>
        ) : events.length === 0 ? (
          <div className="sv-card-gold p-10 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#C6A64F]" />
            <h3 className="font-editorial mt-3 text-2xl font-semibold text-[var(--sv-ink)]">
              Create your first multilingual event website
            </h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-[var(--sv-ink-muted)]">
              Weddings, birthdays, corporate summits, product launches, concerts, or custom celebrations — start from a guided category form, speak or type in English with Aura+ AI, or scan an existing invitation card.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setCreateMode('guided');
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-5 py-2.5 text-xs font-semibold text-[#0A0A0F]"
              >
                <Plus className="h-4 w-4" /> Guided Event Builder
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreateMode('aura-chat');
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-md border border-[var(--sv-border)] px-5 py-2.5 text-xs font-semibold text-[var(--sv-ink)] hover:border-[#C6A64F]"
              >
                <Wand2 className="h-4 w-4 text-[#C6A64F]" /> Describe with Aura+ AI
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const catLabel = meta?.categories.find((c) => c.key === ev.categoryKey)?.label || ev.categoryKey;
              return (
                <div key={ev.id} className="sv-card flex flex-col justify-between p-5 transition hover:border-[var(--sv-gold)]">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold tracking-[0.14em] text-[var(--sv-gold)] uppercase">
                        {catLabel}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          ev.status === 'PUBLISHED'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-white/10 text-[var(--sv-ink-muted)]'
                        }`}
                      >
                        {ev.status}
                      </span>
                    </div>
                    <h3 className="font-editorial mt-2 text-2xl font-semibold text-[var(--sv-ink)]">
                      {ev.titleEn || '(Untitled Draft)'}
                    </h3>
                    <div className="mt-2 space-y-1 text-xs text-[var(--sv-ink-muted)]">
                      {ev.startUtc && (
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-[#C6A64F]" />
                          {new Date(ev.startUtc).toLocaleString()}
                        </div>
                      )}
                      {ev.venueName && <div>Venue: {ev.venueName}</div>}
                      <div className="flex items-center gap-1.5">
                        <Globe className="h-3.5 w-3.5 text-[#C6A64F]" />
                        Locales: {ev.enabledLocales.join(', ').toUpperCase()}
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 border-t border-[var(--sv-border-subtle)] pt-4">
                    <div className="mb-3 flex items-center justify-between text-[11px] text-[var(--sv-ink-muted)]">
                      <span>RSVPs: {ev.counts.registrations}</span>
                      <span>Visits: {ev.totalVisits}</span>
                      <span>Checked In: {ev.totalCheckIns}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenEvent(ev.id)}
                        className="flex-1 rounded-md bg-[#C6A64F] px-3 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68] cursor-pointer"
                      >
                        Open Event Studio
                      </button>
                      {onOpenGuestIntelligence && (
                        <button
                          type="button"
                          onClick={() => onOpenGuestIntelligence(ev.id)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#7251B5]/50 bg-[#7251B5]/15 px-3 py-2 text-xs font-semibold text-[#E7CA85] hover:bg-[#7251B5]/25 cursor-pointer"
                          title="Open STARVNT Guest Intelligence 2.0"
                        >
                          <Users className="h-3.5 w-3.5 text-[#B99CF0]" />
                          <span>Guest Intel</span>
                        </button>
                      )}
                      {ev.status === 'PUBLISHED' && (
                        <a
                          href={`/e/${ev.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-[var(--sv-border-subtle)] p-2 text-[var(--sv-ink-muted)] hover:border-[#C6A64F] hover:text-[var(--sv-ink)]"
                          title="Open live website"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteEvent(ev.id, ev.titleEn)}
                        className="rounded-md border border-white/10 p-2 text-[var(--sv-ink-muted)] hover:border-red-500/50 hover:text-red-400 cursor-pointer"
                        title="Delete event"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4-Mode Create Event Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="sv-card-gold max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-center justify-between border-b border-[var(--sv-border-subtle)] pb-4">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.18em] text-[#C6A64F] uppercase">
                  New Multilingual Event
                </div>
                <h2 className="font-editorial text-2xl font-semibold text-[var(--sv-ink)]">
                  Choose How to Start (English Source)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded p-1.5 text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Mode Tabs */}
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { id: 'guided', label: 'Guided Form', icon: Plus },
                { id: 'aura-chat', label: 'Aura+ English', icon: Wand2 },
                { id: 'voice', label: 'Voice-to-Event', icon: Mic },
                { id: 'scanner', label: 'Scan Card', icon: FileImage },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setCreateMode(m.id as CreateMode);
                    setError(null);
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition ${
                    createMode === m.id
                      ? 'border-[#C6A64F] bg-[#C6A64F]/15 text-[#C6A64F]'
                      : 'border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]'
                  }`}
                >
                  <m.icon className="h-3.5 w-3.5" /> {m.label}
                </button>
              ))}
            </div>

            {error && (
              <div className="mt-4 rounded-md border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </div>
            )}

            {/* Mode 1: Guided Category Builder */}
            {createMode === 'guided' && (
              <form onSubmit={handleGuidedCreate} className="mt-5 space-y-4">
                <div>
                  <label className="sv-label">1. Event Category Family</label>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(['PERSONAL', 'CORPORATE', 'ENTERTAINMENT', 'CUSTOM'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => {
                          setCatGroup(g);
                          const first = meta?.categories.find((c) => c.group === g);
                          if (first) setSelectedCategoryKey(first.key);
                        }}
                        className={`rounded border px-2.5 py-2 text-[11px] font-semibold uppercase ${
                          catGroup === g
                            ? 'border-[#C6A64F] bg-[#C6A64F]/15 text-[#C6A64F]'
                            : 'border-[var(--sv-border-subtle)] text-[var(--sv-ink-muted)]'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="sv-label">2. Specific Event Type</label>
                  <select
                    className="sv-input"
                    value={selectedCategoryKey}
                    onChange={(e) => setSelectedCategoryKey(e.target.value)}
                  >
                    {(meta?.categories || [])
                      .filter((c) => c.group === catGroup)
                      .map((c) => (
                        <option key={c.key} value={c.key}>
                          {c.label} — {c.rsvpMode.replace('_', ' ')}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="sv-label">3. Event Title (English Source)</label>
                  <input
                    className="sv-input"
                    placeholder="Enter your real event title"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Date &amp; Time (Optional now)</label>
                    <input
                      type="datetime-local"
                      className="sv-input"
                      value={newStartLocal}
                      onChange={(e) => setNewStartLocal(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Venue Name (Optional now)</label>
                    <input
                      className="sv-input"
                      placeholder="Venue or Online"
                      value={newVenue}
                      onChange={(e) => setNewVenue(e.target.value)}
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  className="w-full rounded-md bg-[#C6A64F] py-2.5 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68] disabled:opacity-50"
                >
                  {creating ? 'Creating Workspace...' : 'Create Event & Open Studio'}
                </button>
              </form>
            )}

            {/* Mode 2 & 3: Aura+ Conversational & Voice-to-Event */}
            {(createMode === 'aura-chat' || createMode === 'voice') && (
              <div className="mt-5 space-y-4">
                <p className="text-xs text-[var(--sv-ink-muted)]">
                  Describe your real event naturally in English (type, date, venue, hosts, schedule). Aura+ AI extracts ONLY facts you state and lists missing details cleanly.
                </p>

                {createMode === 'voice' && (
                  <div className="flex items-center justify-between rounded-md border border-[var(--sv-border)] bg-[var(--sv-cosmic)]/40 p-3">
                    <div className="text-xs text-[var(--sv-ink)]">
                      {voiceSupported
                        ? listening
                          ? 'Listening via microphone... speak your event details in English.'
                          : 'Click Start Microphone to dictate your event details.'
                        : 'Your browser does not support Web Speech API; type your notes below.'}
                    </div>
                    {voiceSupported && (
                      <button
                        type="button"
                        onClick={toggleVoiceDictation}
                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                          listening ? 'bg-red-500 text-white' : 'bg-[#C6A64F] text-[#0A0A0F]'
                        }`}
                      >
                        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                        {listening ? 'Stop Mic' : 'Start Mic'}
                      </button>
                    )}
                  </div>
                )}

                <textarea
                  rows={4}
                  className="sv-input"
                  placeholder="Describe your actual event here in English..."
                  value={auraPrompt}
                  onChange={(e) => setAuraPrompt(e.target.value)}
                />

                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => void handleAuraExtract()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#C6A64F] py-2.5 text-xs font-semibold text-[#0A0A0F] disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {extracting ? 'Aura+ AI is structuring your event...' : 'Extract Structured Event with Aura+ AI'}
                </button>
              </div>
            )}

            {/* Mode 4: Invitation / Poster Vision Scanner */}
            {createMode === 'scanner' && (
              <div className="mt-5 space-y-4">
                <p className="text-xs text-[var(--sv-ink-muted)]">
                  Upload a real printed invitation card, corporate brochure, or concert poster (JPG/PNG/WebP). Aura+ Vision extracts readable facts into English fields and highlights anything uncertain for your verification.
                </p>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[var(--sv-border)] p-8 text-center hover:border-[#C6A64F]">
                  <FileImage className="h-8 w-8 text-[#C6A64F]" />
                  <span className="mt-2 text-xs font-semibold text-[var(--sv-ink)]">
                    {extracting ? 'Scanning invitation with Aura+ Vision...' : 'Click to choose an invitation image'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={extracting}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleScanDocument(f);
                    }}
                  />
                </label>
              </div>
            )}

            {/* Extracted Fact Verification Preview */}
            {extracted && (
              <div className="mt-5 rounded-lg border border-[var(--sv-border)] bg-[var(--sv-bg)] p-4">
                <div className="text-[11px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                  Extracted Facts — Verify Before Creating
                </div>
                <div className="mt-3 grid gap-2 text-xs text-[var(--sv-ink)] sm:grid-cols-2">
                  <div>
                    <span className="text-[var(--sv-ink-muted)]">Category:</span> {extracted.categoryKey}
                  </div>
                  <div>
                    <span className="text-[var(--sv-ink-muted)]">Title:</span> {extracted.titleEn || '(Not specified)'}
                  </div>
                  <div>
                    <span className="text-[var(--sv-ink-muted)]">Date:</span> {extracted.startIso || '(Not specified)'}
                  </div>
                  <div>
                    <span className="text-[var(--sv-ink-muted)]">Venue:</span> {extracted.venueName || '(Not specified)'}
                  </div>
                </div>
                {extracted.missingRequiredFields.length > 0 && (
                  <div className="mt-3 rounded bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                    Missing details you can fill inside Studio: {extracted.missingRequiredFields.join(', ')}
                  </div>
                )}
                {extracted.uncertainFields && extracted.uncertainFields.length > 0 && (
                  <div className="mt-2 rounded bg-amber-500/10 p-2.5 text-[11px] text-amber-300">
                    Uncertain scan fields to double-check: {extracted.uncertainFields.join(', ')}
                  </div>
                )}
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateFromExtracted()}
                  className="mt-4 w-full rounded-md bg-emerald-500 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-emerald-400"
                >
                  {creating ? 'Creating Draft...' : 'Confirm & Open in Event Studio'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
