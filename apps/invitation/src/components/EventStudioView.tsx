import { useEffect, useState } from 'react';
import { trackInvitationPublished } from '../analytics/analytics';
import {
  ArrowLeft,
  Bot,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  ExternalLink,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Monitor,
  Palette,
  Plus,
  QrCode,
  Rocket,
  Save,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  apiFetchHtml,
  apiRequest,
  compressImageFile,
  formatBytes,
  toDatetimeLocalValue,
  uploadFileWithProgress,
  type EventDetailPayload,
  type EventVerseMeta,
} from '../lib/api';
import { EventTranslationAndGuestTabs } from './EventTranslationAndGuestTabs';
import { EventEnterpriseTabs } from './EventEnterpriseTabs';

interface EventStudioViewProps {
  eventId: string;
  token: string | null;
  onBack: () => void;
}

type StudioTab =
  | 'details'
  | 'design'
  | 'schedule'
  | 'media'
  | 'languages'
  | 'guests'
  | 'plan'
  | 'commerce'
  | 'ops'
  | 'aura'
  | 'publish';

export function EventStudioView({ eventId, token, onBack }: EventStudioViewProps) {
  const [meta, setMeta] = useState<EventVerseMeta | null>(null);
  const [data, setData] = useState<EventDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<StudioTab>('details');
  const [notice, setNotice] = useState<{ msg: string; isError?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);

  // Live Preview Controls
  const [previewLocale, setPreviewLocale] = useState('en');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'tablet' | 'desktop'>('mobile');
  const [previewVersion, setPreviewVersion] = useState(1);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  // Canonical English Form Draft
  const [form, setForm] = useState({
    slug: '',
    titleEn: '',
    subtitleEn: '',
    hostNameEn: '',
    welcomeMessageEn: '',
    descriptionEn: '',
    thankYouMessageEn: '',
    startLocal: '',
    endLocal: '',
    displayTimezone: 'Asia/Kolkata',
    venueName: '',
    venueAddress: '',
    venueMapsUrl: '',
    isVirtual: false,
    contactLabel: '',
    contactPhoneE164: '',
    contactPhoneApproved: false,
    contactEmail: '',
    rsvpCapacity: '',
    allowGuestMessages: true,
    allowConcierge: true,
    ticketingEnabled: false,
    currency: 'INR',
    themeKey: 'royal-bengal',
    preferredTone: 'Royal',
    visibility: 'PUBLIC' as 'PUBLIC' | 'UNLISTED' | 'PASSWORD_PROTECTED' | 'PRIVATE',
    accessPassword: '',
    categoryData: {} as Record<string, string>,
    sections: [] as Array<{ key: string; enabled: boolean }>,
    themeOverrides: {} as Record<string, string>,
  });

  // Aura+ Copy Assistant
  const [copyAction, setCopyAction] = useState<'IMPROVE_INVITATION' | 'WHATSAPP_INVITE' | 'EMAIL_INVITE' | 'THANK_YOU' | 'SUMMARIZE_RSVPS'>('WHATSAPP_INVITE');
  const [copyOutput, setCopyOutput] = useState('');
  const [copyLoading, setCopyLoading] = useState(false);

  // Schedule & Participant Forms
  const [schedForm, setSchedForm] = useState({ titleEn: '', descriptionEn: '', startLocal: '', venueName: '', dressCodeEn: '' });
  const [partForm, setPartForm] = useState({ roleType: 'SPEAKER', name: '', designationEn: '', bioEn: '' });

  // Media Upload
  const [uploadCategory, setUploadCategory] = useState('COVER');
  const [uploadCaption, setUploadCaption] = useState('');
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  // QR Code
  const [qrData, setQrData] = useState<{ liveUrl: string; svg: string; pngDataUrl: string } | null>(null);

  function showNotice(msg: string, isError = false) {
    setNotice({ msg, isError });
  }

  async function loadWorkspace() {
    const [mRes, eRes] = await Promise.all([
      meta ? Promise.resolve({ ok: true, data: meta, error: null }) : apiRequest<EventVerseMeta>('/api/v1/meta', { token }),
      apiRequest<EventDetailPayload>(`/api/v1/events/${eventId}`, { token }),
    ]);
    if (mRes.ok && mRes.data) setMeta(mRes.data);
    if (eRes.ok && eRes.data) {
      const ev = eRes.data.event;
      setData(eRes.data);
      setForm({
        slug: ev.slug,
        titleEn: ev.titleEn,
        subtitleEn: ev.subtitleEn,
        hostNameEn: ev.hostNameEn,
        welcomeMessageEn: ev.welcomeMessageEn,
        descriptionEn: ev.descriptionEn,
        thankYouMessageEn: ev.thankYouMessageEn,
        startLocal: toDatetimeLocalValue(ev.startUtc),
        endLocal: toDatetimeLocalValue(ev.endUtc),
        displayTimezone: ev.displayTimezone || 'Asia/Kolkata',
        venueName: ev.venueName,
        venueAddress: ev.venueAddress,
        venueMapsUrl: ev.venueMapsUrl,
        isVirtual: ev.isVirtual,
        contactLabel: ev.contactLabel,
        contactPhoneE164: ev.contactPhoneE164 || '',
        contactPhoneApproved: ev.contactPhoneApproved,
        contactEmail: ev.contactEmail,
        rsvpCapacity: ev.rsvpCapacity != null ? String(ev.rsvpCapacity) : '',
        allowGuestMessages: ev.allowGuestMessages,
        allowConcierge: ev.allowConcierge,
        ticketingEnabled: ev.ticketingEnabled,
        currency: ev.currency || 'INR',
        themeKey: ev.themeKey,
        preferredTone: ev.preferredTone,
        visibility: ev.visibility,
        accessPassword: '',
        categoryData: ev.categoryData || {},
        sections:
          ev.sections.length > 0
            ? ev.sections
            : eRes.data.category.defaultSections.map((k) => ({ key: k, enabled: true })),
        themeOverrides: ev.themeOverrides || {},
      });
      setPreviewVersion((v) => v + 1);
    } else if (eRes.error) {
      showNotice(eRes.error.message, true);
    }
    setLoading(false);
  }

  useEffect(() => {
    void loadWorkspace();
  }, [eventId]);

  useEffect(() => {
    if (!data?.event.id) return;
    let cancelled = false;
    setPreviewLoading(true);
    setPreviewError(null);
    const url = `/api/v1/events/${data.event.id}/preview-html?locale=${encodeURIComponent(previewLocale)}&v=${previewVersion}`;
    void apiFetchHtml(url, token).then((res) => {
      if (cancelled) return;
      if (res.ok && res.html) {
        setPreviewHtml(res.html);
        setPreviewError(null);
      } else {
        setPreviewError(res.error || 'Unable to render preview.');
      }
      setPreviewLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [data?.event.id, previewLocale, previewVersion, token]);

  async function savePatch(extra?: Record<string, unknown>): Promise<boolean> {
    setSaving(true);
    const body: Record<string, unknown> = {
      slug: form.slug.trim(),
      titleEn: form.titleEn,
      subtitleEn: form.subtitleEn,
      hostNameEn: form.hostNameEn,
      welcomeMessageEn: form.welcomeMessageEn,
      descriptionEn: form.descriptionEn,
      thankYouMessageEn: form.thankYouMessageEn,
      startUtc: form.startLocal ? new Date(form.startLocal).toISOString() : null,
      endUtc: form.endLocal ? new Date(form.endLocal).toISOString() : null,
      displayTimezone: form.displayTimezone,
      venueName: form.venueName,
      venueAddress: form.venueAddress,
      venueMapsUrl: form.venueMapsUrl,
      isVirtual: form.isVirtual,
      contactLabel: form.contactLabel,
      contactPhoneE164: form.contactPhoneE164.trim() || null,
      contactPhoneApproved: form.contactPhoneApproved,
      contactEmail: form.contactEmail,
      rsvpCapacity: form.rsvpCapacity.trim() ? Number(form.rsvpCapacity) : null,
      allowGuestMessages: form.allowGuestMessages,
      allowConcierge: form.allowConcierge,
      ticketingEnabled: form.ticketingEnabled,
      currency: form.currency,
      themeKey: form.themeKey,
      preferredTone: form.preferredTone,
      visibility: form.visibility,
      categoryData: form.categoryData,
      sections: form.sections,
      themeOverrides: form.themeOverrides,
      ...(form.accessPassword.trim() ? { accessPassword: form.accessPassword.trim() } : {}),
      ...extra,
    };

    const res = await apiRequest<{ outdatedFieldKeys: string[] }>(`/api/v1/events/${eventId}`, {
      method: 'PATCH',
      token,
      body,
    });
    setSaving(false);
    if (!res.ok) {
      showNotice(res.error?.message || 'Save failed.', true);
      return false;
    }
    const outdated = res.data?.outdatedFieldKeys || [];
    showNotice(
      outdated.length > 0
        ? `Saved English source. ${outdated.length} changed field(s) marked OUTDATED in existing translations.`
        : 'Changes saved.'
    );
    await loadWorkspace();
    return true;
  }

  async function handlePublish() {
    setPublishing(true);
    const saved = await savePatch();
    if (!saved) {
      setPublishing(false);
      return;
    }
    const res = await apiRequest<{ liveUrl: string; publishedRevision: number; warnings: string[] }>(
      `/api/v1/events/${eventId}/publish`,
      { method: 'POST', token, body: {} }
    );
    setPublishing(false);
    if (!res.ok || !res.data) {
      showNotice(res.error?.message || 'Unable to publish yet.', true);
      return;
    }
    trackInvitationPublished({
      invitation_id: eventId,
      event_category: event?.categoryKey,
      theme_key: event?.themeKey,
      locale: event?.defaultLocale || 'en',
      visibility: event?.visibility,
    });
    showNotice(`Published Revision v${res.data.publishedRevision} live at ${res.data.liveUrl}`);
    await loadWorkspace();
    void loadQr();
  }

  async function handleUnpublish() {
    const res = await apiRequest(`/api/v1/events/${eventId}/unpublish`, { method: 'POST', token });
    if (res.ok) {
      showNotice('Event unpublished from public access.');
      await loadWorkspace();
    }
  }

  async function loadQr() {
    const res = await apiRequest<{ liveUrl: string; svg: string; pngDataUrl: string }>(
      `/api/v1/events/${eventId}/qr`,
      { token }
    );
    if (res.ok && res.data) setQrData(res.data);
  }

  async function handleUploadMedia(file: File) {
    setUploadProgress(5);
    const prepared = file.type.startsWith('image/') ? await compressImageFile(file, 1920, 0.85) : file;
    const fd = new FormData();
    fd.append('file', prepared);
    fd.append('category', uploadCategory);
    fd.append('captionEn', uploadCaption);
    const res = await uploadFileWithProgress(`/api/v1/events/${eventId}/media`, fd, token, (p) => setUploadProgress(p));
    setUploadProgress(null);
    if (!res.ok) {
      showNotice(res.error?.message || 'Upload failed.', true);
      return;
    }
    setUploadCaption('');
    showNotice('Media uploaded and stored.');
    await loadWorkspace();
  }

  if (loading || !data || !meta) {
    return <div className="p-12 text-center text-sm text-[var(--sv-ink-muted)]">Loading EventVerse Studio...</div>;
  }

  const { event, category, readiness } = data;

  return (
    <div className="mx-auto max-w-[1460px] px-4 py-5 lg:px-6">
      {/* Top Studio Action Bar */}
      <div className="sv-card-gold mb-5 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded border border-[var(--sv-border-subtle)] px-2.5 py-1.5 text-xs text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> My Events
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-semibold tracking-wider text-[#C6A64F] uppercase">{category.label}</span>
              <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase">
                {event.status} · Rev v{event.publishedRevision}
              </span>
              <span className="text-[11px] text-[var(--sv-ink-muted)]">Readiness {readiness.percent}%</span>
            </div>
            <h1 className="font-editorial text-xl font-semibold text-[var(--sv-ink)]">
              {event.titleEn || '(Untitled Event Draft)'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={saving || publishing}
            onClick={() => void savePatch()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--sv-border)] px-3.5 py-1.5 text-xs font-semibold text-[var(--sv-ink)] hover:border-[#C6A64F] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={saving || publishing}
            onClick={() => void handlePublish()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-1.5 text-xs font-semibold text-[#0A0A0F] hover:bg-[#DFBE68] disabled:opacity-50"
          >
            <Rocket className="h-3.5 w-3.5" />{' '}
            {publishing ? 'Publishing...' : event.status === 'PUBLISHED' ? 'Publish Revision' : 'Publish Live'}
          </button>
          {event.status === 'PUBLISHED' && (
            <a
              href={`/e/${event.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-400"
            >
              Live <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between gap-3 rounded-md border px-4 py-2.5 text-xs ${
            notice.isError
              ? 'border-red-500/40 bg-red-500/10 text-red-300'
              : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          <span>{notice.msg}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] opacity-80 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="mb-5 flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'details', label: 'Details (English)', icon: Sparkles },
          { id: 'design', label: 'Sections & Theme', icon: Palette },
          { id: 'schedule', label: 'Schedule & People', icon: Calendar },
          { id: 'media', label: 'Media', icon: ImageIcon },
          { id: 'languages', label: 'Languages & Aura+', icon: Globe },
          { id: 'guests', label: 'GuestVerse & Check-In', icon: Users },
          { id: 'plan', label: 'Plan & Budget', icon: ClipboardList },
          { id: 'commerce', label: 'Services & Access', icon: Briefcase },
          { id: 'ops', label: 'Ops & Passes', icon: ShieldCheck },
          { id: 'aura', label: 'AURA+ Command', icon: Bot },
          { id: 'publish', label: 'Publish & Revisions', icon: Rocket },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id as StudioTab);
              if (tab.id === 'publish' && !qrData) void loadQr();
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'border-[#C6A64F] bg-[#C6A64F]/15 text-[#C6A64F]'
                : 'border-[var(--sv-border-subtle)] bg-[var(--sv-surface)] text-[var(--sv-ink-muted)] hover:text-[var(--sv-ink)]'
            }`}
          >
            <tab.icon className="h-3.5 w-3.5" /> {tab.label}
          </button>
        ))}
      </div>

      {/* Main Split Workspace: Left Editor + Sticky Right Live Preview */}
      <div className="grid gap-6 xl:grid-cols-[1fr_430px]">
        <div className="min-w-0 space-y-6">
          {/* TAB 1: DYNAMIC ENGLISH DETAILS + AURA+ COPY ASSISTANT */}
          {activeTab === 'details' && (
            <>
              <div className="sv-card p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                      Canonical English Source · {category.label}
                    </div>
                    <p className="text-xs text-[var(--sv-ink-muted)]">
                      Enter your real event details once in English. Only fields relevant to {category.label} are shown.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Event Title *</label>
                    <input
                      className="sv-input"
                      value={form.titleEn}
                      onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
                      placeholder="Official event title"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Subtitle / Tagline</label>
                    <input
                      className="sv-input"
                      value={form.subtitleEn}
                      onChange={(e) => setForm({ ...form, subtitleEn: e.target.value })}
                      placeholder="Short subtitle"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Host / Organizer Name</label>
                    <input
                      className="sv-input"
                      value={form.hostNameEn}
                      onChange={(e) => setForm({ ...form, hostNameEn: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Event Timezone</label>
                    <select
                      className="sv-input"
                      value={form.displayTimezone}
                      onChange={(e) => setForm({ ...form, displayTimezone: e.target.value })}
                    >
                      <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                      <option value="Asia/Dubai">Asia/Dubai (GST)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="America/New_York">America/New_York (EST/EDT)</option>
                      <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                  <div>
                    <label className="sv-label">Start Date &amp; Time *</label>
                    <input
                      type="datetime-local"
                      className="sv-input"
                      value={form.startLocal}
                      onChange={(e) => setForm({ ...form, startLocal: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="sv-label">End Date &amp; Time (Optional)</label>
                    <input
                      type="datetime-local"
                      className="sv-input"
                      value={form.endLocal}
                      onChange={(e) => setForm({ ...form, endLocal: e.target.value })}
                    />
                  </div>
                </div>

                {/* Category-Specific Dynamic Fields */}
                {category.fields.length > 0 && (
                  <div className="border-t border-[var(--sv-border-subtle)] pt-4">
                    <div className="mb-3 text-xs font-semibold text-[#C6A64F] uppercase">
                      {category.label} Specific Fields
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {category.fields.map((field) => (
                        <div key={field.key} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                          <label className="sv-label">
                            {field.label} {field.required ? '*' : ''}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              rows={2}
                              className="sv-input"
                              placeholder={field.placeholder}
                              value={form.categoryData[field.key] || ''}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  categoryData: { ...form.categoryData, [field.key]: e.target.value },
                                })
                              }
                            />
                          ) : (
                            <input
                              className="sv-input"
                              placeholder={field.placeholder}
                              value={form.categoryData[field.key] || ''}
                              onChange={(e) =>
                                setForm({
                                  ...form,
                                  categoryData: { ...form.categoryData, [field.key]: e.target.value },
                                })
                              }
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Venue & Contact */}
                <div className="border-t border-[var(--sv-border-subtle)] pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#C6A64F] uppercase">Venue, Capacity &amp; Contact</span>
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--sv-ink-muted)]">
                      <input
                        type="checkbox"
                        checked={form.isVirtual}
                        onChange={(e) => setForm({ ...form, isVirtual: e.target.checked })}
                      />
                      Virtual / Online Event
                    </label>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="sv-label">Venue Name {form.isVirtual ? '(Optional)' : '*'}</label>
                      <input
                        className="sv-input"
                        value={form.venueName}
                        onChange={(e) => setForm({ ...form, venueName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="sv-label">Google Maps URL (Optional)</label>
                      <input
                        className="sv-input"
                        placeholder="https://maps.google.com/..."
                        value={form.venueMapsUrl}
                        onChange={(e) => setForm({ ...form, venueMapsUrl: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="sv-label">Full Address</label>
                      <input
                        className="sv-input"
                        value={form.venueAddress}
                        onChange={(e) => setForm({ ...form, venueAddress: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="sv-label">Shared Event Seat Capacity (Across All Locales)</label>
                      <input
                        type="number"
                        min={1}
                        className="sv-input"
                        placeholder="Leave blank for unlimited"
                        value={form.rsvpCapacity}
                        onChange={(e) => setForm({ ...form, rsvpCapacity: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="sv-label">Host Contact Email</label>
                      <input
                        className="sv-input"
                        value={form.contactEmail}
                        onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="sv-label">Host Phone (E.164, e.g. +9198...)</label>
                      <input
                        className="sv-input"
                        value={form.contactPhoneE164}
                        onChange={(e) => setForm({ ...form, contactPhoneE164: e.target.value })}
                      />
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--sv-ink-muted)]">
                        <input
                          type="checkbox"
                          checked={form.contactPhoneApproved}
                          onChange={(e) => setForm({ ...form, contactPhoneApproved: e.target.checked })}
                        />
                        Approve showing phone number publicly
                      </label>
                    </div>
                  </div>
                </div>

                {/* Narrative Copy */}
                <div className="space-y-3 border-t border-[var(--sv-border-subtle)] pt-4">
                  <div>
                    <label className="sv-label">Welcome Invitation Message</label>
                    <textarea
                      rows={2}
                      className="sv-input"
                      value={form.welcomeMessageEn}
                      onChange={(e) => setForm({ ...form, welcomeMessageEn: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Event Description / Story</label>
                    <textarea
                      rows={3}
                      className="sv-input"
                      value={form.descriptionEn}
                      onChange={(e) => setForm({ ...form, descriptionEn: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Thank-You / Footer Note</label>
                    <textarea
                      rows={2}
                      className="sv-input"
                      value={form.thankYouMessageEn}
                      onChange={(e) => setForm({ ...form, thankYouMessageEn: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-5 border-t border-[var(--sv-border-subtle)] pt-3 text-xs text-[var(--sv-ink-muted)]">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.allowGuestMessages}
                      onChange={(e) => setForm({ ...form, allowGuestMessages: e.target.checked })}
                    />
                    Enable Moderated Guestbook
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={form.allowConcierge}
                      onChange={(e) => setForm({ ...form, allowConcierge: e.target.checked })}
                    />
                    Enable Aura+ Grounded Guest Concierge
                  </label>
                </div>
              </div>

              {/* Aura+ Contextual Copy Assistant */}
              <div className="sv-card-gold p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
                  <Sparkles className="h-4 w-4 text-[#C6A64F]" /> Aura+ AI Copy Assistant
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <select
                    className="sv-input max-w-xs"
                    value={copyAction}
                    onChange={(e) => setCopyAction(e.target.value as typeof copyAction)}
                  >
                    <option value="WHATSAPP_INVITE">Draft WhatsApp Invite</option>
                    <option value="EMAIL_INVITE">Draft Email Invite</option>
                    <option value="IMPROVE_INVITATION">Polish Invitation Message</option>
                    <option value="THANK_YOU">Draft Post-Event Thank-You</option>
                    <option value="SUMMARIZE_RSVPS">Summarize Live RSVPs &amp; Dietary Notes</option>
                  </select>
                  <button
                    type="button"
                    disabled={copyLoading}
                    onClick={async () => {
                      setCopyLoading(true);
                      const res = await apiRequest<{ text: string }>('/api/v1/ai/generate-content', {
                        method: 'POST',
                        token,
                        body: {
                          eventId: event.id,
                          action: copyAction,
                          tone: form.preferredTone,
                          targetLocale: previewLocale,
                        },
                      });
                      setCopyLoading(false);
                      if (!res.ok || !res.data) {
                        showNotice(res.error?.message || 'Copy generation failed.', true);
                        return;
                      }
                      setCopyOutput(res.data.text);
                    }}
                    className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] disabled:opacity-50"
                  >
                    {copyLoading ? 'Generating...' : 'Generate Copy'}
                  </button>
                </div>
                {copyOutput && (
                  <div className="mt-3 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3 text-xs whitespace-pre-line text-[var(--sv-ink)]">
                    {copyOutput}
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(copyOutput);
                          showNotice('Copied Aura+ draft to clipboard.');
                        }}
                        className="rounded border border-[var(--sv-border)] px-2.5 py-1 text-[11px]"
                      >
                        Copy
                      </button>
                      {copyAction === 'IMPROVE_INVITATION' && (
                        <button
                          type="button"
                          onClick={() => setForm({ ...form, welcomeMessageEn: copyOutput })}
                          className="rounded bg-emerald-500/20 px-2.5 py-1 text-[11px] text-emerald-300"
                        >
                          Apply to Welcome Message
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 2: SECTIONS & MULTI-CATEGORY THEME ENGINE */}
          {activeTab === 'design' && (
            <div className="space-y-6">
              <div className="sv-card p-5">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
                  <Palette className="h-4 w-4 text-[#C6A64F]" /> Multi-Category Theme Gallery (16 Curated Themes)
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {meta.themes.map((th) => {
                    const active = form.themeKey === th.key;
                    return (
                      <button
                        key={th.key}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, themeKey: th.key });
                          void savePatch({ themeKey: th.key });
                        }}
                        className={`rounded-lg border p-3.5 text-left transition ${
                          active ? 'border-[#C6A64F] bg-[#C6A64F]/10' : 'border-[var(--sv-border-subtle)] bg-[var(--sv-bg)]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold tracking-wider text-[#C6A64F] uppercase">
                            {th.family}
                          </span>
                          <div className="flex gap-1">
                            {[th.tokens.bg, th.tokens.primary, th.tokens.accent].map((hex, i) => (
                              <span
                                key={i}
                                className="h-3.5 w-3.5 rounded-full border border-white/20"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>
                        <div className="mt-1.5 text-sm font-semibold text-[var(--sv-ink)]">{th.name}</div>
                        <div className="mt-0.5 text-[11px] text-[var(--sv-ink-muted)]">{th.description}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sv-card p-5">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
                  <Layers className="h-4 w-4 text-[#C6A64F]" /> Modular Section Visibility
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {meta.sections.map((sec) => {
                    const current = form.sections.find((s) => s.key === sec.key);
                    const enabled = current ? current.enabled : false;
                    return (
                      <label
                        key={sec.key}
                        className="flex items-center justify-between rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                      >
                        <span>{sec.label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const exists = form.sections.some((s) => s.key === sec.key);
                            const next = exists
                              ? form.sections.map((s) => (s.key === sec.key ? { ...s, enabled: e.target.checked } : s))
                              : [...form.sections, { key: sec.key, enabled: e.target.checked }];
                            setForm({ ...form, sections: next });
                          }}
                        />
                      </label>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => void savePatch()}
                  className="mt-4 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
                >
                  Apply Sections &amp; Theme
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: SCHEDULE / AGENDA & PARTICIPANTS */}
          {activeTab === 'schedule' && (
            <div className="space-y-6">
              <div className="sv-card p-5">
                <h3 className="text-sm font-semibold text-[var(--sv-ink)]">Schedule / Ceremonies / Agenda</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!schedForm.titleEn.trim()) return;
                    await apiRequest(`/api/v1/events/${event.id}/schedule`, {
                      method: 'POST',
                      token,
                      body: {
                        titleEn: schedForm.titleEn.trim(),
                        descriptionEn: schedForm.descriptionEn.trim(),
                        startUtc: schedForm.startLocal ? new Date(schedForm.startLocal).toISOString() : null,
                        venueName: schedForm.venueName.trim(),
                        dressCodeEn: schedForm.dressCodeEn.trim(),
                      },
                    });
                    setSchedForm({ titleEn: '', descriptionEn: '', startLocal: '', venueName: '', dressCodeEn: '' });
                    await loadWorkspace();
                  }}
                  className="mt-3 grid gap-2.5 sm:grid-cols-2"
                >
                  <input
                    className="sv-input"
                    placeholder="Session / Ceremony Title (English)"
                    value={schedForm.titleEn}
                    onChange={(e) => setSchedForm({ ...schedForm, titleEn: e.target.value })}
                    required
                  />
                  <input
                    type="datetime-local"
                    className="sv-input"
                    value={schedForm.startLocal}
                    onChange={(e) => setSchedForm({ ...schedForm, startLocal: e.target.value })}
                  />
                  <input
                    className="sv-input"
                    placeholder="Hall / Stage / Venue"
                    value={schedForm.venueName}
                    onChange={(e) => setSchedForm({ ...schedForm, venueName: e.target.value })}
                  />
                  <input
                    className="sv-input"
                    placeholder="Dress Code / Attire (Optional)"
                    value={schedForm.dressCodeEn}
                    onChange={(e) => setSchedForm({ ...schedForm, dressCodeEn: e.target.value })}
                  />
                  <input
                    className="sv-input sm:col-span-2"
                    placeholder="Short Description (Optional)"
                    value={schedForm.descriptionEn}
                    onChange={(e) => setSchedForm({ ...schedForm, descriptionEn: e.target.value })}
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F] sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Schedule Item
                  </button>
                </form>

                <div className="mt-4 space-y-2">
                  {event.scheduleItems.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[var(--sv-ink)]">{s.titleEn}</div>
                        <div className="text-[var(--sv-ink-muted)]">
                          {[s.startUtc ? new Date(s.startUtc).toLocaleString() : '', s.venueName, s.dressCodeEn]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/schedule/${s.id}`, { method: 'DELETE', token });
                          await loadWorkspace();
                        }}
                        className="text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Speakers / Artists / Hosts / Sponsors */}
              <div className="sv-card p-5">
                <h3 className="text-sm font-semibold text-[var(--sv-ink)]">Speakers / Artists / Hosts / Sponsors</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!partForm.name.trim()) return;
                    await apiRequest(`/api/v1/events/${event.id}/participants`, {
                      method: 'POST',
                      token,
                      body: partForm,
                    });
                    setPartForm({ roleType: 'SPEAKER', name: '', designationEn: '', bioEn: '' });
                    await loadWorkspace();
                  }}
                  className="mt-3 grid gap-2.5 sm:grid-cols-3"
                >
                  <select
                    className="sv-input"
                    value={partForm.roleType}
                    onChange={(e) => setPartForm({ ...partForm, roleType: e.target.value })}
                  >
                    {['SPEAKER', 'ARTIST', 'HOST', 'SPONSOR', 'PARTNER'].map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    className="sv-input"
                    placeholder="Full Name / Brand"
                    value={partForm.name}
                    onChange={(e) => setPartForm({ ...partForm, name: e.target.value })}
                    required
                  />
                  <input
                    className="sv-input"
                    placeholder="Role / Designation"
                    value={partForm.designationEn}
                    onChange={(e) => setPartForm({ ...partForm, designationEn: e.target.value })}
                  />
                  <input
                    className="sv-input sm:col-span-2"
                    placeholder="Short Bio (Optional)"
                    value={partForm.bioEn}
                    onChange={(e) => setPartForm({ ...partForm, bioEn: e.target.value })}
                  />
                  <button
                    type="submit"
                    className="rounded-md bg-[#C6A64F] px-4 py-2 text-xs font-semibold text-[#0A0A0F]"
                  >
                    Add Person
                  </button>
                </form>

                <div className="mt-4 space-y-2">
                  {event.participants.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="text-[10px] font-semibold text-[#C6A64F] uppercase">[{p.roleType}]</span>{' '}
                        <span className="font-semibold text-[var(--sv-ink)]">{p.name}</span>
                        {p.designationEn && <span className="ml-2 text-[var(--sv-ink-muted)]">· {p.designationEn}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/participants/${p.id}`, { method: 'DELETE', token });
                          await loadWorkspace();
                        }}
                        className="text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: REAL MEDIA UPLOAD STUDIO */}
          {activeTab === 'media' && (
            <div className="sv-card p-5 space-y-5">
              <div>
                <h3 className="text-sm font-semibold text-[var(--sv-ink)]">Real Event Media Studio</h3>
                <p className="text-xs text-[var(--sv-ink-muted)]">
                  Upload real cover banners, event photographs, logos, or audio/video. Zero stock images are substituted.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <select className="sv-input" value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)}>
                  <option value="COVER">Hero Cover Image</option>
                  <option value="GALLERY">Event Gallery Photo</option>
                  <option value="LOGO">Brand / Event Logo</option>
                  <option value="SPEAKER">Speaker / Artist Portrait</option>
                  <option value="VIDEO">Invitation Video</option>
                  <option value="MUSIC">Background Music</option>
                </select>
                <input
                  className="sv-input sm:col-span-2"
                  placeholder="Optional English caption"
                  value={uploadCaption}
                  onChange={(e) => setUploadCaption(e.target.value)}
                />
              </div>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-[var(--sv-border)] p-6 text-center hover:border-[#C6A64F]">
                <Upload className="h-6 w-6 text-[#C6A64F]" />
                <span className="mt-2 text-xs font-semibold text-[var(--sv-ink)]">
                  {uploadProgress !== null ? `Uploading... ${uploadProgress}%` : 'Choose photo, video, or audio file'}
                </span>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm,audio/mpeg,audio/mp4"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleUploadMedia(f);
                  }}
                />
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                {event.mediaAssets.map((m) => (
                  <div key={m.id} className="rounded-lg border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] p-3">
                    {m.mimeType.startsWith('image/') && (
                      <img
                        src={m.url}
                        alt={m.captionEn || m.originalName}
                        className="mb-2 h-36 w-full rounded object-cover"
                        style={{ objectPosition: `${m.focalX}% ${m.focalY}%` }}
                      />
                    )}
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-semibold text-[var(--sv-ink)]">{m.originalName}</span>
                      <span className="text-[10px] text-[#C6A64F]">{formatBytes(m.sizeBytes)}</span>
                    </div>
                    <div className="mt-2 flex items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/media/${m.id}`, {
                            method: 'PATCH',
                            token,
                            body: { setAsCover: true },
                          });
                          showNotice('Cover image updated.');
                          await loadWorkspace();
                        }}
                        className="rounded border border-[var(--sv-border)] px-2 py-1 text-[var(--sv-ink)]"
                      >
                        {event.coverMediaId === m.id ? 'Current Cover' : 'Set as Cover'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiRequest(`/api/v1/events/${event.id}/media/${m.id}`, { method: 'DELETE', token });
                          await loadWorkspace();
                        }}
                        className="ml-auto text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TABS 5, 6, 7: DELEGATED TO EventTranslationAndGuestTabs */}
          {(activeTab === 'languages' || activeTab === 'guests' || activeTab === 'plan') && (
            <EventTranslationAndGuestTabs
              activeTab={activeTab}
              data={data}
              meta={meta}
              token={token}
              onReload={loadWorkspace}
              onNotice={showNotice}
              onPreviewLocaleChange={setPreviewLocale}
            />
          )}

          {/* ENTERPRISE TABS: COMMERCE & ENTITLEMENTS, OPS & PASSES, GOVERNED AURA+ */}
          {(activeTab === 'commerce' || activeTab === 'ops' || activeTab === 'aura') && (
            <EventEnterpriseTabs
              eventId={event.id}
              token={token}
              activeTab={activeTab}
              registrations={event.registrations}
              onRefreshEvent={loadWorkspace}
              onNotice={showNotice}
            />
          )}

          {/* TAB 8: PUBLISH, PRIVACY, LOCALIZED URLS, QR & REVISION ROLLBACK */}
          {activeTab === 'publish' && (
            <div className="space-y-6">
              <div className="sv-card-gold p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-2xl font-semibold text-[var(--sv-ink)]">
                    Publish &amp; Access Control
                  </h3>
                  <span className="font-mono-tabular text-xs text-[#C6A64F]">
                    Readiness: {readiness.percent}%
                  </span>
                </div>

                {readiness.blockers.length > 0 && (
                  <div className="rounded border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-300">
                    <strong>Publish Blockers:</strong>
                    <ul className="mt-1 list-disc pl-4">
                      {readiness.blockers.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {readiness.warnings.length > 0 && (
                  <div className="rounded border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300">
                    <strong>Localization Notices:</strong>
                    <ul className="mt-1 list-disc pl-4">
                      {readiness.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Live URL Slug (/e/...)</label>
                    <input
                      className="sv-input"
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase() })}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Visibility Mode</label>
                    <select
                      className="sv-input"
                      value={form.visibility}
                      onChange={(e) => setForm({ ...form, visibility: e.target.value as typeof form.visibility })}
                    >
                      <option value="PUBLIC">Public (Searchable &amp; Shareable)</option>
                      <option value="UNLISTED">Unlisted (Link Only, No Search Indexing)</option>
                      <option value="PASSWORD_PROTECTED">Password Protected (Guest Gate)</option>
                      <option value="PRIVATE">Private (Owner Only)</option>
                    </select>
                  </div>
                  {form.visibility === 'PASSWORD_PROTECTED' && (
                    <div className="sm:col-span-2">
                      <label className="sv-label">
                        Guest Access Password {event.hasPassword ? '(Already Set — leave blank to keep)' : '*'}
                      </label>
                      <input
                        type="password"
                        className="sv-input"
                        placeholder="Enter password to share with guests"
                        value={form.accessPassword}
                        onChange={(e) => setForm({ ...form, accessPassword: e.target.value })}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePublish()}
                    className="inline-flex items-center gap-2 rounded-md bg-[#C6A64F] px-5 py-2.5 text-xs font-semibold text-[#0A0A0F]"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Publish Atomic Revision Snapshot
                  </button>
                  {event.status === 'PUBLISHED' && (
                    <button
                      type="button"
                      onClick={() => void handleUnpublish()}
                      className="rounded-md border border-red-500/40 px-4 py-2.5 text-xs font-semibold text-red-300"
                    >
                      Unpublish Site
                    </button>
                  )}
                </div>
              </div>

              {/* Localized Shareable URLs & Real QR */}
              <div className="sv-card p-5 space-y-4">
                <h4 className="text-sm font-semibold text-[var(--sv-ink)]">Localized Live URLs &amp; QR Code</h4>
                <div className="space-y-2">
                  {data.localizedUrls.map((item) => (
                    <div
                      key={item.locale}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                    >
                      <span className="font-mono-tabular truncate text-[var(--sv-ink)]">
                        <strong className="text-[#C6A64F] uppercase">[{item.locale}]</strong> {item.url}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(item.url);
                          showNotice(`Copied ${item.locale.toUpperCase()} live URL.`);
                        }}
                        className="inline-flex items-center gap-1 rounded border border-[var(--sv-border)] px-2.5 py-1 text-[11px]"
                      >
                        <Copy className="h-3 w-3" /> Copy
                      </button>
                    </div>
                  ))}
                </div>

                {qrData && (
                  <div className="flex flex-wrap items-center gap-4 border-t border-[var(--sv-border-subtle)] pt-4">
                    <img src={qrData.pngDataUrl} alt="Event QR Code" className="h-28 w-28 rounded bg-white p-1.5" />
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-1.5 font-semibold text-[var(--sv-ink)]">
                        <QrCode className="h-4 w-4 text-[#C6A64F]" /> Printable Invitation QR
                      </div>
                      <a
                        href={qrData.pngDataUrl}
                        download={`${event.slug}-qr.png`}
                        className="inline-block rounded-md bg-[#C6A64F] px-3 py-1.5 text-xs font-semibold text-[#0A0A0F]"
                      >
                        Download High-Res PNG
                      </a>
                    </div>
                  </div>
                )}
              </div>

              {/* Revision History & 1-Click Rollback */}
              <div className="sv-card p-5">
                <div className="flex items-center gap-2 text-sm font-semibold text-[var(--sv-ink)]">
                  <History className="h-4 w-4 text-[#C6A64F]" /> Atomic Revision History &amp; Rollback
                </div>
                {event.revisions.length === 0 ? (
                  <div className="mt-2 text-xs text-[var(--sv-ink-muted)]">No published revisions yet.</div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {event.revisions.map((rev) => (
                      <div
                        key={rev.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-3 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono-tabular font-semibold text-[#C6A64F]">v{rev.revisionNum}</span>{' '}
                          <span className="text-[var(--sv-ink)]">{rev.note}</span>
                          <div className="text-[10px] text-[var(--sv-ink-muted)]">
                            {new Date(rev.createdAt).toLocaleString()}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await apiRequest(`/api/v1/events/${event.id}/rollback`, {
                              method: 'POST',
                              token,
                              body: { revisionId: rev.id },
                            });
                            if (res.ok) {
                              showNotice(`Rolled live site back to revision v${rev.revisionNum}.`);
                              await loadWorkspace();
                            }
                          }}
                          className="rounded border border-[var(--sv-border)] px-2.5 py-1 text-[11px] hover:border-[#C6A64F]"
                        >
                          Restore Snapshot
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Sticky Right Real-Time Localized Microsite Preview */}
        <aside className="xl:sticky xl:top-20 xl:self-start">
          <div className="sv-card-gold overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sv-border-subtle)] px-3 py-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`rounded p-1.5 ${previewDevice === 'mobile' ? 'bg-[#C6A64F] text-[#0A0A0F]' : 'text-[var(--sv-ink-muted)]'}`}
                  title="Mobile 375px"
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('tablet')}
                  className={`rounded p-1.5 ${previewDevice === 'tablet' ? 'bg-[#C6A64F] text-[#0A0A0F]' : 'text-[var(--sv-ink-muted)]'}`}
                  title="Tablet"
                >
                  <Tablet className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`rounded p-1.5 ${previewDevice === 'desktop' ? 'bg-[#C6A64F] text-[#0A0A0F]' : 'text-[var(--sv-ink-muted)]'}`}
                  title="Full Frame"
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
              </div>

              <select
                className="rounded border border-[var(--sv-border-subtle)] bg-[var(--sv-bg)] px-2 py-1 text-[11px] text-[var(--sv-ink)]"
                value={previewLocale}
                onChange={(e) => setPreviewLocale(e.target.value)}
              >
                {Array.from(new Set(['en', ...event.enabledLocales])).map((lc) => {
                  const ld = meta.locales.find((l) => l.code === lc);
                  return (
                    <option key={lc} value={lc}>
                      Preview: {ld ? `${ld.nameEn} (${ld.nativeName})` : lc}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="flex justify-center bg-black/50 p-3">
              {previewError ? (
                <div className="flex h-[680px] w-full flex-col items-center justify-center gap-3 rounded-lg border border-white/10 bg-[#141318] p-6 text-center text-xs text-[var(--sv-ink-muted)]">
                  <span>{previewError}</span>
                  <button
                    type="button"
                    onClick={() => setPreviewVersion((v) => v + 1)}
                    className="rounded-md bg-[#C6A64F] px-3.5 py-1.5 text-xs font-semibold text-[#0A0A0F]"
                  >
                    Reload Preview
                  </button>
                </div>
              ) : previewHtml ? (
                <iframe
                  key={`${previewLocale}-${previewVersion}`}
                  title="Live Event Microsite Preview"
                  srcDoc={previewHtml}
                  className="h-[680px] rounded-lg border border-white/10 bg-white transition-all"
                  style={{
                    width: previewDevice === 'mobile' ? '375px' : previewDevice === 'tablet' ? '100%' : '100%',
                    maxWidth: '100%',
                  }}
                />
              ) : (
                <div className="flex h-[680px] w-full items-center justify-center rounded-lg border border-white/10 bg-[#141318] text-xs text-[var(--sv-ink-muted)]">
                  {previewLoading ? 'Rendering live preview...' : 'Save draft to refresh preview.'}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
