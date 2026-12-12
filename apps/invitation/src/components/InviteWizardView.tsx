import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  trackInvitationCreated,
  trackInvitationPreview,
  trackInvitationPublished,
  trackLogin,
  trackRegistration,
} from '../analytics/analytics';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Eye,
  Globe2,
  ImagePlus,
  Languages,
  Lock,
  Mic,
  Monitor,
  Music,
  Palette,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  apiRequest,
  apiUpload,
  toDatetimeLocalValue,
  type AuthUser,
  type EventCategoryDef,
  type EventMediaRow,
  type EventThemeDef,
  type EventTranslationRow,
  type LocaleDef,
} from '../lib/api';
import {
  compressImageForUpload,
  createEmptyLocalDraft,
  deleteLocalDraft,
  deleteLocalMediaBlob,
  listLocalMediaBlobs,
  loadActiveLocalDraft,
  saveLocalDraft,
  saveLocalMediaBlob,
  syncLocalDraftToCloud,
  updateLocalMediaBlobMeta,
  type DraftSyncStatus,
  type LocalDraftMediaItem,
  type LocalInvitationDraft,
} from '../lib/localDraftStore';
import { InviteShareDialog } from './InviteShareDialog';

interface InviteWizardViewProps {
  user: AuthUser | null;
  token: string | null;
  initialCategoryKey?: string;
  initialThemeKey?: string;
  initialStep?: number;
  resumeLocalDraft?: boolean;
  editEventId?: string | null;
  onAuthenticated: (user: AuthUser, token: string) => void;
  onOpenAuraAi: () => void;
  onOpenMyInvitations: () => void;
}

const STEPS = [
  { id: 1, label: 'Event Type' },
  { id: 2, label: 'Details' },
  { id: 3, label: 'Memories' },
  { id: 4, label: 'Language' },
  { id: 5, label: 'Design' },
  { id: 6, label: 'Preview' },
  { id: 7, label: 'Publish' },
];

const POPULAR_LOCALE_CODES = ['en', 'bn', 'hi', 'ta', 'te', 'mr', 'gu', 'kn', 'ml', 'pa', 'ur', 'ar', 'es', 'fr'];

function evaluateClientReadiness(draft: LocalInvitationDraft): {
  ready: boolean;
  blockers: string[];
  warnings: string[];
  percent: number;
} {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const hasTitle = Boolean(draft.titleEn.trim());
  const hasStart = Boolean(draft.startUtc && !Number.isNaN(new Date(draft.startUtc).getTime()));
  const endValid =
    !draft.endUtc ||
    !hasStart ||
    (!Number.isNaN(new Date(draft.endUtc).getTime()) &&
      new Date(draft.endUtc).getTime() > new Date(draft.startUtc).getTime());
  const hasVenue = Boolean(draft.isVirtual || draft.venueName.trim());
  const phoneClean = draft.contactPhoneE164.trim().replace(/[\s\-()]/g, '');
  const phoneValid = !phoneClean || /^\+[1-9]\d{7,14}$/.test(phoneClean);
  let mapsValid = true;
  if (draft.venueMapsUrl.trim()) {
    try {
      const u = new URL(draft.venueMapsUrl.trim());
      mapsValid = u.protocol === 'https:' || u.protocol === 'http:';
    } catch {
      mapsValid = false;
    }
  }

  if (!hasTitle) blockers.push('Enter an Event Title in Step 2.');
  if (!hasStart) blockers.push('Choose the Event Date & Time in Step 2.');
  if (!endValid) blockers.push('End Time must be later than Start Time.');
  if (!hasVenue) blockers.push('Enter a Venue Name or switch on Online Event.');
  if (!phoneValid) blockers.push('Phone number must include country code (e.g. +919876543210).');
  if (!mapsValid) blockers.push('Google Maps link must start with https://.');

  if (!draft.isVirtual && draft.venueName.trim() && !draft.venueAddress.trim()) {
    warnings.push('Add a full venue street address so guests can navigate easily.');
  }

  const checks = [hasTitle, hasStart, endValid, hasVenue, phoneValid, mapsValid];
  let percent = Math.round((checks.filter(Boolean).length / checks.length) * 100);
  if (blockers.length > 0) percent = Math.min(percent, 88);
  else if (warnings.length > 0) percent = Math.min(percent, 95);

  return { ready: blockers.length === 0, blockers, warnings, percent };
}

export const InviteWizardView: React.FC<InviteWizardViewProps> = ({
  user,
  token,
  initialCategoryKey,
  initialThemeKey,
  initialStep,
  resumeLocalDraft,
  editEventId,
  onAuthenticated,
  onOpenAuraAi,
  onOpenMyInvitations,
}) => {
  const [categories, setCategories] = useState<EventCategoryDef[]>([]);
  const [themes, setThemes] = useState<EventThemeDef[]>([]);
  const [locales, setLocales] = useState<LocaleDef[]>([]);
  const [aiConfigured, setAiConfigured] = useState(false);

  const [draft, setDraft] = useState<LocalInvitationDraft>(() =>
    createEmptyLocalDraft({
      categoryKey: initialCategoryKey || 'wedding',
      themeKey: initialThemeKey || 'royal-bengal',
      step: initialStep || (initialCategoryKey ? 2 : 1),
    })
  );
  const [undoStack, setUndoStack] = useState<LocalInvitationDraft[]>([]);
  const [syncStatus, setSyncStatus] = useState<DraftSyncStatus>('idle');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [categorySearch, setCategorySearch] = useState('');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');

  // Local media blobs (pre-login) & cloud media (post-sync)
  const [localMedia, setLocalMedia] = useState<LocalDraftMediaItem[]>([]);
  const [localMediaUrls, setLocalMediaUrls] = useState<Record<string, string>>({});
  const [cloudMedia, setCloudMedia] = useState<EventMediaRow[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Translations (when cloud-synced)
  const [translations, setTranslations] = useState<EventTranslationRow[]>([]);
  const [activeTrLocale, setActiveTrLocale] = useState('bn');
  const [translating, setTranslating] = useState(false);

  // Publish & Inline Auth Modal
  const [accessPassword, setAccessPassword] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishProgress, setPublishProgress] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [infoBanner, setInfoBanner] = useState<string | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [guardianConfirmed, setGuardianConfirmed] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Share Dialog after publish
  const [publishedShare, setPublishedShare] = useState<{
    eventId: string;
    slug: string;
    canonicalUrl: string;
  } | null>(null);

  const hydratedRef = useRef(false);

  // Load templates catalog
  useEffect(() => {
    let active = true;
    apiRequest<{
      categories: EventCategoryDef[];
      themes: EventThemeDef[];
      locales: LocaleDef[];
      ai: { geminiConfigured: boolean };
    }>('/api/v1/templates').then((res) => {
      if (!active || !res.ok || !res.data) return;
      setCategories(res.data.categories);
      setThemes(res.data.themes);
      setLocales(res.data.locales);
      setAiConfigured(res.data.ai.geminiConfigured);
    });
    return () => {
      active = false;
    };
  }, []);

  // Online / offline status listeners
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Track Step 6 Preview opens
  useEffect(() => {
    if (draft.step === 6) {
      trackInvitationPreview({
        preview_type: 'builder_step',
        event_category: draft.categoryKey,
        theme_key: draft.themeKey,
        locale: draft.enabledLocales[0] || 'en',
      });
    }
  }, [draft.step, draft.categoryKey, draft.themeKey, draft.enabledLocales]);

  // Hydrate either an existing cloud invitation (editEventId) OR the local IndexedDB draft
  useEffect(() => {
    let active = true;
    async function hydrate() {
      if (editEventId && token) {
        const res = await apiRequest<{
          event: {
            id: string;
            slug: string;
            categoryKey: string;
            titleEn: string;
            subtitleEn: string;
            descriptionEn: string;
            welcomeMessageEn: string;
            thankYouMessageEn: string;
            hostNameEn: string;
            startUtc: string | null;
            endUtc: string | null;
            displayTimezone: string;
            venueName: string;
            venueAddress: string;
            venueMapsUrl: string;
            isVirtual: boolean;
            contactLabel: string;
            contactPhoneE164: string | null;
            contactPhoneApproved: boolean;
            contactEmail: string;
            themeKey: string;
            themeOverridesJson: string;
            reducedMotion: boolean;
            defaultLocale: string;
            enabledLocalesJson: string;
            visibility: 'PUBLIC' | 'UNLISTED' | 'PASSWORD_PROTECTED' | 'PRIVATE';
            categoryDataJson: string;
            scheduleItems: Array<{
              id: string;
              titleEn: string;
              descriptionEn: string;
              startUtc: string | null;
              endUtc: string | null;
              venueName: string;
              dressCodeEn: string;
            }>;
            mediaAssets: EventMediaRow[];
            translations: EventTranslationRow[];
          };
        }>(`/api/v1/invitations/${encodeURIComponent(editEventId)}`, { token });

        if (active && res.ok && res.data?.event) {
          const ev = res.data.event;
          let enabledLocales = ['en'];
          let categoryData: Record<string, string> = {};
          let themeOverrides: Record<string, string> = {};
          try {
            enabledLocales = JSON.parse(ev.enabledLocalesJson || '["en"]');
          } catch {
            enabledLocales = ['en'];
          }
          try {
            categoryData = JSON.parse(ev.categoryDataJson || '{}');
          } catch {
            categoryData = {};
          }
          try {
            themeOverrides = JSON.parse(ev.themeOverridesJson || '{}');
          } catch {
            themeOverrides = {};
          }
          const loaded = createEmptyLocalDraft({
            syncedEventId: ev.id,
            slug: ev.slug,
            step: initialStep || 2,
            categoryKey: ev.categoryKey,
            titleEn: ev.titleEn,
            subtitleEn: ev.subtitleEn,
            descriptionEn: ev.descriptionEn,
            welcomeMessageEn: ev.welcomeMessageEn,
            thankYouMessageEn: ev.thankYouMessageEn,
            hostNameEn: ev.hostNameEn,
            startUtc: ev.startUtc || '',
            endUtc: ev.endUtc || '',
            displayTimezone: ev.displayTimezone || 'Asia/Kolkata',
            venueName: ev.venueName,
            venueAddress: ev.venueAddress,
            venueMapsUrl: ev.venueMapsUrl,
            isVirtual: ev.isVirtual,
            contactLabel: ev.contactLabel,
            contactPhoneE164: ev.contactPhoneE164 || '',
            contactPhoneApproved: ev.contactPhoneApproved,
            contactEmail: ev.contactEmail,
            themeKey: ev.themeKey,
            themeOverrides,
            reducedMotion: Boolean(ev.reducedMotion),
            defaultLocale: ev.defaultLocale || 'en',
            enabledLocales,
            visibility: ev.visibility,
            categoryData,
            scheduleItems: ev.scheduleItems || [],
          });
          setDraft(loaded);
          setCloudMedia(ev.mediaAssets || []);
          setTranslations(ev.translations || []);
          setSyncStatus('synced');
          hydratedRef.current = true;
          return;
        }
      }

      const existingLocal = await loadActiveLocalDraft();
      if (!active) return;
      if (existingLocal && (resumeLocalDraft || !initialCategoryKey)) {
        const merged: LocalInvitationDraft = {
          ...existingLocal,
          ...(initialCategoryKey ? { categoryKey: initialCategoryKey } : {}),
          ...(initialThemeKey ? { themeKey: initialThemeKey } : {}),
          ...(initialStep ? { step: initialStep } : {}),
        };
        setDraft(merged);
        const blobs = await listLocalMediaBlobs(merged.clientDraftId);
        if (active) setLocalMedia(blobs);
        setSyncStatus('saved_local');
      } else {
        const fresh = createEmptyLocalDraft({
          categoryKey: initialCategoryKey || 'wedding',
          themeKey: initialThemeKey || 'royal-bengal',
          step: initialStep || (initialCategoryKey ? 2 : 1),
        });
        await saveLocalDraft(fresh);
        if (active) {
          setDraft(fresh);
          setLocalMedia([]);
          setSyncStatus('saved_local');
        }
      }
      hydratedRef.current = true;
    }
    hydrate();
    return () => {
      active = false;
    };
  }, [editEventId, token, initialCategoryKey, initialThemeKey, initialStep, resumeLocalDraft]);

  // Create object URLs for local IndexedDB media blobs cleanly
  useEffect(() => {
    const nextUrls: Record<string, string> = {};
    for (const m of localMedia) {
      nextUrls[m.id] = URL.createObjectURL(m.blob);
    }
    setLocalMediaUrls(nextUrls);
    return () => {
      Object.values(nextUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [localMedia]);

  // Debounced automatic local IndexedDB save
  useEffect(() => {
    if (!hydratedRef.current) return;
    setSyncStatus(isOnline ? 'saving' : 'offline');
    const timer = window.setTimeout(async () => {
      try {
        await saveLocalDraft(draft);
        setSyncStatus(isOnline ? (draft.syncedEventId && token ? 'saved_local' : 'saved_local') : 'offline');
      } catch {
        setSyncStatus('sync_failed');
      }
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draft, isOnline, token]);

  const updateDraft = (updater: (prev: LocalInvitationDraft) => LocalInvitationDraft, pushUndo = true) => {
    setDraft((prev) => {
      if (pushUndo) {
        setUndoStack((stk) => [...stk.slice(-9), prev]);
      }
      return updater(prev);
    });
  };

  const handleUndo = () => {
    setUndoStack((stk) => {
      if (stk.length === 0) return stk;
      const last = stk[stk.length - 1];
      setDraft(last);
      return stk.slice(0, -1);
    });
  };

  const currentCategory = useMemo(
    () => categories.find((c) => c.key === draft.categoryKey) || categories[0],
    [categories, draft.categoryKey]
  );

  const currentTheme = useMemo(
    () => themes.find((t) => t.key === draft.themeKey) || themes[0],
    [themes, draft.themeKey]
  );

  const readiness = useMemo(() => evaluateClientReadiness(draft), [draft]);

  const sortedThemes = useMemo(() => {
    if (!currentCategory) return themes;
    const targetFam = currentCategory.defaultThemeFamily;
    return [...themes].sort((a, b) => {
      const aMatch = a.family === targetFam ? 0 : a.family === 'UNIVERSAL' ? 1 : 2;
      const bMatch = b.family === targetFam ? 0 : b.family === 'UNIVERSAL' ? 1 : 2;
      return aMatch - bMatch;
    });
  }, [themes, currentCategory]);

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.label.toLowerCase().includes(q) || c.description.toLowerCase().includes(q) || c.key.includes(q)
    );
  }, [categories, categorySearch]);

  // Step 3: Media upload handler (works pre-login via IndexedDB OR post-sync directly to cloud)
  const handleMediaFilesSelected = async (
    files: FileList | null,
    category: 'COVER' | 'GALLERY' | 'VIDEO' | 'AUDIO'
  ) => {
    if (!files || files.length === 0) return;
    setErrorBanner(null);
    setUploadingMedia(true);
    try {
      for (const rawFile of Array.from(files)) {
        if (rawFile.size > 15 * 1024 * 1024) {
          setErrorBanner(`"${rawFile.name}" is larger than 15 MB. Please choose a smaller file.`);
          continue;
        }
        const processed = await compressImageForUpload(rawFile);

        if (user && token && draft.syncedEventId) {
          const fd = new FormData();
          fd.append('file', processed);
          fd.append('category', category);
          fd.append('captionEn', '');
          fd.append('focalX', '50');
          fd.append('focalY', '50');
          const uploaded = await apiUpload<{ media: EventMediaRow }>(
            `/api/v1/events/${encodeURIComponent(draft.syncedEventId)}/media`,
            fd,
            token
          );
          if (uploaded?.media) {
            setCloudMedia((prev) => [...prev, uploaded.media]);
          }
        } else {
          const saved = await saveLocalMediaBlob({
            clientDraftId: draft.clientDraftId,
            category,
            fileName: processed.name,
            mimeType: processed.type,
            sizeBytes: processed.size,
            captionEn: '',
            focalX: 50,
            focalY: 50,
            sortOrder: localMedia.length,
            blob: processed,
          });
          setLocalMedia((prev) => [...prev, saved]);
        }
      }
      setInfoBanner(
        user && draft.syncedEventId
          ? 'Media uploaded safely to your invitation.'
          : 'Media saved safely on this device — it will upload automatically when you publish.'
      );
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to add media.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleRemoveLocalMedia = async (id: string) => {
    await deleteLocalMediaBlob(id);
    setLocalMedia((prev) => prev.filter((m) => m.id !== id));
  };

  const handleRemoveCloudMedia = async (id: string) => {
    if (!draft.syncedEventId || !token) return;
    const res = await apiRequest(`/api/v1/events/${encodeURIComponent(draft.syncedEventId)}/media/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    });
    if (res.ok) {
      setCloudMedia((prev) => prev.filter((m) => m.id !== id));
    }
  };

  const handleMoveLocalMedia = async (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= localMedia.length) return;
    const copy = [...localMedia];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIdx, 0, moved);
    setLocalMedia(copy);
    await Promise.all(copy.map((item, idx) => updateLocalMediaBlobMeta(item.id, { sortOrder: idx })));
  };

  // Step 4: Language toggling & Aura+ translation
  const toggleLocale = (code: string) => {
    updateDraft((prev) => {
      const exists = prev.enabledLocales.includes(code);
      if (code === 'en') return prev; // Keep canonical English available
      const next = exists
        ? prev.enabledLocales.filter((c) => c !== code)
        : [...prev.enabledLocales, code];
      const nextDefault = next.includes(prev.defaultLocale) ? prev.defaultLocale : 'en';
      return { ...prev, enabledLocales: next, defaultLocale: nextDefault };
    });
    if (code !== 'en') setActiveTrLocale(code);
  };

  const handleTranslateNow = async (localeCode: string) => {
    setErrorBanner(null);
    setInfoBanner(null);
    if (!user || !token) {
      setAuthModalOpen(true);
      return;
    }
    setTranslating(true);
    try {
      let eventId = draft.syncedEventId;
      if (!eventId) {
        const synced = await syncLocalDraftToCloud(draft, { token });
        eventId = synced.eventId;
        setDraft((prev) => ({ ...prev, syncedEventId: synced.eventId, slug: synced.slug }));
      } else {
        await syncLocalDraftToCloud(draft, { token });
      }
      const res = await apiRequest<{ locale: string; translations: EventTranslationRow[] }>(
        `/api/v1/invitations/${encodeURIComponent(eventId)}/translate`,
        {
          method: 'POST',
          token,
          body: { locale: localeCode, autoApprove: true },
        }
      );
      if (!res.ok || !res.data) {
        setErrorBanner(res.error?.message || 'Translation failed.');
        return;
      }
      setTranslations((prev) => [
        ...prev.filter((r) => r.locale !== localeCode),
        ...res.data!.translations,
      ]);
      setInfoBanner(`Translated into ${localeCode.toUpperCase()}. You can edit any line below.`);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Translation failed.');
    } finally {
      setTranslating(false);
    }
  };

  const handleSaveManualTranslation = async (row: EventTranslationRow, editedText: string) => {
    if (!draft.syncedEventId || !token) return;
    const res = await apiRequest(`/api/v1/events/${encodeURIComponent(draft.syncedEventId)}/translations/${encodeURIComponent(row.id)}`, {
      method: 'PATCH',
      token,
      body: { approvedText: editedText, status: 'APPROVED' },
    });
    if (res.ok) {
      setTranslations((prev) =>
        prev.map((t) => (t.id === row.id ? { ...t, approvedText: editedText, status: 'APPROVED' } : t))
      );
    }
  };

  // Step 7: Sync + Publish Pipeline
  const executeSyncAndPublish = async (activeToken: string) => {
    setPublishing(true);
    setErrorBanner(null);
    setPublishProgress('Saving invitation to your STARVNT account...');
    try {
      const wasNewCloudInvitation = !draft.syncedEventId;
      const synced = await syncLocalDraftToCloud(draft, {
        token: activeToken,
        overwriteConfirmed: true,
        onMediaProgress: (uploaded, total) => {
          setPublishProgress(`Uploading media (${uploaded}/${total})...`);
        },
      });

      if (wasNewCloudInvitation) {
        trackInvitationCreated({
          invitation_id: synced.eventId,
          event_category: draft.categoryKey,
          theme_key: draft.themeKey,
          locale: draft.enabledLocales[0] || 'en',
          builder_mode: 'guided_wizard',
        });
      }

      setDraft((prev) => ({ ...prev, syncedEventId: synced.eventId, slug: synced.slug }));
      setLocalMedia(await listLocalMediaBlobs(draft.clientDraftId));

      // If Password Protected visibility selected and password entered, set password before publishing
      if (draft.visibility === 'PASSWORD_PROTECTED' && accessPassword.trim().length >= 4) {
        setPublishProgress('Securing guest access password...');
        await apiRequest(`/api/v1/events/${encodeURIComponent(synced.eventId)}`, {
          method: 'PATCH',
          token: activeToken,
          body: { visibility: 'PASSWORD_PROTECTED', accessPassword: accessPassword.trim() },
        });
      }

      setPublishProgress('Publishing live invitation...');
      const pubRes = await apiRequest<{
        id: string;
        slug: string;
        canonicalUrl: string;
      }>(`/api/v1/invitations/${encodeURIComponent(synced.eventId)}/publish`, {
        method: 'POST',
        token: activeToken,
        body: {},
      });

      if (!pubRes.ok || !pubRes.data) {
        setErrorBanner(pubRes.error?.message || 'Could not publish invitation. Please check required fields.');
        setSyncStatus('sync_failed');
        return;
      }

      setSyncStatus('synced');
      trackInvitationPublished({
        invitation_id: pubRes.data.id,
        event_category: draft.categoryKey,
        theme_key: draft.themeKey,
        locale: draft.enabledLocales[0] || 'en',
        visibility: draft.visibility,
      });
      setPublishedShare({
        eventId: pubRes.data.id,
        slug: pubRes.data.slug,
        canonicalUrl: pubRes.data.canonicalUrl,
      });
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Publishing failed. Please try again.');
      setSyncStatus('sync_failed');
    } finally {
      setPublishing(false);
      setPublishProgress('');
    }
  };

  const handlePublishClick = async () => {
    setErrorBanner(null);
    if (!readiness.ready) {
      setErrorBanner(readiness.blockers[0]);
      return;
    }
    if (draft.visibility === 'PASSWORD_PROTECTED' && accessPassword.trim().length < 4) {
      setErrorBanner('Enter a guest password (at least 4 characters) for Password-Protected visibility.');
      return;
    }
    if (!user || !token) {
      setAuthModalOpen(true);
      return;
    }
    await executeSyncAndPublish(token);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (authMode === 'register' && !guardianConfirmed) {
      setAuthError('Please confirm you are 18+ or publishing with parent/guardian permission.');
      return;
    }
    setAuthBusy(true);
    try {
      const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body =
        authMode === 'register'
          ? { name: authName.trim(), email: authEmail.trim(), password: authPassword }
          : { email: authEmail.trim(), password: authPassword };
      const res = await apiRequest<{ user: AuthUser; token: string }>(endpoint, { method: 'POST', body });
      if (!res.ok || !res.data) {
        setAuthError(res.error?.message || 'Authentication failed.');
        return;
      }
      if (authMode === 'register') {
        trackRegistration({ method: 'email_password', account_role: res.data.user.role, source: 'wizard_inline_modal' });
      } else {
        trackLogin({ method: 'email_password', account_role: res.data.user.role, source: 'wizard_inline_modal' });
      }
      onAuthenticated(res.data.user, res.data.token);
      setAuthModalOpen(false);
      if (draft.step === 7) {
        await executeSyncAndPublish(res.data.token);
      } else {
        setInfoBanner('Signed in! Syncing your draft now...');
        const wasNew = !draft.syncedEventId;
        const synced = await syncLocalDraftToCloud(draft, { token: res.data.token });
        if (wasNew) {
          trackInvitationCreated({
            invitation_id: synced.eventId,
            event_category: draft.categoryKey,
            theme_key: draft.themeKey,
            locale: draft.enabledLocales[0] || 'en',
            builder_mode: 'guided_wizard',
          });
        }
        setDraft((prev) => ({ ...prev, syncedEventId: synced.eventId, slug: synced.slug }));
        setSyncStatus('synced');
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleDeleteCurrentLocalDraft = async () => {
    await deleteLocalDraft(draft.clientDraftId);
    const fresh = createEmptyLocalDraft();
    setDraft(fresh);
    setLocalMedia([]);
    setCloudMedia([]);
    setInfoBanner('Local draft cleared from this device.');
  };

  // Resolve primary cover URL for Step 6 Preview & Share Card
  const previewCoverUrl = useMemo(() => {
    const cloudCover = cloudMedia.find((m) => m.category === 'COVER' && m.mimeType.startsWith('image/')) || cloudMedia.find((m) => m.mimeType.startsWith('image/'));
    if (cloudCover) return cloudCover.url;
    const localCover = localMedia.find((m) => m.category === 'COVER' && m.mimeType.startsWith('image/')) || localMedia.find((m) => m.mimeType.startsWith('image/'));
    if (localCover) return localMediaUrls[localCover.id] || null;
    return null;
  }, [cloudMedia, localMedia, localMediaUrls]);

  const previewTokens = currentTheme?.tokens || {
    bg: '#FAF6EE',
    surface: '#FFFFFF',
    primary: '#7A1C2E',
    secondary: '#9E343F',
    accent: '#C6A64F',
    ink: '#181512',
    muted: '#645A4F',
    border: '#E5D3B3',
    fontDisplay: "'Cormorant Garamond', Georgia, serif",
    fontBody: "'Plus Jakarta Sans', sans-serif",
    radius: '14px',
  };

  const statusLabel =
    syncStatus === 'saving'
      ? 'Saving...'
      : syncStatus === 'offline'
        ? 'Offline — Saved on device'
        : syncStatus === 'sync_failed'
          ? 'Sync needs retry'
          : syncStatus === 'synced'
            ? 'Saved to account'
            : 'Saved on this device';

  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#181512] pb-24">
      {/* Top Progress Header */}
      <div className="bg-white border-b border-[#E6DCCB]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-bold text-[#8E6F2B]">
                STEP {draft.step} OF 7
              </span>
              <span className="text-sm font-semibold text-[#181512]">
                {STEPS[draft.step - 1]?.label}
              </span>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[#5E564D]">
                {syncStatus === 'offline' ? (
                  <CloudOff className="w-3.5 h-3.5 text-[#B45309]" />
                ) : (
                  <Cloud className="w-3.5 h-3.5 text-[#8E6F2B]" />
                )}
                <span>{statusLabel}</span>
              </span>

              {undoStack.length > 0 && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="min-h-[34px] px-2.5 py-1 rounded-lg border border-[#E2D8C7] text-[#3D362F] hover:border-[#8E6F2B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Undo</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenAuraAi}
                className="min-h-[34px] px-3 py-1 rounded-lg bg-[#FAF6EE] border border-[#DFD2BC] text-[#7A5B1A] font-semibold inline-flex items-center gap-1 hover:border-[#8E6F2B] cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Use Aura+ Voice</span>
              </button>
            </div>
          </div>

          {/* Interactive 7-step progress bar */}
          <div className="grid grid-cols-7 gap-1.5">
            {STEPS.map((s) => {
              const active = draft.step === s.id;
              const done = draft.step > s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => updateDraft((p) => ({ ...p, step: s.id }), false)}
                  className="text-left group cursor-pointer focus:outline-none"
                >
                  <div
                    className={`h-1.5 rounded-full transition ${
                      active ? 'bg-[#0A0A0F]' : done ? 'bg-[#C6A64F]' : 'bg-[#E6DCCB]'
                    }`}
                  />
                  <div
                    className={`mt-1.5 text-[11px] font-medium truncate ${
                      active ? 'text-[#181512] font-semibold' : 'text-[#7A6F62] group-hover:text-[#181512]'
                    }`}
                  >
                    {s.label}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Step Body */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 space-y-5">
        {errorBanner && (
          <div className="rounded-xl border border-[#F2B8B5] bg-[#FDF2F2] px-4 py-3 text-sm text-[#8C1D18] flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorBanner}</span>
            </div>
            <button type="button" onClick={() => setErrorBanner(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {infoBanner && (
          <div className="rounded-xl border border-[#D8E5D0] bg-[#F3FAF0] px-4 py-3 text-sm text-[#1E5631] flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoBanner}</span>
            </div>
            <button type="button" onClick={() => setInfoBanner(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ==================== STEP 1: EVENT TYPE ==================== */}
        {draft.step === 1 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512]">
                  What are you celebrating?
                </h1>
                <p className="text-sm text-[#61594F] mt-1">
                  Choose the event type that fits best. You can customize every detail next.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 text-[#857A6D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder="Search event type..."
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {filteredCategories.map((cat) => {
                const selected = draft.categoryKey === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => {
                      const matchingTheme =
                        themes.find((t) => t.family === cat.defaultThemeFamily)?.key || draft.themeKey;
                      updateDraft((p) => ({
                        ...p,
                        categoryKey: cat.key,
                        themeKey: matchingTheme,
                        visibility: 'UNLISTED',
                      }));
                    }}
                    className={`text-left rounded-xl border p-4 transition min-h-[86px] flex flex-col justify-between cursor-pointer ${
                      selected
                        ? 'border-[#0A0A0F] bg-[#FAF6EE] ring-2 ring-[#C6A64F]/50'
                        : 'border-[#E6DCCB] bg-white hover:border-[#8E6F2B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-[#181512]">{cat.label}</span>
                      {selected && <Check className="w-4 h-4 text-[#8E6F2B] shrink-0" />}
                    </div>
                    <span className="text-xs text-[#6B6258] line-clamp-2 mt-1">{cat.description}</span>
                  </button>
                );
              })}
            </div>

            {currentCategory?.childPrivacyNote && (
              <div className="rounded-xl bg-[#FAF6EE] border border-[#DFD2BC] p-4 flex items-start gap-3 text-xs text-[#554D44]">
                <ShieldCheck className="w-4 h-4 text-[#8E6F2B] shrink-0 mt-0.5" />
                <div>
                  <strong>Family & Child Privacy Default:</strong> We automatically set this invitation to{' '}
                  <strong>Link Only (Unlisted)</strong> so search engines do not index children&apos;s names, photos, or home addresses.
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== STEP 2: EVENT DETAILS (ENGLISH SOURCE) ==================== */}
        {draft.step === 2 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512]">
                Tell us your event details
              </h1>
              <p className="text-sm text-[#61594F] mt-1">
                Enter your details once in simple English — you can translate into any language in Step 4.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  Invitation Title <span className="text-[#9B2C2C]">*</span>
                </label>
                <input
                  type="text"
                  value={draft.titleEn}
                  onChange={(e) => updateDraft((p) => ({ ...p, titleEn: e.target.value }))}
                  placeholder={
                    currentCategory?.key === 'wedding'
                      ? 'e.g. Wedding of Ananya & Rohan'
                      : currentCategory?.key === 'birthday'
                        ? "e.g. Aarav's 1st Birthday Celebration"
                        : 'e.g. Enter your real event title'
                  }
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  Start Date & Time <span className="text-[#9B2C2C]">*</span>
                </label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocalValue(draft.startUtc)}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      startUtc: e.target.value ? new Date(e.target.value).toISOString() : '',
                    }))
                  }
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  End Date & Time (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocalValue(draft.endUtc)}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      endUtc: e.target.value ? new Date(e.target.value).toISOString() : '',
                    }))
                  }
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>

              <div className="sm:col-span-2 flex items-center gap-3 pt-1">
                <input
                  id="is-virtual"
                  type="checkbox"
                  checked={draft.isVirtual}
                  onChange={(e) => updateDraft((p) => ({ ...p, isVirtual: e.target.checked }))}
                  className="w-4 h-4 accent-[#0A0A0F]"
                />
                <label htmlFor="is-virtual" className="text-sm font-medium text-[#3B342D]">
                  This is an Online / Virtual event (no physical venue address)
                </label>
              </div>

              {!draft.isVirtual && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                      Venue Name <span className="text-[#9B2C2C]">*</span>
                    </label>
                    <input
                      type="text"
                      value={draft.venueName}
                      onChange={(e) => updateDraft((p) => ({ ...p, venueName: e.target.value }))}
                      placeholder="e.g. Banquet Hall, Hotel, or Home"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                      Google Maps Link (Optional)
                    </label>
                    <input
                      type="url"
                      value={draft.venueMapsUrl}
                      onChange={(e) => updateDraft((p) => ({ ...p, venueMapsUrl: e.target.value }))}
                      placeholder="https://maps.google.com/..."
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                      Venue Address & City
                    </label>
                    <input
                      type="text"
                      value={draft.venueAddress}
                      onChange={(e) => updateDraft((p) => ({ ...p, venueAddress: e.target.value }))}
                      placeholder="Full street address so guests can navigate easily"
                      className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  Hosted By (Optional)
                </label>
                <input
                  type="text"
                  value={draft.hostNameEn}
                  onChange={(e) => updateDraft((p) => ({ ...p, hostNameEn: e.target.value }))}
                  placeholder="Family, host, or organization name"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  Short Subtitle (Optional)
                </label>
                <input
                  type="text"
                  value={draft.subtitleEn}
                  onChange={(e) => updateDraft((p) => ({ ...p, subtitleEn: e.target.value }))}
                  placeholder="e.g. Join us for an evening of joy and dinner"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                  Invitation Message (Optional)
                </label>
                <textarea
                  rows={3}
                  value={draft.welcomeMessageEn}
                  onChange={(e) => updateDraft((p) => ({ ...p, welcomeMessageEn: e.target.value }))}
                  placeholder="Write a warm personal note for your guests..."
                  className="w-full px-4 py-2.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>
            </div>

            {/* Category-Specific Key Highlights (only first 4 simple fields to avoid overwhelm) */}
            {currentCategory && currentCategory.fields.length > 0 && (
              <div className="pt-5 border-t border-[#EFE7D8] space-y-3">
                <h2 className="text-sm font-semibold text-[#181512]">
                  {currentCategory.label} Highlights (Optional)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {currentCategory.fields.slice(0, 4).map((f) => (
                    <div key={f.key} className={f.type === 'textarea' ? 'sm:col-span-2' : ''}>
                      <label className="block text-xs font-semibold text-[#5E564D] mb-1">
                        {f.label}
                      </label>
                      {f.type === 'textarea' ? (
                        <textarea
                          rows={2}
                          value={draft.categoryData[f.key] || ''}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              categoryData: { ...p.categoryData, [f.key]: e.target.value },
                            }))
                          }
                          placeholder={f.placeholder || ''}
                          className="w-full px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                        />
                      ) : (
                        <input
                          type="text"
                          value={draft.categoryData[f.key] || ''}
                          onChange={(e) =>
                            updateDraft((p) => ({
                              ...p,
                              categoryData: { ...p.categoryData, [f.key]: e.target.value },
                            }))
                          }
                          placeholder={f.placeholder || ''}
                          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Simple Schedule / Ceremonies List */}
            <div className="pt-5 border-t border-[#EFE7D8] space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[#181512]">
                    Event Schedule / Ceremonies (Optional)
                  </h2>
                  <p className="text-xs text-[#6B6258]">
                    Add multiple ceremonies, cake cutting, reception, or keynote sessions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((p) => ({
                      ...p,
                      scheduleItems: [
                        ...p.scheduleItems,
                        {
                          id: `s_${Date.now().toString(36)}`,
                          titleEn: '',
                          descriptionEn: '',
                          startUtc: p.startUtc || null,
                          endUtc: null,
                          venueName: p.venueName,
                          dressCodeEn: '',
                        },
                      ],
                    }))
                  }
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg border border-[#D8CCB7] bg-[#FAF6EE] text-xs font-semibold inline-flex items-center gap-1 hover:border-[#8E6F2B] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Schedule Item</span>
                </button>
              </div>

              {draft.scheduleItems.map((item, idx) => (
                <div key={item.id} className="rounded-xl border border-[#E6DCCB] bg-[#FAF6EE] p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={item.titleEn}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        scheduleItems: p.scheduleItems.map((s, i) =>
                          i === idx ? { ...s, titleEn: e.target.value } : s
                        ),
                      }))
                    }
                    placeholder="e.g. Reception, Dinner, Cake Cutting"
                    className="min-h-[40px] px-3 rounded-lg border border-[#DED3BF] bg-white text-sm"
                  />
                  <input
                    type="datetime-local"
                    value={toDatetimeLocalValue(item.startUtc)}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        scheduleItems: p.scheduleItems.map((s, i) =>
                          i === idx ? { ...s, startUtc: e.target.value ? new Date(e.target.value).toISOString() : null } : s
                        ),
                      }))
                    }
                    className="min-h-[40px] px-3 rounded-lg border border-[#DED3BF] bg-white text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item.venueName}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          scheduleItems: p.scheduleItems.map((s, i) =>
                            i === idx ? { ...s, venueName: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder="Hall / Venue"
                      className="flex-1 min-h-[40px] px-3 rounded-lg border border-[#DED3BF] bg-white text-sm"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          scheduleItems: p.scheduleItems.filter((_, i) => i !== idx),
                        }))
                      }
                      aria-label="Remove schedule item"
                      className="min-h-[40px] min-w-[40px] rounded-lg border border-[#E6DCCB] bg-white text-[#9B2C2C] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Host Contact Phone */}
            <div className="pt-5 border-t border-[#EFE7D8] grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#5E564D] mb-1">
                  Host Contact Phone (Optional — include country code)
                </label>
                <input
                  type="tel"
                  value={draft.contactPhoneE164}
                  onChange={(e) => updateDraft((p) => ({ ...p, contactPhoneE164: e.target.value }))}
                  placeholder="+919876543210"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                />
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-xs text-[#554D44] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.contactPhoneApproved}
                    onChange={(e) => updateDraft((p) => ({ ...p, contactPhoneApproved: e.target.checked }))}
                    className="w-4 h-4 accent-[#0A0A0F]"
                  />
                  <span>Show this contact phone number on the live invitation</span>
                </label>
              </div>
            </div>
          </section>
        )}

        {/* ==================== STEP 3: UPLOAD REAL PHOTOS & VIDEOS (OPTIONAL) ==================== */}
        {draft.step === 3 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512]">
                Add your real photos & memories
              </h1>
              <p className="text-sm text-[#61594F] mt-1">
                Optional — skip if you prefer a clean typography-only invitation. Photos are automatically optimized for fast WhatsApp loading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <label className="rounded-xl border-2 border-dashed border-[#D8CCB7] bg-[#FAF6EE] p-5 text-center hover:border-[#8E6F2B] transition cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[132px]">
                <ImagePlus className="w-6 h-6 text-[#8E6F2B]" />
                <span className="text-sm font-semibold text-[#181512]">Cover Photo</span>
                <span className="text-xs text-[#6B6258]">Main hero image (JPG, PNG, WebP)</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleMediaFilesSelected(e.target.files, 'COVER')}
                />
              </label>

              <label className="rounded-xl border-2 border-dashed border-[#D8CCB7] bg-[#FAF6EE] p-5 text-center hover:border-[#8E6F2B] transition cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[132px]">
                <Upload className="w-6 h-6 text-[#8E6F2B]" />
                <span className="text-sm font-semibold text-[#181512]">Gallery Photos / Video</span>
                <span className="text-xs text-[#6B6258]">Multiple photos or short MP4 clip</span>
                <input
                  type="file"
                  accept="image/*,video/mp4,video/webm"
                  multiple
                  className="hidden"
                  onChange={(e) => handleMediaFilesSelected(e.target.files, 'GALLERY')}
                />
              </label>

              <label className="rounded-xl border-2 border-dashed border-[#D8CCB7] bg-[#FAF6EE] p-5 text-center hover:border-[#8E6F2B] transition cursor-pointer flex flex-col items-center justify-center gap-2 min-h-[132px]">
                <Music className="w-6 h-6 text-[#8E6F2B]" />
                <span className="text-sm font-semibold text-[#181512]">Background Music</span>
                <span className="text-xs text-[#6B6258]">Optional MP3/WAV (tap-to-play only)</span>
                <input
                  type="file"
                  accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav"
                  className="hidden"
                  onChange={(e) => handleMediaFilesSelected(e.target.files, 'AUDIO')}
                />
              </label>
            </div>

            {uploadingMedia && (
              <div className="text-xs font-medium text-[#8E6F2B]">Optimizing and saving media...</div>
            )}

            {/* Local Queued Media List */}
            {localMedia.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#181512]">
                  Saved on This Device ({localMedia.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {localMedia.map((m, idx) => (
                    <div key={m.id} className="rounded-xl border border-[#E6DCCB] bg-[#FAF6EE] p-3 flex gap-3">
                      <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#EAE2D3] shrink-0 flex items-center justify-center">
                        {m.mimeType.startsWith('image/') && localMediaUrls[m.id] ? (
                          <img
                            src={localMediaUrls[m.id]}
                            alt={m.captionEn || m.fileName}
                            className="w-full h-full object-cover"
                            style={{ objectPosition: `${m.focalX}% ${m.focalY}%` }}
                          />
                        ) : (
                          <Music className="w-6 h-6 text-[#8E6F2B]" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                            {m.category}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveLocalMedia(idx, -1)}
                              disabled={idx === 0}
                              className="px-1.5 py-0.5 text-xs rounded border border-[#DED3BF] bg-white disabled:opacity-30 cursor-pointer"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveLocalMedia(idx, 1)}
                              disabled={idx === localMedia.length - 1}
                              className="px-1.5 py-0.5 text-xs rounded border border-[#DED3BF] bg-white disabled:opacity-30 cursor-pointer"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveLocalMedia(m.id)}
                              className="p-1 text-[#9B2C2C] hover:bg-[#FDF2F2] rounded cursor-pointer"
                              aria-label="Remove media"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={m.captionEn}
                          onChange={async (e) => {
                            const captionEn = e.target.value;
                            setLocalMedia((prev) =>
                              prev.map((x) => (x.id === m.id ? { ...x, captionEn } : x))
                            );
                            await updateLocalMediaBlobMeta(m.id, { captionEn });
                          }}
                          placeholder="Add a caption (optional)"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#DED3BF] bg-white text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cloud Uploaded Media List */}
            {cloudMedia.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-sm font-semibold text-[#181512]">
                  Uploaded to Invitation ({cloudMedia.length})
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {cloudMedia.map((m) => (
                    <div key={m.id} className="rounded-xl border border-[#E6DCCB] bg-[#FAF6EE] overflow-hidden">
                      <div className="h-28 bg-[#EAE2D3] flex items-center justify-center overflow-hidden">
                        {m.mimeType.startsWith('image/') ? (
                          <img src={m.url} alt={m.captionEn || m.originalName} className="w-full h-full object-cover" />
                        ) : (
                          <Music className="w-7 h-7 text-[#8E6F2B]" />
                        )}
                      </div>
                      <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium">{m.category}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveCloudMedia(m.id)}
                          className="text-[#9B2C2C] cursor-pointer"
                          aria-label="Delete uploaded media"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* ==================== STEP 4: CHOOSE INVITATION LANGUAGE ==================== */}
        {draft.step === 4 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                <Globe2 className="w-4 h-4" />
                <span>28 Indian & Global Languages</span>
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512] mt-1">
                Choose your invitation language
              </h1>
              <p className="text-sm text-[#61594F] mt-1">
                Guests can switch languages effortlessly. Dates, times, and map links always stay accurate.
              </p>
            </div>

            {/* Popular Languages Quick Pick */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {locales
                .filter((l) => POPULAR_LOCALE_CODES.includes(l.code))
                .map((loc) => {
                  const enabled = draft.enabledLocales.includes(loc.code);
                  const isDefault = draft.defaultLocale === loc.code;
                  return (
                    <button
                      key={loc.code}
                      type="button"
                      onClick={() => toggleLocale(loc.code)}
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                        enabled
                          ? 'border-[#0A0A0F] bg-[#FAF6EE] ring-1 ring-[#C6A64F]'
                          : 'border-[#E6DCCB] bg-white hover:border-[#8E6F2B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-sm text-[#181512]">{loc.nativeName}</span>
                        {enabled && <Check className="w-4 h-4 text-[#8E6F2B]" />}
                      </div>
                      <div className="text-xs text-[#6B6258] mt-0.5">
                        {loc.nameEn}
                        {isDefault ? ' · Primary' : ''}
                      </div>
                    </button>
                  );
                })}
            </div>

            {/* More Global Languages Selector */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2">
              <label className="text-xs font-semibold text-[#5E564D]">Add another language:</label>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) toggleLocale(e.target.value);
                }}
                className="min-h-[42px] px-3.5 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
              >
                <option value="">Browse all {locales.length} languages...</option>
                {locales.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nameEn} ({l.nativeName})
                  </option>
                ))}
              </select>

              {draft.enabledLocales.length > 1 && (
                <div className="flex items-center gap-2 sm:ml-auto">
                  <label className="text-xs font-semibold text-[#5E564D]">Primary language:</label>
                  <select
                    value={draft.defaultLocale}
                    onChange={(e) => updateDraft((p) => ({ ...p, defaultLocale: e.target.value }))}
                    className="min-h-[42px] px-3 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm font-medium"
                  >
                    {draft.enabledLocales.map((lc) => {
                      const def = locales.find((l) => l.code === lc);
                      return (
                        <option key={lc} value={lc}>
                          {def ? `${def.nameEn} (${def.nativeName})` : lc}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
            </div>

            {/* Side-by-Side AI Translation Panel for selected non-English languages */}
            {draft.enabledLocales.some((c) => c !== 'en') && (
              <div className="rounded-xl border border-[#E6DCCB] bg-[#FAF6EE] p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#181512] flex items-center gap-1.5">
                      <Languages className="w-4 h-4 text-[#8E6F2B]" />
                      <span>Translate & Edit Text</span>
                    </div>
                    <p className="text-xs text-[#6B6258] mt-0.5">
                      {aiConfigured
                        ? 'Aura+ AI translates your English text while keeping dates, times, and names accurate.'
                        : 'Configure GEMINI_API_KEY for 1-click AI translation, or edit translations anytime in Advanced Studio.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {draft.enabledLocales
                      .filter((c) => c !== 'en')
                      .map((lc) => (
                        <button
                          key={lc}
                          type="button"
                          disabled={translating}
                          onClick={() => {
                            setActiveTrLocale(lc);
                            handleTranslateNow(lc);
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-lg bg-[#0A0A0F] text-[#FAF6EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[#C6A64F]" />
                          <span>
                            {translating && activeTrLocale === lc
                              ? 'Translating...'
                              : `Translate to ${locales.find((l) => l.code === lc)?.nativeName || lc}`}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>

                {translations.filter((t) => t.locale === activeTrLocale).length > 0 && (
                  <div className="space-y-2.5 pt-2">
                    {translations
                      .filter((t) => t.locale === activeTrLocale)
                      .map((row) => (
                        <div key={row.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg bg-white border border-[#E6DCCB] p-3">
                          <div>
                            <div className="text-[11px] uppercase tracking-wider text-[#7A6F62]">{row.fieldKey} (English)</div>
                            <div className="text-xs text-[#3B342D] mt-1">{row.sourceText}</div>
                          </div>
                          <div>
                            <div className="text-[11px] uppercase tracking-wider text-[#8E6F2B]">
                              {activeTrLocale.toUpperCase()} (Editable)
                            </div>
                            <input
                              type="text"
                              defaultValue={row.approvedText || row.generatedText}
                              onBlur={(e) => handleSaveManualTranslation(row, e.target.value)}
                              className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                            />
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* ==================== STEP 5: SELECT BEAUTIFUL DESIGN ==================== */}
        {draft.step === 5 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#8E6F2B]">
                  <Palette className="w-4 h-4" />
                  <span>{sortedThemes.length} Curated Themes</span>
                </div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512] mt-1">
                  Pick a design you love
                </h1>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#4E463E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.reducedMotion}
                  onChange={(e) => updateDraft((p) => ({ ...p, reducedMotion: e.target.checked }))}
                  className="w-4 h-4 accent-[#0A0A0F]"
                />
                <span>Reduced motion (accessible gentle layout)</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {sortedThemes.map((t) => {
                const selected = draft.themeKey === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => updateDraft((p) => ({ ...p, themeKey: t.key }))}
                    className={`text-left rounded-2xl border overflow-hidden transition cursor-pointer ${
                      selected
                        ? 'border-[#0A0A0F] ring-2 ring-[#C6A64F]'
                        : 'border-[#E6DCCB] hover:border-[#8E6F2B]'
                    }`}
                  >
                    <div
                      className="p-5 text-center"
                      style={{ backgroundColor: t.tokens.bg, color: t.tokens.ink }}
                    >
                      <div
                        className="p-4"
                        style={{
                          backgroundColor: t.tokens.surface,
                          border: `1px solid ${t.tokens.border}`,
                          borderRadius: t.tokens.radius,
                        }}
                      >
                        <div className="text-[10px] uppercase tracking-[0.2em]" style={{ color: t.tokens.accent }}>
                          {t.family}
                        </div>
                        <div
                          className="text-xl font-semibold mt-1 truncate"
                          style={{ fontFamily: t.tokens.fontDisplay, color: t.tokens.primary }}
                        >
                          {draft.titleEn.trim() || t.name}
                        </div>
                      </div>
                    </div>
                    <div className="px-4 py-3 bg-white flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#181512]">{t.name}</span>
                      {selected && <Check className="w-4 h-4 text-[#8E6F2B]" />}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* ==================== STEP 6: PREVIEW & EDIT ==================== */}
        {draft.step === 6 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512]">
                  Preview your invitation
                </h1>
                <p className="text-sm text-[#61594F] mt-1">
                  This is how guests will see your invitation. Tap any quick-edit button to adjust details.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewDevice === 'mobile'
                      ? 'bg-[#0A0A0F] text-[#FAF6EE]'
                      : 'bg-[#FAF6EE] border border-[#DED3BF] text-[#4E463E]'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Mobile</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    previewDevice === 'desktop'
                      ? 'bg-[#0A0A0F] text-[#FAF6EE]'
                      : 'bg-[#FAF6EE] border border-[#DED3BF] text-[#4E463E]'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Desktop</span>
                </button>
              </div>
            </div>

            {/* Live Styled Stationery Preview Frame */}
            <div className="flex justify-center bg-[#EFE8DA] rounded-2xl p-4 sm:p-6">
              <div
                className={`w-full transition-all overflow-hidden shadow-lg ${
                  previewDevice === 'mobile' ? 'max-w-[390px] rounded-[28px] border-4 border-[#1F1D1A]' : 'max-w-2xl rounded-2xl border border-[#D8CCB7]'
                }`}
                style={{
                  backgroundColor: previewTokens.bg,
                  color: previewTokens.ink,
                  fontFamily: previewTokens.fontBody,
                }}
              >
                {previewCoverUrl && (
                  <div className="h-56 w-full overflow-hidden">
                    <img src={previewCoverUrl} alt={draft.titleEn || 'Cover'} className="w-full h-full object-cover" />
                  </div>
                )}
                <div className="p-6 sm:p-8 text-center space-y-4">
                  <div className="text-[11px] uppercase tracking-[0.22em] font-semibold" style={{ color: previewTokens.accent }}>
                    {currentCategory?.label || 'Invitation'}
                  </div>
                  <h2
                    className="text-3xl sm:text-4xl font-semibold leading-tight"
                    style={{ fontFamily: previewTokens.fontDisplay, color: previewTokens.primary }}
                  >
                    {draft.titleEn.trim() || 'Your Event Title'}
                  </h2>
                  {draft.subtitleEn.trim() && (
                    <p className="text-sm" style={{ color: previewTokens.muted }}>
                      {draft.subtitleEn}
                    </p>
                  )}

                  <div className="w-16 h-[1px] mx-auto" style={{ backgroundColor: previewTokens.accent }} />

                  {draft.startUtc && (
                    <div className="text-sm font-semibold">
                      {new Intl.DateTimeFormat('en-IN', {
                        dateStyle: 'full',
                        timeStyle: 'short',
                      }).format(new Date(draft.startUtc))}
                    </div>
                  )}

                  {!draft.isVirtual && draft.venueName.trim() && (
                    <div className="text-sm" style={{ color: previewTokens.muted }}>
                      <div className="font-semibold" style={{ color: previewTokens.ink }}>
                        {draft.venueName}
                      </div>
                      {draft.venueAddress && <div>{draft.venueAddress}</div>}
                    </div>
                  )}

                  {draft.welcomeMessageEn.trim() && (
                    <p
                      className="text-sm leading-relaxed p-4 rounded-xl text-left"
                      style={{
                        backgroundColor: previewTokens.surface,
                        border: `1px solid ${previewTokens.border}`,
                      }}
                    >
                      {draft.welcomeMessageEn}
                    </p>
                  )}

                  {draft.scheduleItems.filter((s) => s.titleEn.trim()).length > 0 && (
                    <div
                      className="text-left p-4 rounded-xl space-y-2"
                      style={{
                        backgroundColor: previewTokens.surface,
                        border: `1px solid ${previewTokens.border}`,
                      }}
                    >
                      <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: previewTokens.accent }}>
                        Schedule
                      </div>
                      {draft.scheduleItems
                        .filter((s) => s.titleEn.trim())
                        .map((s) => (
                          <div key={s.id} className="text-xs flex justify-between gap-2">
                            <span className="font-semibold">{s.titleEn}</span>
                            <span style={{ color: previewTokens.muted }}>
                              {s.startUtc ? new Date(s.startUtc).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                            </span>
                          </div>
                        ))}
                    </div>
                  )}

                  <div className="pt-2">
                    <span
                      className="inline-block px-5 py-2.5 rounded-lg text-xs font-semibold"
                      style={{ backgroundColor: previewTokens.primary, color: '#FFFFFF' }}
                    >
                      RSVP & Directions on Live Page
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Edit Shortcuts */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button type="button" onClick={() => updateDraft((p) => ({ ...p, step: 2 }), false)} className="px-3.5 py-2 rounded-lg border border-[#DED3BF] text-xs font-semibold cursor-pointer">
                Edit Details
              </button>
              <button type="button" onClick={() => updateDraft((p) => ({ ...p, step: 3 }), false)} className="px-3.5 py-2 rounded-lg border border-[#DED3BF] text-xs font-semibold cursor-pointer">
                Edit Photos
              </button>
              <button type="button" onClick={() => updateDraft((p) => ({ ...p, step: 4 }), false)} className="px-3.5 py-2 rounded-lg border border-[#DED3BF] text-xs font-semibold cursor-pointer">
                Edit Languages
              </button>
              <button type="button" onClick={() => updateDraft((p) => ({ ...p, step: 5 }), false)} className="px-3.5 py-2 rounded-lg border border-[#DED3BF] text-xs font-semibold cursor-pointer">
                Change Design
              </button>
            </div>
          </section>
        )}

        {/* ==================== STEP 7: PUBLISH & SHARE ==================== */}
        {draft.step === 7 && (
          <section className="rounded-2xl bg-white border border-[#E6DCCB] p-5 sm:p-8 space-y-6">
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#181512]">
                Ready to publish your invitation
              </h1>
              <p className="text-sm text-[#61594F] mt-1">
                Choose your link and privacy setting. You can edit or unpublish anytime.
              </p>
            </div>

            {/* Strict Readiness Checklist */}
            <div className="rounded-xl border border-[#E6DCCB] bg-[#FAF6EE] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-[#181512]">Invitation Readiness</span>
                <span className="font-mono text-sm font-bold text-[#8E6F2B]">{readiness.percent}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#E6DCCB] overflow-hidden">
                <div
                  className={`h-full transition-all ${readiness.ready ? 'bg-[#166534]' : 'bg-[#B45309]'}`}
                  style={{ width: `${readiness.percent}%` }}
                />
              </div>

              {readiness.blockers.length > 0 && (
                <ul className="space-y-1.5 text-xs text-[#9B2C2C] pt-1">
                  {readiness.blockers.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {readiness.warnings.length > 0 && (
                <ul className="space-y-1.5 text-xs text-[#92400E] pt-1">
                  {readiness.warnings.map((w, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              )}

              {readiness.ready && readiness.warnings.length === 0 && (
                <div className="text-xs text-[#166534] font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>All required details are verified and ready to go live.</span>
                </div>
              )}
            </div>

            {/* Custom /i/ Link */}
            <div>
              <label className="block text-sm font-semibold text-[#181512] mb-1.5">
                Custom Invitation Link (Optional)
              </label>
              <div className="flex items-center rounded-xl border border-[#DED3BF] bg-[#FAF6EE] overflow-hidden">
                <span className="px-3.5 py-3 text-xs font-mono text-[#6B6258] bg-[#EFE8DA] border-r border-[#DED3BF]">
                  /i/
                </span>
                <input
                  type="text"
                  value={draft.slug}
                  onChange={(e) =>
                    updateDraft((p) => ({
                      ...p,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                    }))
                  }
                  placeholder="auto-generated-from-title"
                  className="flex-1 min-h-[46px] px-3.5 py-2 bg-transparent font-mono text-sm text-[#181512] focus:outline-none"
                />
              </div>
              <p className="text-xs text-[#6B6258] mt-1">
                Changing a published link later automatically redirects old links so guests never see a broken page.
              </p>
            </div>

            {/* Privacy Controls */}
            <div className="space-y-2.5">
              <label className="block text-sm font-semibold text-[#181512]">Who can view this invitation?</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    value: 'UNLISTED' as const,
                    title: 'Link Only (Recommended)',
                    desc: 'Only guests with your link can view. Hidden from Google search.',
                  },
                  {
                    value: 'PASSWORD_PROTECTED' as const,
                    title: 'Password Protected',
                    desc: 'Guests enter a shared password before opening the invite.',
                  },
                  {
                    value: 'PUBLIC' as const,
                    title: 'Public & Discoverable',
                    desc: 'Listed in STARVNT Discover and search engines.',
                  },
                ].map((opt) => {
                  const selected = draft.visibility === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateDraft((p) => ({ ...p, visibility: opt.value }))}
                      className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                        selected
                          ? 'border-[#0A0A0F] bg-[#FAF6EE] ring-2 ring-[#C6A64F]/40'
                          : 'border-[#E6DCCB] bg-white hover:border-[#8E6F2B]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-[#181512]">{opt.title}</div>
                      <div className="text-xs text-[#6B6258] mt-1">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              {draft.visibility === 'PASSWORD_PROTECTED' && (
                <div className="pt-2">
                  <label className="block text-xs font-semibold text-[#5E564D] mb-1">
                    Guest Access Password (min 4 characters)
                  </label>
                  <input
                    type="text"
                    value={accessPassword}
                    onChange={(e) => setAccessPassword(e.target.value)}
                    placeholder="Enter password to share with guests"
                    className="w-full sm:w-80 min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-[#FAF6EE] text-sm"
                  />
                </div>
              )}
            </div>

            {/* Publish CTA */}
            <div className="pt-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#EFE7D8]">
              <button
                type="button"
                onClick={handleDeleteCurrentLocalDraft}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-[#E6DCCB] text-xs font-semibold text-[#7A3535] hover:bg-[#FDF2F2] cursor-pointer"
              >
                Delete Local Draft
              </button>

              <button
                type="button"
                disabled={publishing || !readiness.ready}
                onClick={handlePublishClick}
                className="min-h-[52px] px-8 py-3 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] font-semibold text-base hover:bg-[#1E1D28] transition flex items-center justify-center gap-2 disabled:opacity-40 cursor-pointer"
              >
                {publishing ? (
                  <span>{publishProgress || 'Publishing...'}</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-[#C6A64F]" />
                    <span>{user ? 'Publish Invitation' : 'Sign In & Publish Invitation'}</span>
                  </>
                )}
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Fixed Calm Bottom Navigation Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#E6DCCB]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={draft.step === 1}
            onClick={() => updateDraft((p) => ({ ...p, step: Math.max(1, p.step - 1) }), false)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-[#DED3BF] text-sm font-semibold text-[#2E2822] disabled:opacity-35 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <div className="flex items-center gap-2">
            {(draft.step === 3 || draft.step === 4) && (
              <button
                type="button"
                onClick={() => updateDraft((p) => ({ ...p, step: p.step + 1 }), false)}
                className="min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#6B6258] hover:text-[#181512] cursor-pointer"
              >
                Skip for now
              </button>
            )}

            {draft.step < 7 ? (
              <button
                type="button"
                onClick={() => updateDraft((p) => ({ ...p, step: Math.min(7, p.step + 1) }), false)}
                className="min-h-[44px] px-6 py-2 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] text-sm font-semibold hover:bg-[#1E1D28] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>{draft.step === 5 ? 'Preview Invitation' : 'Continue'}</span>
                {draft.step === 5 ? <Eye className="w-4 h-4 text-[#C6A64F]" /> : <ArrowRight className="w-4 h-4 text-[#C6A64F]" />}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Inline Sign-In / Sign-Up Gate Modal on Publish (keeps user on exact step!) */}
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#FAF6EE] border border-[#DFD2BC] shadow-2xl overflow-hidden">
            <div className="p-5 bg-white border-b border-[#E6DCCB] flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#8E6F2B] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Save & Publish Your Invitation</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-[#181512] mt-0.5">
                  {authMode === 'register' ? 'Create Your Free Account' : 'Sign In to STARVNT'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAuthModalOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg border border-[#E6DCCB] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="p-5 space-y-4">
              <p className="text-xs text-[#61594F]">
                Your draft and photos on this device will sync automatically to your account right after signing in.
              </p>

              {authError && (
                <div className="rounded-lg bg-[#FDF2F2] border border-[#F5C6CB] px-3 py-2 text-xs text-[#9B2C2C]">
                  {authError}
                </div>
              )}

              {authMode === 'register' && (
                <div>
                  <label className="block text-xs font-semibold text-[#3B342D] mb-1">Your Full Name</label>
                  <input
                    type="text"
                    required
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-white text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#3B342D] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#3B342D] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-[#DED3BF] bg-white text-sm"
                />
              </div>

              {authMode === 'register' && (
                <label className="flex items-start gap-2.5 text-xs text-[#554D44] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={guardianConfirmed}
                    onChange={(e) => setGuardianConfirmed(e.target.checked)}
                    className="w-4 h-4 mt-0.5 accent-[#0A0A0F]"
                  />
                  <span>
                    I confirm I am 18 or older, or I am publishing this invitation with a parent or guardian&apos;s permission.
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#0A0A0F] text-[#FAF6EE] font-semibold text-sm hover:bg-[#23222E] transition disabled:opacity-50 cursor-pointer"
              >
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'register'
                    ? 'Create Account & Continue'
                    : 'Sign In & Continue'}
              </button>

              <div className="text-center text-xs text-[#61594F]">
                {authMode === 'register' ? (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login');
                        setAuthError(null);
                      }}
                      className="font-semibold text-[#8E6F2B] hover:underline cursor-pointer"
                    >
                      Sign In
                    </button>
                  </>
                ) : (
                  <>
                    New to STARVNT?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('register');
                        setAuthError(null);
                      }}
                      className="font-semibold text-[#8E6F2B] hover:underline cursor-pointer"
                    >
                      Create Free Account
                    </button>
                  </>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Post-Publish Share & Export Dialog */}
      {publishedShare && (
        <InviteShareDialog
          open={Boolean(publishedShare)}
          eventId={publishedShare.eventId}
          slug={publishedShare.slug}
          title={draft.titleEn || 'Your Invitation'}
          subtitle={draft.subtitleEn}
          startUtc={draft.startUtc || null}
          venueName={draft.venueName}
          venueAddress={draft.venueAddress}
          canonicalUrl={publishedShare.canonicalUrl}
          enabledLocales={draft.enabledLocales}
          theme={currentTheme}
          coverUrl={previewCoverUrl}
          token={token}
          onClose={() => setPublishedShare(null)}
          onManageGuests={() => {
            setPublishedShare(null);
            onOpenMyInvitations();
          }}
        />
      )}
    </div>
  );
};
