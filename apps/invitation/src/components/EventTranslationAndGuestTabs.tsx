import { useState } from 'react';
import {
  BookMarked,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  Plus,
  QrCode,
  RefreshCw,
  Sparkles,
  Ticket,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  apiRequest,
  downloadAuthenticatedCsv,
  type EventDetailPayload,
  type EventVerseMeta,
} from '../lib/api';

interface SubTabsProps {
  activeTab: 'languages' | 'guests' | 'plan';
  data: EventDetailPayload;
  meta: EventVerseMeta;
  token: string | null;
  onReload: () => Promise<void>;
  onNotice: (msg: string, isError?: boolean) => void;
  onPreviewLocaleChange: (locale: string) => void;
}

export function EventTranslationAndGuestTabs({
  activeTab,
  data,
  meta,
  token,
  onReload,
  onNotice,
  onPreviewLocaleChange,
}: SubTabsProps) {
  const { event, category, metrics } = data;

  // --- Translation Studio State ---
  const [selectedLocale, setSelectedLocale] = useState<string>(
    event.enabledLocales.find((l) => l !== 'en') || 'bn'
  );
  const [translationMode, setTranslationMode] = useState<'ACCURATE' | 'NATIVE' | 'CREATIVE' | 'BILINGUAL'>('NATIVE');
  const [tone, setTone] = useState(event.preferredTone || 'Royal');
  const [translating, setTranslating] = useState(false);
  const [editDrafts, setEditDrafts] = useState<Record<string, string>>({});
  const [manualFieldKey, setManualFieldKey] = useState('title');
  const [manualText, setManualText] = useState('');
  const [glossarySource, setGlossarySource] = useState('');
  const [glossaryTarget, setGlossaryTarget] = useState('');

  // --- GuestVerse, Tickets & Check-In State ---
  const [guestForm, setGuestForm] = useState({
    fullName: '',
    guestGroup: 'FAMILY',
    preferredLocale: event.defaultLocale || 'en',
    maxPartySize: 2,
    seatingLabel: '',
    hotelInfo: '',
    travelInfo: '',
  });
  const [ticketForm, setTicketForm] = useState({ name: '', priceMajor: 0, capacity: 100, description: '' });
  const [checkInInput, setCheckInInput] = useState('');
  const [checkInResult, setCheckInResult] = useState<{ ok: boolean; message: string } | null>(null);

  // --- Plan & Budget State ---
  const [taskTitle, setTaskTitle] = useState('');
  const [taskAssignee, setTaskAssignee] = useState('');
  const [budgetForm, setBudgetForm] = useState({
    category: '',
    vendorName: '',
    estimatedMajor: 0,
    actualMajor: 0,
    paidMajor: 0,
  });

  // ============================================================================
  // TAB 1: LANGUAGES & AURA+ SIDE-BY-SIDE TRANSLATION REVIEW STUDIO
  // ============================================================================
  if (activeTab === 'languages') {
    const localeRows = event.translations.filter((t) => t.locale === selectedLocale);
    const localeGlossary = event.glossaries.filter((g) => g.locale === selectedLocale);
    const locDef = meta.locales.find((l) => l.code === selectedLocale);

    async function handleRunAuraTranslate(forceFieldKey?: string) {
      setTranslating(true);
      const res = await apiRequest<{ translatedCount: number; skippedManualCount: number }>('/api/v1/ai/translate', {
        method: 'POST',
        token,
        body: {
          eventId: event.id,
          targetLocale: selectedLocale,
          translationMode,
          tone,
          ...(forceFieldKey ? { forceFieldKey } : {}),
        },
      });
      setTranslating(false);
      if (!res.ok) {
        onNotice(res.error?.message || 'Aura+ translation failed.', true);
        return;
      }
      onNotice(
        `Translated ${res.data?.translatedCount || 0} field(s) into ${locDef?.nameEn || selectedLocale}${
          res.data?.skippedManualCount ? ` (${res.data.skippedManualCount} manual edit(s) preserved)` : ''
        }. Review and approve below.`
      );
      onPreviewLocaleChange(selectedLocale);
      await onReload();
    }

    async function handleSaveInlineTranslation(rowId: string, text: string) {
      const res = await apiRequest(`/api/v1/events/${event.id}/translations/${rowId}`, {
        method: 'PATCH',
        token,
        body: { approvedText: text },
      });
      if (!res.ok) return onNotice(res.error?.message || 'Save failed.', true);
      onNotice('Translation saved and approved.');
      await onReload();
    }

    async function handleApproveAll() {
      const res = await apiRequest<{ approvedCount: number }>(`/api/v1/events/${event.id}/translations/approve`, {
        method: 'POST',
        token,
        body: { locale: selectedLocale },
      });
      if (!res.ok) return onNotice(res.error?.message || 'Approval failed.', true);
      onNotice(`Approved ${res.data?.approvedCount || 0} translation(s) for ${locDef?.nameEn || selectedLocale}.`);
      await onReload();
    }

    async function handleManualAuthor(e: React.FormEvent) {
      e.preventDefault();
      if (!manualText.trim()) return;
      const res = await apiRequest(`/api/v1/events/${event.id}/translations/manual`, {
        method: 'POST',
        token,
        body: {
          locale: selectedLocale,
          fieldKey: manualFieldKey,
          sourceText: manualFieldKey === 'title' ? event.titleEn : event.descriptionEn,
          approvedText: manualText.trim(),
        },
      });
      if (!res.ok) return onNotice(res.error?.message || 'Could not save manual translation.', true);
      setManualText('');
      onNotice('Manual translation saved & locked against automatic overwrite.');
      await onReload();
    }

    async function handleAddGlossary(e: React.FormEvent) {
      e.preventDefault();
      if (!glossarySource.trim() || !glossaryTarget.trim()) return;
      const res = await apiRequest(`/api/v1/events/${event.id}/glossary`, {
        method: 'POST',
        token,
        body: {
          locale: selectedLocale,
          sourceTerm: glossarySource.trim(),
          approvedSpelling: glossaryTarget.trim(),
        },
      });
      if (!res.ok) return onNotice(res.error?.message || 'Glossary save failed.', true);
      setGlossarySource('');
      setGlossaryTarget('');
      onNotice('Proper-name spelling locked in glossary.');
      await onReload();
    }

    return (
      <div className="space-y-6">
        {/* Language & Mode Bar */}
        <div className="sv-card-gold p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                Aura+ Language Intelligence · 28 Indian &amp; International Languages
              </div>
              <h3 className="font-editorial text-xl font-semibold text-[var(--sv-ink)]">
                One English Input → Any Target Language
              </h3>
            </div>
            <span className="rounded bg-white/5 px-2.5 py-1 text-[11px] text-[var(--sv-ink-muted)]">
              Enabled: {event.enabledLocales.join(', ').toUpperCase()}
            </span>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <div>
              <label className="sv-label">Target Language</label>
              <select
                className="sv-input"
                value={selectedLocale}
                onChange={(e) => {
                  setSelectedLocale(e.target.value);
                  onPreviewLocaleChange(e.target.value);
                }}
              >
                {meta.locales
                  .filter((l) => l.code !== 'en')
                  .map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nameEn} — {l.nativeName} ({l.region}{l.dir === 'rtl' ? ', RTL' : ''})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="sv-label">Translation Mode</label>
              <select
                className="sv-input"
                value={translationMode}
                onChange={(e) => setTranslationMode(e.target.value as typeof translationMode)}
              >
                {meta.translationModes.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sv-label">Writing Tone</label>
              <select className="sv-input" value={tone} onChange={(e) => setTone(e.target.value)}>
                {meta.writingTones.map((wt) => (
                  <option key={wt} value={wt}>
                    {wt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={translating}
              onClick={() => void handleRunAuraTranslate()}
              className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {translating ? 'Translating with Aura+ AI...' : `Translate to ${locDef?.nameEn || selectedLocale}`}
            </button>
            {localeRows.length > 0 && (
              <button
                type="button"
                onClick={() => void handleApproveAll()}
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs font-semibold text-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Approve All ({localeRows.length})
              </button>
            )}
          </div>
        </div>

        {/* Proper-Name Glossary Locking */}
        <div className="sv-card p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <BookMarked className="h-4 w-4 text-[#C6A64F]" /> Proper-Name Glossary Lock ({locDef?.nameEn})
          </div>
          <p className="mt-1 text-xs text-[var(--sv-ink-muted)]">
            Lock exact approved spellings for people, venues, or brands so Aura+ AI always uses your exact transliteration.
          </p>
          <form onSubmit={handleAddGlossary} className="mt-3 grid gap-2 sm:grid-cols-3">
            <input
              className="sv-input"
              placeholder="English term (e.g. venue or name)"
              value={glossarySource}
              onChange={(e) => setGlossarySource(e.target.value)}
            />
            <input
              className="sv-input"
              dir={locDef?.dir || 'ltr'}
              placeholder={`Approved ${locDef?.nameEn || ''} spelling`}
              value={glossaryTarget}
              onChange={(e) => setGlossaryTarget(e.target.value)}
            />
            <button
              type="submit"
              className="rounded-md border border-[var(--sv-border)] px-3 py-2 text-xs font-semibold text-[var(--sv-ink)] hover:border-[#C6A64F]"
            >
              Lock Spelling
            </button>
          </form>
          {localeGlossary.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {localeGlossary.map((g) => (
                <div
                  key={g.id}
                  className="inline-flex items-center gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-2.5 py-1 text-xs"
                >
                  <span className="text-[var(--sv-ink-muted)]">{g.sourceTerm}</span>
                  <span>→</span>
                  <span className="font-semibold text-[var(--sv-ink)]">{g.approvedSpelling}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/v1/events/${event.id}/glossary/${g.id}`, { method: 'DELETE', token });
                      await onReload();
                    }}
                    className="text-red-400 hover:text-red-300"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Side-by-Side Translation Review Table */}
        <div className="sv-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h4 className="text-sm font-semibold text-[var(--sv-ink)]">
              Side-by-Side Review: English Source ↔ {locDef?.nameEn} ({locDef?.nativeName})
            </h4>
            <span className="text-[11px] text-[var(--sv-ink-muted)]">
              Source Rev v{event.sourceRevision}
            </span>
          </div>

          {localeRows.length === 0 ? (
            <div className="rounded border border-dashed border-[var(--sv-border-subtle)] p-6 text-center text-xs text-[var(--sv-ink-muted)]">
              No translations generated for {locDef?.nameEn} yet. Click "Translate to {locDef?.nameEn}" above or enter a manual translation below.
            </div>
          ) : (
            <div className="space-y-3">
              {localeRows.map((row) => {
                const draftVal =
                  editDrafts[row.id] !== undefined ? editDrafts[row.id] : row.approvedText || row.generatedText;
                return (
                  <div key={row.id} className="rounded-lg border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#C6A64F]">{row.fieldKey}</span>
                      <div className="flex items-center gap-2">
                        {row.isManualEdit && (
                          <span className="rounded bg-indigo-500/20 px-2 py-0.5 text-[10px] text-indigo-300">
                            MANUAL LOCK
                          </span>
                        )}
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            row.status === 'APPROVED'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : row.status === 'OUTDATED'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-white/10 text-[var(--sv-ink-muted)]'
                          }`}
                        >
                          {row.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRunAuraTranslate(row.fieldKey)}
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--sv-ink-muted)] hover:text-[#C6A64F]"
                          title="Regenerate only this field"
                        >
                          <RefreshCw className="h-3 w-3" /> Regen
                        </button>
                      </div>
                    </div>

                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <div className="mb-1 text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">
                          English Source
                        </div>
                        <div className="rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-surface)] p-2.5 text-xs text-[var(--sv-ink-muted)]">
                          {row.sourceText}
                        </div>
                      </div>
                      <div>
                        <div className="mb-1 text-[10px] tracking-wider text-[var(--sv-ink-muted)] uppercase">
                          {locDef?.nameEn} ({locDef?.nativeName})
                        </div>
                        <textarea
                          rows={2}
                          dir={locDef?.dir || 'ltr'}
                          className="sv-input text-xs"
                          value={draftVal}
                          onChange={(e) => setEditDrafts((p) => ({ ...p, [row.id]: e.target.value }))}
                        />
                        <div className="mt-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void handleSaveInlineTranslation(row.id, draftVal)}
                            className="inline-flex items-center gap-1 rounded bg-emerald-500/20 px-3 py-1 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/30"
                          >
                            <Check className="h-3 w-3" /> Save &amp; Approve
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Direct Manual Translation Fallback / Override */}
          <form onSubmit={handleManualAuthor} className="mt-5 border-t border-[var(--sv-border-subtle)] pt-4">
            <div className="text-xs font-semibold text-[var(--sv-ink)]">Add / Override a Translation Manually</div>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              <select
                className="sv-input"
                value={manualFieldKey}
                onChange={(e) => setManualFieldKey(e.target.value)}
              >
                <option value="title">title</option>
                <option value="subtitle">subtitle</option>
                <option value="welcomeMessage">welcomeMessage</option>
                <option value="description">description</option>
                <option value="hostName">hostName</option>
                <option value="thankYouMessage">thankYouMessage</option>
              </select>
              <input
                className="sv-input sm:col-span-2"
                dir={locDef?.dir || 'ltr'}
                placeholder={`Enter manual ${locDef?.nameEn || ''} text`}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
              />
              <button
                type="submit"
                className="rounded-md border border-[var(--sv-border)] px-3 py-2 text-xs font-semibold text-[var(--sv-ink)] hover:border-[#C6A64F]"
              >
                Save Manual
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // ============================================================================
  // TAB 2: GUESTVERSE, TICKETING, LIVE QR CHECK-IN DESK & MODERATION
  // ============================================================================
  if (activeTab === 'guests') {
    async function handleAddGuest(e: React.FormEvent) {
      e.preventDefault();
      if (!guestForm.fullName.trim()) return;
      const res = await apiRequest<{ inviteUrl: string }>(`/api/v1/events/${event.id}/guests`, {
        method: 'POST',
        token,
        body: guestForm,
      });
      if (!res.ok) return onNotice(res.error?.message || 'Could not create guest invite.', true);
      setGuestForm({ ...guestForm, fullName: '', seatingLabel: '', hotelInfo: '', travelInfo: '' });
      onNotice('Personalized GuestVerse link generated.');
      await onReload();
    }

    async function handleAddTicket(e: React.FormEvent) {
      e.preventDefault();
      if (!ticketForm.name.trim()) return;
      const res = await apiRequest<{ paymentNote?: string | null }>(`/api/v1/events/${event.id}/tickets`, {
        method: 'POST',
        token,
        body: {
          name: ticketForm.name.trim(),
          description: ticketForm.description.trim(),
          priceMinorUnits: Math.round(Number(ticketForm.priceMajor || 0) * 100),
          capacity: Number(ticketForm.capacity || 100),
        },
      });
      if (!res.ok) return onNotice(res.error?.message || 'Could not create ticket tier.', true);
      setTicketForm({ name: '', priceMajor: 0, capacity: 100, description: '' });
      onNotice(res.data?.paymentNote || 'Ticket tier added.');
      await onReload();
    }

    async function handleCheckIn(e: React.FormEvent) {
      e.preventDefault();
      if (!checkInInput.trim()) return;
      const res = await apiRequest<{ guestName: string; attendeeCount: number }>(`/api/v1/events/${event.id}/check-in`, {
        method: 'POST',
        token,
        body: { checkInToken: checkInInput.trim() },
      });
      if (res.ok && res.data) {
        setCheckInResult({
          ok: true,
          message: `Checked in ${res.data.guestName} (Party of ${res.data.attendeeCount}).`,
        });
        setCheckInInput('');
        await onReload();
      } else {
        setCheckInResult({
          ok: false,
          message: res.error?.message || 'Check-in failed.',
        });
      }
    }

    return (
      <div className="space-y-6">
        {/* Live QR / Pass Code Staff Check-In Desk */}
        <div className="sv-card-gold p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
              <QrCode className="h-4 w-4 text-[#C6A64F]" /> Live Venue Check-In Desk (Atomic Duplicate Protection)
            </div>
            <span className="font-mono-tabular text-xs text-emerald-400">
              {metrics.checkedInCount} / {metrics.totalRegistrations} Checked In
            </span>
          </div>
          <form onSubmit={handleCheckIn} className="mt-3 flex gap-2">
            <input
              className="sv-input"
              placeholder="Scan or paste guest Pass Code (e.g. STV-...)"
              value={checkInInput}
              onChange={(e) => setCheckInInput(e.target.value)}
            />
            <button
              type="submit"
              className="shrink-0 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
            >
              Verify &amp; Check In
            </button>
          </form>
          {checkInResult && (
            <div
              className={`mt-3 rounded px-3 py-2 text-xs font-semibold ${
                checkInResult.ok ? 'bg-emerald-500/15 text-emerald-300' : 'bg-red-500/15 text-red-300'
              }`}
            >
              {checkInResult.message}
            </div>
          )}
        </div>

        {/* Personalized GuestVerse Opaque Invites */}
        <div className="sv-card p-5">
          <h4 className="text-sm font-semibold text-[var(--sv-ink)]">
            GuestVerse Personalized Invites (Opaque Token Links)
          </h4>
          <p className="mt-1 text-xs text-[var(--sv-ink-muted)]">
            Create VIP, Family, Speaker, or Delegate passes with personalized seating, hotel, travel notes, and preferred language.
          </p>
          <form onSubmit={handleAddGuest} className="mt-3 grid gap-2.5 sm:grid-cols-3">
            <input
              className="sv-input"
              placeholder="Guest full name"
              value={guestForm.fullName}
              onChange={(e) => setGuestForm({ ...guestForm, fullName: e.target.value })}
              required
            />
            <select
              className="sv-input"
              value={guestForm.guestGroup}
              onChange={(e) => setGuestForm({ ...guestForm, guestGroup: e.target.value })}
            >
              {['FAMILY', 'FRIENDS', 'VIP', 'DELEGATE', 'SPEAKER', 'SPONSOR', 'MEDIA', 'STAFF', 'GENERAL'].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <select
              className="sv-input"
              value={guestForm.preferredLocale}
              onChange={(e) => setGuestForm({ ...guestForm, preferredLocale: e.target.value })}
            >
              {meta.locales.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nameEn} ({l.nativeName})
                </option>
              ))}
            </select>
            <input
              className="sv-input"
              placeholder="Seating / Table (optional)"
              value={guestForm.seatingLabel}
              onChange={(e) => setGuestForm({ ...guestForm, seatingLabel: e.target.value })}
            />
            <input
              className="sv-input"
              placeholder="Hotel / Stay note (optional)"
              value={guestForm.hotelInfo}
              onChange={(e) => setGuestForm({ ...guestForm, hotelInfo: e.target.value })}
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C6A64F] px-3 py-2 text-xs font-semibold text-[#0A0A0F]"
            >
              <Plus className="h-3.5 w-3.5" /> Generate Personal Link
            </button>
          </form>

          {event.guests.length > 0 && (
            <div className="mt-4 space-y-2">
              {event.guests.map((g) => {
                const personalUrl = `${window.location.origin}/e/${event.slug}?invite=${g.inviteToken}`;
                return (
                  <div
                    key={g.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--sv-ink)]">{g.fullName}</span>{' '}
                      <span className="text-[10px] text-[#C6A64F]">[{g.guestGroup} · {g.preferredLocale.toUpperCase()}]</span>
                      {g.seatingLabel && <span className="ml-2 text-[var(--sv-ink-muted)]">Seat: {g.seatingLabel}</span>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(personalUrl);
                          onNotice(`Copied personalized invite link for ${g.fullName}.`);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[var(--sv-border)] px-2.5 py-1 text-[11px] text-[var(--sv-ink)]"
                      >
                        <Copy className="h-3 w-3" /> Copy Link
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/guests/${g.id}`, { method: 'DELETE', token });
                          await onReload();
                        }}
                        className="text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Ticketing Manager (for eligible categories or when enabled) */}
        {(category.ticketingEligible || event.ticketingEnabled) && (
          <div className="sv-card p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
              <Ticket className="h-4 w-4 text-[#C6A64F]" /> Ticket Tiers &amp; Atomic Inventory
            </div>
            <form onSubmit={handleAddTicket} className="mt-3 grid gap-2 sm:grid-cols-4">
              <input
                className="sv-input"
                placeholder="Tier name (VIP, General)"
                value={ticketForm.name}
                onChange={(e) => setTicketForm({ ...ticketForm, name: e.target.value })}
                required
              />
              <input
                type="number"
                min={0}
                className="sv-input"
                placeholder={`Price (${event.currency})`}
                value={ticketForm.priceMajor}
                onChange={(e) => setTicketForm({ ...ticketForm, priceMajor: Number(e.target.value) })}
              />
              <input
                type="number"
                min={1}
                className="sv-input"
                placeholder="Capacity"
                value={ticketForm.capacity}
                onChange={(e) => setTicketForm({ ...ticketForm, capacity: Number(e.target.value) })}
              />
              <button
                type="submit"
                className="rounded-md bg-[#C6A64F] px-3 py-2 text-xs font-semibold text-[#0A0A0F]"
              >
                Add Tier
              </button>
            </form>
            {event.ticketTypes.length > 0 && (
              <div className="mt-3 space-y-2">
                {event.ticketTypes.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-[var(--sv-ink)]">{t.name}</span> —{' '}
                      {t.priceMinorUnits === 0 ? 'Free' : `${t.currency} ${(t.priceMinorUnits / 100).toFixed(2)}`} ·{' '}
                      <span className="text-[#C6A64F]">
                        {t.soldCount}/{t.capacity} claimed
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/v1/events/${event.id}/tickets/${t.id}`, { method: 'DELETE', token });
                        await onReload();
                      }}
                      className="text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Live Synchronized Multi-Locale RSVPs / Registrations */}
        <div className="sv-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-[var(--sv-ink)]">
                Live RSVPs &amp; Registrations ({metrics.confirmedHeadcount} Confirmed Headcount)
              </h4>
              {metrics.remainingCapacity != null && (
                <div className="text-xs text-[#C6A64F]">{metrics.remainingCapacity} shared seats remaining</div>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                void downloadAuthenticatedCsv(
                  `/api/v1/events/${event.id}/registrations/export.csv`,
                  `${event.slug}-registrations.csv`,
                  token
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--sv-border)] px-3 py-1.5 text-xs font-semibold text-[var(--sv-ink)]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>

          {event.registrations.length === 0 ? (
            <div className="mt-4 text-xs text-[var(--sv-ink-muted)]">No real guest responses recorded yet.</div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--sv-border-subtle)] text-[10px] text-[var(--sv-ink-muted)] uppercase">
                  <tr>
                    <th className="py-2 pr-3">Guest</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Party</th>
                    <th className="py-2 pr-3">Locale</th>
                    <th className="py-2 pr-3">Pass Code</th>
                    <th className="py-2">Check-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sv-border-subtle)]">
                  {event.registrations.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2 pr-3 font-medium text-[var(--sv-ink)]">
                        {r.guestName}
                        {r.company ? <div className="text-[10px] text-[var(--sv-ink-muted)]">{r.company}</div> : null}
                      </td>
                      <td className="py-2 pr-3">{r.attendanceStatus}</td>
                      <td className="font-mono-tabular py-2 pr-3">{r.attendeeCount}</td>
                      <td className="py-2 pr-3 uppercase">{r.submittedLocale}</td>
                      <td className="font-mono-tabular py-2 pr-3 text-[11px] text-[#C6A64F]">{r.checkInToken}</td>
                      <td className="py-2">
                        {r.checkedInAt ? (
                          <span className="text-emerald-400">Checked In</span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiRequest(`/api/v1/events/${event.id}/check-in`, {
                                method: 'POST',
                                token,
                                body: { registrationId: r.id },
                              });
                              if (res.ok) {
                                onNotice(`Checked in ${r.guestName}.`);
                                await onReload();
                              }
                            }}
                            className="rounded border border-[var(--sv-border)] px-2 py-0.5 text-[10px] hover:border-[#C6A64F]"
                          >
                            Check In
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Guestbook Moderation */}
        <div className="sv-card p-5">
          <h4 className="text-sm font-semibold text-[var(--sv-ink)]">
            Guestbook Moderation ({event.guestMessages.length})
          </h4>
          {event.guestMessages.length === 0 ? (
            <div className="mt-2 text-xs text-[var(--sv-ink-muted)]">No guest messages received yet.</div>
          ) : (
            <div className="mt-3 space-y-2">
              {event.guestMessages.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[var(--sv-ink)]">{m.authorName}</span>{' '}
                    <span className="text-[10px] text-[#C6A64F]">[{m.status}]</span>
                    <p className="mt-1 text-[var(--sv-ink-muted)]">{m.message}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {m.status !== 'APPROVED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/messages/${m.id}`, {
                            method: 'PATCH',
                            token,
                            body: { status: 'APPROVED' },
                          });
                          await onReload();
                        }}
                        className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300"
                      >
                        Approve
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await apiRequest(`/api/v1/events/${event.id}/messages/${m.id}`, {
                          method: 'DELETE',
                          token,
                        });
                        await onReload();
                      }}
                      className="rounded bg-red-500/15 px-2.5 py-1 text-[11px] text-red-300"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // TAB 3: EVENT PLANNING CHECKLIST & BUDGET TRACKER
  // ============================================================================
  const estTotal = metrics.totalBudgetEstimatedMinor / 100;
  const actTotal = metrics.totalBudgetActualMinor / 100;
  const paidTotal = metrics.totalBudgetPaidMinor / 100;

  return (
    <div className="space-y-6">
      <div className="sv-card p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
          <ClipboardCheck className="h-4 w-4 text-[#C6A64F]" /> Event Execution Checklist
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!taskTitle.trim()) return;
            await apiRequest(`/api/v1/events/${event.id}/tasks`, {
              method: 'POST',
              token,
              body: { title: taskTitle.trim(), assignee: taskAssignee.trim() },
            });
            setTaskTitle('');
            setTaskAssignee('');
            await onReload();
          }}
          className="mt-3 grid gap-2 sm:grid-cols-3"
        >
          <input
            className="sv-input"
            placeholder="Task (e.g. Confirm catering menu)"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            required
          />
          <input
            className="sv-input"
            placeholder="Assignee (optional)"
            value={taskAssignee}
            onChange={(e) => setTaskAssignee(e.target.value)}
          />
          <button type="submit" className="rounded-md bg-[#C6A64F] px-3 py-2 text-xs font-semibold text-[#0A0A0F]">
            Add Task
          </button>
        </form>

        <div className="mt-4 space-y-2">
          {event.tasks.length === 0 ? (
            <div className="text-xs text-[var(--sv-ink-muted)]">No tasks added yet.</div>
          ) : (
            event.tasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
              >
                <div>
                  <span className={t.status === 'DONE' ? 'line-through opacity-60' : 'font-medium text-[var(--sv-ink)]'}>
                    {t.title}
                  </span>
                  {t.assignee && <span className="ml-2 text-[var(--sv-ink-muted)]">· {t.assignee}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-surface)] px-2 py-1 text-[11px]"
                    value={t.status}
                    onChange={async (e) => {
                      await apiRequest(`/api/v1/events/${event.id}/tasks/${t.id}`, {
                        method: 'PATCH',
                        token,
                        body: { status: e.target.value },
                      });
                      await onReload();
                    }}
                  >
                    <option value="TODO">TODO</option>
                    <option value="IN_PROGRESS">IN PROGRESS</option>
                    <option value="DONE">DONE</option>
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/v1/events/${event.id}/tasks/${t.id}`, { method: 'DELETE', token });
                      await onReload();
                    }}
                    className="text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Budget Planner */}
      <div className="sv-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
            <Wallet className="h-4 w-4 text-[#C6A64F]" /> Budget &amp; Vendor Tracker ({event.currency})
          </div>
          <div className="font-mono-tabular flex gap-4 text-xs">
            <span>Est: {estTotal.toFixed(0)}</span>
            <span>Actual: {actTotal.toFixed(0)}</span>
            <span className="text-emerald-400">Paid: {paidTotal.toFixed(0)}</span>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!budgetForm.category.trim()) return;
            await apiRequest(`/api/v1/events/${event.id}/budget`, {
              method: 'POST',
              token,
              body: {
                category: budgetForm.category.trim(),
                vendorName: budgetForm.vendorName.trim(),
                estimatedMinor: Math.round(Number(budgetForm.estimatedMajor || 0) * 100),
                actualMinor: Math.round(Number(budgetForm.actualMajor || 0) * 100),
                paidMinor: Math.round(Number(budgetForm.paidMajor || 0) * 100),
              },
            });
            setBudgetForm({ category: '', vendorName: '', estimatedMajor: 0, actualMajor: 0, paidMajor: 0 });
            await onReload();
          }}
          className="mt-3 grid gap-2 sm:grid-cols-6"
        >
          <input
            className="sv-input"
            placeholder="Category (Venue, Decor)"
            value={budgetForm.category}
            onChange={(e) => setBudgetForm({ ...budgetForm, category: e.target.value })}
            required
          />
          <input
            className="sv-input"
            placeholder="Vendor"
            value={budgetForm.vendorName}
            onChange={(e) => setBudgetForm({ ...budgetForm, vendorName: e.target.value })}
          />
          <input
            type="number"
            min={0}
            className="sv-input"
            placeholder="Estimated"
            value={budgetForm.estimatedMajor}
            onChange={(e) => setBudgetForm({ ...budgetForm, estimatedMajor: Number(e.target.value) })}
          />
          <input
            type="number"
            min={0}
            className="sv-input"
            placeholder="Actual"
            value={budgetForm.actualMajor}
            onChange={(e) => setBudgetForm({ ...budgetForm, actualMajor: Number(e.target.value) })}
          />
          <input
            type="number"
            min={0}
            className="sv-input"
            placeholder="Paid"
            value={budgetForm.paidMajor}
            onChange={(e) => setBudgetForm({ ...budgetForm, paidMajor: Number(e.target.value) })}
          />
          <button type="submit" className="rounded-md bg-[#C6A64F] px-3 py-2 text-xs font-semibold text-[#0A0A0F]">
            Add Line
          </button>
        </form>

        {event.budgetItems.length > 0 && (
          <div className="mt-4 space-y-2">
            {event.budgetItems.map((b) => (
              <div
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-[var(--sv-ink)]">{b.category}</span>
                  {b.vendorName && <span className="ml-2 text-[var(--sv-ink-muted)]">({b.vendorName})</span>}
                </div>
                <div className="font-mono-tabular flex items-center gap-3">
                  <span>Est {(b.estimatedMinor / 100).toFixed(0)}</span>
                  <span>Act {(b.actualMinor / 100).toFixed(0)}</span>
                  <span className="text-emerald-400">Paid {(b.paidMinor / 100).toFixed(0)}</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/api/v1/events/${event.id}/budget/${b.id}`, { method: 'DELETE', token });
                      await onReload();
                    }}
                    className="text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
