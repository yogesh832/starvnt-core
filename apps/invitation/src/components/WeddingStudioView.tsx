import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookHeart,
  Calendar,
  Check,
  Copy,
  Download,
  ExternalLink,
  EyeOff,
  FileText,
  Globe2,
  Image as ImageIcon,
  Monitor,
  Palette,
  Plus,
  QrCode,
  Redo2,
  RefreshCw,
  Save,
  Settings,
  Smartphone,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  apiFetchHtml,
  apiRequest,
  toDatetimeLocalValue,
  type AuthUser,
  type CeremonyPreset,
  type PublishReadiness,
  type StudioMetrics,
  type StudioWorkspacePayload,
  type WeddingThemeItem,
  type WeddingWorkspace,
} from '../lib/api';
import { StudioMediaTab, StudioRsvpAndModerationTab } from './StudioMediaAndRsvpTabs';

interface WeddingStudioViewProps {
  user: AuthUser;
  token: string | null;
  onUserUpdated: (user: AuthUser) => void;
  onAccountDeleted: () => void;
}

interface WeddingFormDraft {
  slug: string;
  themeId: string;
  defaultLanguage: 'bn' | 'en';
  allowEnglishToggle: boolean;
  visibility: 'PUBLIC' | 'PASSWORD_PROTECTED' | 'PRIVATE';
  brideNameBn: string;
  brideNameEn: string;
  brideParentsBn: string;
  brideParentsEn: string;
  brideBioBn: string;
  brideBioEn: string;
  groomNameBn: string;
  groomNameEn: string;
  groomParentsBn: string;
  groomParentsEn: string;
  groomBioBn: string;
  groomBioEn: string;
  familyInfoBn: string;
  familyInfoEn: string;
  invitationMessageBn: string;
  invitationMessageEn: string;
  blessingsVerseBn: string;
  blessingsVerseEn: string;
  thankYouMessageBn: string;
  thankYouMessageEn: string;
  weddingDateLocal: string;
  weddingEndLocal: string;
  displayTimezone: string;
  lagnaTextBn: string;
  lagnaTextEn: string;
  venueNameBn: string;
  venueNameEn: string;
  venueAddressBn: string;
  venueAddressEn: string;
  venueMapsUrl: string;
  receptionDetailsBn: string;
  receptionDetailsEn: string;
  familyContactLabelBn: string;
  familyContactLabelEn: string;
  familyPhoneE164: string;
  familyPhoneApproved: boolean;
  whatsappRsvpEnabled: boolean;
  allowGuestUploads: boolean;
  allowBlessings: boolean;
}

function weddingToDraft(w: WeddingWorkspace): WeddingFormDraft {
  return {
    slug: w.slug,
    themeId: w.themeId,
    defaultLanguage: w.defaultLanguage,
    allowEnglishToggle: w.allowEnglishToggle,
    visibility: w.visibility,
    brideNameBn: w.brideNameBn || '',
    brideNameEn: w.brideNameEn || '',
    brideParentsBn: w.brideParentsBn || '',
    brideParentsEn: w.brideParentsEn || '',
    brideBioBn: w.brideBioBn || '',
    brideBioEn: w.brideBioEn || '',
    groomNameBn: w.groomNameBn || '',
    groomNameEn: w.groomNameEn || '',
    groomParentsBn: w.groomParentsBn || '',
    groomParentsEn: w.groomParentsEn || '',
    groomBioBn: w.groomBioBn || '',
    groomBioEn: w.groomBioEn || '',
    familyInfoBn: w.familyInfoBn || '',
    familyInfoEn: w.familyInfoEn || '',
    invitationMessageBn: w.invitationMessageBn || '',
    invitationMessageEn: w.invitationMessageEn || '',
    blessingsVerseBn: w.blessingsVerseBn || '',
    blessingsVerseEn: w.blessingsVerseEn || '',
    thankYouMessageBn: w.thankYouMessageBn || '',
    thankYouMessageEn: w.thankYouMessageEn || '',
    weddingDateLocal: toDatetimeLocalValue(w.weddingDateUtc),
    weddingEndLocal: toDatetimeLocalValue(w.weddingEndUtc),
    displayTimezone: w.displayTimezone || 'Asia/Kolkata',
    lagnaTextBn: w.lagnaTextBn || '',
    lagnaTextEn: w.lagnaTextEn || '',
    venueNameBn: w.venueNameBn || '',
    venueNameEn: w.venueNameEn || '',
    venueAddressBn: w.venueAddressBn || '',
    venueAddressEn: w.venueAddressEn || '',
    venueMapsUrl: w.venueMapsUrl || '',
    receptionDetailsBn: w.receptionDetailsBn || '',
    receptionDetailsEn: w.receptionDetailsEn || '',
    familyContactLabelBn: w.familyContactLabelBn || '',
    familyContactLabelEn: w.familyContactLabelEn || '',
    familyPhoneE164: w.familyPhoneE164 || '',
    familyPhoneApproved: w.familyPhoneApproved,
    whatsappRsvpEnabled: w.whatsappRsvpEnabled,
    allowGuestUploads: w.allowGuestUploads,
    allowBlessings: w.allowBlessings,
  };
}

function draftToApiPayload(d: WeddingFormDraft) {
  return {
    slug: d.slug.trim().toLowerCase(),
    themeId: d.themeId,
    defaultLanguage: d.defaultLanguage,
    allowEnglishToggle: d.allowEnglishToggle,
    visibility: d.visibility,
    brideNameBn: d.brideNameBn,
    brideNameEn: d.brideNameEn,
    brideParentsBn: d.brideParentsBn,
    brideParentsEn: d.brideParentsEn,
    brideBioBn: d.brideBioBn,
    brideBioEn: d.brideBioEn,
    groomNameBn: d.groomNameBn,
    groomNameEn: d.groomNameEn,
    groomParentsBn: d.groomParentsBn,
    groomParentsEn: d.groomParentsEn,
    groomBioBn: d.groomBioBn,
    groomBioEn: d.groomBioEn,
    familyInfoBn: d.familyInfoBn,
    familyInfoEn: d.familyInfoEn,
    invitationMessageBn: d.invitationMessageBn,
    invitationMessageEn: d.invitationMessageEn,
    blessingsVerseBn: d.blessingsVerseBn,
    blessingsVerseEn: d.blessingsVerseEn,
    thankYouMessageBn: d.thankYouMessageBn,
    thankYouMessageEn: d.thankYouMessageEn,
    weddingDateUtc: d.weddingDateLocal ? new Date(d.weddingDateLocal).toISOString() : null,
    weddingEndUtc: d.weddingEndLocal ? new Date(d.weddingEndLocal).toISOString() : null,
    displayTimezone: d.displayTimezone,
    lagnaTextBn: d.lagnaTextBn,
    lagnaTextEn: d.lagnaTextEn,
    venueNameBn: d.venueNameBn,
    venueNameEn: d.venueNameEn,
    venueAddressBn: d.venueAddressBn,
    venueAddressEn: d.venueAddressEn,
    venueMapsUrl: d.venueMapsUrl,
    receptionDetailsBn: d.receptionDetailsBn,
    receptionDetailsEn: d.receptionDetailsEn,
    familyContactLabelBn: d.familyContactLabelBn,
    familyContactLabelEn: d.familyContactLabelEn,
    familyPhoneE164: d.familyPhoneE164.trim() || null,
    familyPhoneApproved: d.familyPhoneApproved,
    whatsappRsvpEnabled: d.whatsappRsvpEnabled,
    allowGuestUploads: d.allowGuestUploads,
    allowBlessings: d.allowBlessings,
  };
}

type StudioTab = 'details' | 'themes' | 'media' | 'ceremonies' | 'story' | 'publish' | 'rsvps' | 'account';

export function WeddingStudioView({ user, token, onUserUpdated, onAccountDeleted }: WeddingStudioViewProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('details');
  const [workspace, setWorkspace] = useState<WeddingWorkspace | null>(null);
  const [readiness, setReadiness] = useState<PublishReadiness | null>(null);
  const [metrics, setMetrics] = useState<StudioMetrics | null>(null);
  const [liveUrl, setLiveUrl] = useState('');
  const [themes, setThemes] = useState<WeddingThemeItem[]>([]);
  const [ceremonyPresets, setCeremonyPresets] = useState<CeremonyPreset[]>([]);

  const [draft, setDraft] = useState<WeddingFormDraft | null>(null);
  const [undoStack, setUndoStack] = useState<WeddingFormDraft[]>([]);
  const [redoStack, setRedoStack] = useState<WeddingFormDraft[]>([]);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const [previewNonce, setPreviewNonce] = useState(1);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!workspace?.id) return;
    let cancelled = false;
    setPreviewError(null);
    void apiFetchHtml(`/api/studio/wedding/preview-html?v=${previewNonce}`, token).then((res) => {
      if (cancelled) return;
      if (res.ok && res.html) {
        setPreviewHtml(res.html);
        setPreviewError(null);
      } else {
        setPreviewError(res.error || 'Unable to load preview.');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [workspace?.id, previewNonce, token]);

  // Ceremony composer
  const [cerType, setCerType] = useState('SHUBHO_BIBAHO');
  const [cerTitleBn, setCerTitleBn] = useState('');
  const [cerTitleEn, setCerTitleEn] = useState('');
  const [cerDateLocal, setCerDateLocal] = useState('');
  const [cerVenueBn, setCerVenueBn] = useState('');
  const [cerVenueEn, setCerVenueEn] = useState('');
  const [cerDressBn, setCerDressBn] = useState('');
  const [cerDressEn, setCerDressEn] = useState('');
  const [cerMapsUrl, setCerMapsUrl] = useState('');

  // Love Story composer
  const [storyTitleBn, setStoryTitleBn] = useState('');
  const [storyTitleEn, setStoryTitleEn] = useState('');
  const [storyDateBn, setStoryDateBn] = useState('');
  const [storyDateEn, setStoryDateEn] = useState('');
  const [storyBodyBn, setStoryBodyBn] = useState('');
  const [storyBodyEn, setStoryBodyEn] = useState('');
  const [storyPhotoId, setStoryPhotoId] = useState('');

  // Publish & QR
  const [accessPassword, setAccessPassword] = useState('');
  const [qrData, setQrData] = useState<{ liveUrl: string; pngDataUrl: string; svg: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [publishBusy, setPublishBusy] = useState(false);
  const [publishBanner, setPublishBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Account tab
  const [profileName, setProfileName] = useState(user.name);
  const [profilePhone, setProfilePhone] = useState(user.phoneE164 || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [verifyToken, setVerifyToken] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [accountMsg, setAccountMsg] = useState<string | null>(null);

  const autoSaveTimerRef = useRef<number | null>(null);
  const initialLoadedRef = useRef(false);

  const loadWorkspace = useCallback(async (syncDraft = false) => {
    const res = await apiRequest<StudioWorkspacePayload>('/api/studio/wedding', { token });
    if (res.ok && res.data) {
      setWorkspace(res.data.wedding);
      setReadiness(res.data.readiness);
      setMetrics(res.data.metrics);
      setLiveUrl(res.data.liveUrl);
      if (syncDraft || !initialLoadedRef.current) {
        setDraft(weddingToDraft(res.data.wedding));
        initialLoadedRef.current = true;
      }
      setPreviewNonce((n) => n + 1);
    }
  }, [token]);

  useEffect(() => {
    void loadWorkspace(true);
    apiRequest<{ themes: WeddingThemeItem[]; ceremonyPresets: CeremonyPreset[] }>('/api/studio/themes', { token }).then(
      (res) => {
        if (res.ok && res.data) {
          setThemes(res.data.themes);
          setCeremonyPresets(res.data.ceremonyPresets);
        }
      }
    );
  }, [loadWorkspace, token]);

  const loadQr = useCallback(async () => {
    const res = await apiRequest<{ liveUrl: string; pngDataUrl: string; svg: string }>('/api/studio/wedding/qr', { token });
    if (res.ok && res.data) setQrData(res.data);
  }, [token]);

  useEffect(() => {
    if (activeTab === 'publish') {
      void loadQr();
    }
  }, [activeTab, loadQr]);

  const persistDraft = useCallback(
    async (nextDraft: WeddingFormDraft, extraPatch?: Record<string, unknown>) => {
      setSaveState('saving');
      setSaveError(null);
      const res = await apiRequest<{ readiness: PublishReadiness; slug: string; status: string }>('/api/studio/wedding', {
        method: 'PATCH',
        token,
        body: { ...draftToApiPayload(nextDraft), ...(extraPatch || {}) },
      });
      if (!res.ok) {
        setSaveState('error');
        setSaveError(res.error?.message || 'Unable to save changes.');
        return false;
      }
      if (res.data?.readiness) setReadiness(res.data.readiness);
      setSaveState('saved');
      await loadWorkspace(false);
      return true;
    },
    [loadWorkspace, token]
  );

  function updateDraftField<K extends keyof WeddingFormDraft>(key: K, value: WeddingFormDraft[K]) {
    if (!draft) return;
    setUndoStack((prev) => [...prev.slice(-24), draft]);
    setRedoStack([]);
    const next = { ...draft, [key]: value };
    setDraft(next);
    setSaveState('idle');

    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = window.setTimeout(() => {
      void persistDraft(next);
    }, 900);
  }

  function handleUndo() {
    if (!draft || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, draft]);
    setDraft(prev);
    void persistDraft(prev);
  }

  function handleRedo() {
    if (!draft || redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, draft]);
    setDraft(next);
    void persistDraft(next);
  }

  async function handlePatchSlot(patch: Record<string, string | null>) {
    const res = await apiRequest('/api/studio/wedding', { method: 'PATCH', token, body: patch });
    if (res.ok) await loadWorkspace(false);
  }

  async function handleAddCeremony(e: FormEvent) {
    e.preventDefault();
    if (!cerTitleBn.trim() && !cerTitleEn.trim()) return;
    const res = await apiRequest('/api/studio/ceremonies', {
      method: 'POST',
      token,
      body: {
        ceremonyType: cerType,
        titleBn: cerTitleBn.trim() || cerTitleEn.trim(),
        titleEn: cerTitleEn.trim() || cerTitleBn.trim(),
        eventDateUtc: cerDateLocal ? new Date(cerDateLocal).toISOString() : null,
        venueNameBn: cerVenueBn.trim(),
        venueNameEn: cerVenueEn.trim(),
        dressCodeBn: cerDressBn.trim(),
        dressCodeEn: cerDressEn.trim(),
        mapsUrl: cerMapsUrl.trim(),
      },
    });
    if (res.ok) {
      setCerTitleBn('');
      setCerTitleEn('');
      setCerDateLocal('');
      setCerVenueBn('');
      setCerVenueEn('');
      setCerDressBn('');
      setCerDressEn('');
      setCerMapsUrl('');
      await loadWorkspace(false);
    }
  }

  async function handleReorderCeremony(index: number, direction: -1 | 1) {
    if (!workspace) return;
    const list = [...workspace.events];
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    await apiRequest('/api/studio/ceremonies/reorder', {
      method: 'POST',
      token,
      body: { orderedIds: list.map((c) => c.id) },
    });
    await loadWorkspace(false);
  }

  async function handleDeleteCeremony(id: string) {
    await apiRequest(`/api/studio/ceremonies/${id}`, { method: 'DELETE', token });
    await loadWorkspace(false);
  }

  async function handleAddStory(e: FormEvent) {
    e.preventDefault();
    if (!storyTitleBn.trim() && !storyTitleEn.trim()) return;
    const res = await apiRequest('/api/studio/love-story', {
      method: 'POST',
      token,
      body: {
        titleBn: storyTitleBn.trim() || storyTitleEn.trim(),
        titleEn: storyTitleEn.trim() || storyTitleBn.trim(),
        dateLabelBn: storyDateBn.trim(),
        dateLabelEn: storyDateEn.trim(),
        storyBn: storyBodyBn.trim(),
        storyEn: storyBodyEn.trim(),
        mediaAssetId: storyPhotoId || null,
      },
    });
    if (res.ok) {
      setStoryTitleBn('');
      setStoryTitleEn('');
      setStoryDateBn('');
      setStoryDateEn('');
      setStoryBodyBn('');
      setStoryBodyEn('');
      setStoryPhotoId('');
      await loadWorkspace(false);
    }
  }

  async function handleDeleteStory(id: string) {
    await apiRequest(`/api/studio/love-story/${id}`, { method: 'DELETE', token });
    await loadWorkspace(false);
  }

  async function handlePublishAction(action: 'publish' | 'unpublish' | 'archive') {
    if (!draft) return;
    setPublishBusy(true);
    setPublishBanner(null);
    try {
      const saved = await persistDraft(draft, accessPassword.trim() ? { accessPassword: accessPassword.trim() } : undefined);
      if (!saved && action === 'publish') {
        setPublishBanner({ type: 'err', text: 'Save valid wedding details first before publishing.' });
        return;
      }
      if (accessPassword.trim()) setAccessPassword('');

      const res = await apiRequest<{ status: string; liveUrl?: string }>(`/api/studio/wedding/${action}`, {
        method: 'POST',
        token,
      });
      if (!res.ok) {
        setPublishBanner({ type: 'err', text: res.error?.message || `Unable to ${action}.` });
      } else {
        setPublishBanner({
          type: 'ok',
          text:
            action === 'publish'
              ? `Published live at ${res.data?.liveUrl || liveUrl}`
              : action === 'unpublish'
                ? 'Invitation unpublished. Guests can no longer view the live URL.'
                : 'Wedding workspace archived.',
        });
        await loadWorkspace(false);
        await loadQr();
      }
    } finally {
      setPublishBusy(false);
    }
  }

  async function handleSaveAccessPassword() {
    if (!draft || accessPassword.trim().length < 4) return;
    const ok = await persistDraft(draft, { accessPassword: accessPassword.trim(), visibility: 'PASSWORD_PROTECTED' });
    if (ok) {
      setAccessPassword('');
      setPublishBanner({ type: 'ok', text: 'Wedding guest access password saved.' });
    }
  }

  function handleCopyLiveUrl() {
    if (!liveUrl) return;
    void navigator.clipboard?.writeText(liveUrl);
    setCopiedUrl(true);
    window.setTimeout(() => setCopiedUrl(false), 1800);
  }

  function handleDownloadSvgQr() {
    if (!qrData || !workspace) return;
    const blob = new Blob([qrData.svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${workspace.slug}-qr.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleUpdateProfile(e: FormEvent) {
    e.preventDefault();
    setAccountMsg(null);
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/profile', {
      method: 'PATCH',
      token,
      body: {
        name: profileName.trim(),
        phoneE164: profilePhone.trim() || undefined,
        ...(newPassword ? { currentPassword, newPassword } : {}),
      },
    });
    if (res.ok && res.data?.user) {
      onUserUpdated(res.data.user);
      setCurrentPassword('');
      setNewPassword('');
      setAccountMsg('Account profile updated.');
    } else {
      setAccountMsg(res.error?.message || 'Unable to update profile.');
    }
  }

  async function handleVerifyEmail(e: FormEvent) {
    e.preventDefault();
    const res = await apiRequest('/api/auth/verify-email', {
      method: 'POST',
      token,
      body: { token: verifyToken.trim() },
    });
    setAccountMsg(res.ok ? 'Email verified.' : res.error?.message || 'Verification failed.');
  }

  async function handleDeleteAccount() {
    const res = await apiRequest('/api/auth/account', { method: 'DELETE', token });
    if (res.ok) onAccountDeleted();
    else setAccountMsg(res.error?.message || 'Account deletion failed.');
  }

  if (!workspace || !draft || !metrics) {
    return (
      <div className="flex min-h-[calc(100vh-64px)] items-center justify-center bg-[#0C0B0A] text-xs text-[#B6AA99]">
        Loading your Wedding Studio workspace...
      </div>
    );
  }

  const imageAssets = workspace.mediaAssets.filter((a) => a.mimeType.startsWith('image/'));
  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(
    `${workspace.groomNameBn || workspace.groomNameEn || 'শুভ বিবাহ'} ও ${workspace.brideNameBn || workspace.brideNameEn || ''} — ডিজিটাল বিবাহের নিমন্ত্রণপত্র: ${liveUrl}`
  )}`;

  const tabs: Array<{ id: StudioTab; label: string; icon: typeof FileText }> = [
    { id: 'details', label: 'Details', icon: FileText },
    { id: 'themes', label: 'Themes', icon: Palette },
    { id: 'media', label: `Media (${workspace.mediaAssets.length})`, icon: ImageIcon },
    { id: 'ceremonies', label: `Ceremonies (${workspace.events.length})`, icon: Calendar },
    { id: 'story', label: `Story (${workspace.loveStories.length})`, icon: BookHeart },
    { id: 'publish', label: 'Publish & QR', icon: Globe2 },
    { id: 'rsvps', label: `RSVPs (${workspace.rsvps.length})`, icon: BarChart3 },
    { id: 'account', label: 'Account', icon: Settings },
  ];

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#0C0B0A] text-[#FAF6EE]">
      {/* Studio Action Toolbar */}
      <div className="sticky top-16 z-20 border-b border-[rgba(201,162,75,0.2)] bg-[#12100E]/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-mono-tabular font-semibold text-[#E5C77B]">/{workspace.slug}</span>
            <span className="text-white/20">|</span>
            <span className="font-mono-tabular uppercase text-[#D8CFC2]">{workspace.status}</span>
            <span className="text-white/20">|</span>
            <span className="text-[#9C9080]">
              {saveState === 'saving' && 'Auto-saving...'}
              {saveState === 'saved' && 'All changes saved'}
              {saveState === 'error' && <span className="text-red-400">{saveError || 'Save failed'}</span>}
              {saveState === 'idle' && 'Auto-save ready'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoStack.length === 0}
              title="Undo"
              className="rounded border border-white/15 p-1.5 text-[#D8CFC2] hover:border-[#C9A24B] disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={redoStack.length === 0}
              title="Redo"
              className="rounded border border-white/15 p-1.5 text-[#D8CFC2] hover:border-[#C9A24B] disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => void persistDraft(draft)}
              className="inline-flex items-center gap-1.5 rounded border border-white/15 bg-[#191613] px-3 py-1.5 text-xs font-medium text-[#FAF6EE] hover:border-[#C9A24B]"
            >
              <Save className="h-3.5 w-3.5 text-[#C9A24B]" /> Save
            </button>

            <div className="flex overflow-hidden rounded border border-white/15">
              <button
                type="button"
                onClick={() => setPreviewDevice('mobile')}
                className={`px-2.5 py-1.5 text-xs ${
                  previewDevice === 'mobile' ? 'bg-[#C9A24B] text-[#0C0B0A]' : 'bg-[#151311] text-[#B6AA99]'
                }`}
                title="Mobile 375px preview"
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice('desktop')}
                className={`px-2.5 py-1.5 text-xs ${
                  previewDevice === 'desktop' ? 'bg-[#C9A24B] text-[#0C0B0A]' : 'bg-[#151311] text-[#B6AA99]'
                }`}
                title="Desktop preview"
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
            </div>

            {workspace.status === 'PUBLISHED' && (
              <a
                href={liveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded border border-[rgba(201,162,75,0.45)] px-3 py-1.5 text-xs font-medium text-[#E5C77B] hover:border-[#C9A24B]"
              >
                Open Live <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('publish')}
              className="rounded bg-[#C9A24B] px-3.5 py-1.5 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962]"
            >
              {workspace.status === 'PUBLISHED' ? 'Publishing & QR' : 'Publish Live'}
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Workspace: Left Editor + Right Real-Time SSR Live Preview */}
      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-6 lg:grid-cols-12 lg:px-6">
        <div className="lg:col-span-7 xl:col-span-7">
          {/* Studio Section Tabs */}
          <div className="mb-5 flex flex-wrap gap-1.5 border-b border-white/10 pb-3">
            {tabs.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition ${
                    activeTab === t.id
                      ? 'bg-[#C9A24B] font-semibold text-[#0C0B0A]'
                      : 'bg-[#151311] text-[#B6AA99] hover:text-[#FAF6EE]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: WEDDING DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-5">
              {/* Bride & Groom */}
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">পাত্র ও পাত্রীর পরিচয় · Bride &amp; Groom</h2>
                <p className="mt-1 text-xs text-[#9C9080]">
                  Enter real names in Bengali and English. Empty optional fields are automatically hidden on your invitation.
                </p>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">পাত্রীর নাম (Bride Name — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.brideNameBn}
                      onChange={(e) => updateDraftField('brideNameBn', e.target.value)}
                      placeholder="পাত্রীর সম্পূর্ণ নাম"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Bride Name (English)</label>
                    <input
                      className="sv-input"
                      value={draft.brideNameEn}
                      onChange={(e) => updateDraftField('brideNameEn', e.target.value)}
                      placeholder="Bride full name"
                    />
                  </div>
                  <div>
                    <label className="sv-label">পাত্রীর মাতা-পিতা (Bride Parents — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.brideParentsBn}
                      onChange={(e) => updateDraftField('brideParentsBn', e.target.value)}
                      placeholder="পিতা ও মাতার নাম"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Bride Parents (English)</label>
                    <input
                      className="sv-input"
                      value={draft.brideParentsEn}
                      onChange={(e) => updateDraftField('brideParentsEn', e.target.value)}
                      placeholder="Daughter of..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">পাত্রীর সংক্ষিপ্ত পরিচয় (Bride Bio, Optional)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={draft.brideBioBn}
                      onChange={(e) => updateDraftField('brideBioBn', e.target.value)}
                      placeholder="ঐচ্ছিক সংক্ষিপ্ত পরিচয়"
                    />
                  </div>

                  <div className="border-t border-white/10 pt-3 sm:col-span-2" />

                  <div>
                    <label className="sv-label">পাত্রের নাম (Groom Name — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.groomNameBn}
                      onChange={(e) => updateDraftField('groomNameBn', e.target.value)}
                      placeholder="পাত্রের সম্পূর্ণ নাম"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Groom Name (English)</label>
                    <input
                      className="sv-input"
                      value={draft.groomNameEn}
                      onChange={(e) => updateDraftField('groomNameEn', e.target.value)}
                      placeholder="Groom full name"
                    />
                  </div>
                  <div>
                    <label className="sv-label">পাত্রের মাতা-পিতা (Groom Parents — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.groomParentsBn}
                      onChange={(e) => updateDraftField('groomParentsBn', e.target.value)}
                      placeholder="পিতা ও মাতার নাম"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Groom Parents (English)</label>
                    <input
                      className="sv-input"
                      value={draft.groomParentsEn}
                      onChange={(e) => updateDraftField('groomParentsEn', e.target.value)}
                      placeholder="Son of..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">পাত্রের সংক্ষিপ্ত পরিচয় (Groom Bio, Optional)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={draft.groomBioBn}
                      onChange={(e) => updateDraftField('groomBioBn', e.target.value)}
                      placeholder="ঐচ্ছিক সংক্ষিপ্ত পরিচয়"
                    />
                  </div>
                </div>
              </div>

              {/* Date, Lagna & Venue */}
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">শুভ লগ্ন ও বিবাহের ঠিকানা · Date &amp; Venue</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Wedding Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      className="sv-input font-mono-tabular"
                      value={draft.weddingDateLocal}
                      onChange={(e) => updateDraftField('weddingDateLocal', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">End Date &amp; Time (Optional)</label>
                    <input
                      type="datetime-local"
                      className="sv-input font-mono-tabular"
                      value={draft.weddingEndLocal}
                      onChange={(e) => updateDraftField('weddingEndLocal', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">শুভ বিবাহের লগ্ন (বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.lagnaTextBn}
                      onChange={(e) => updateDraftField('lagnaTextBn', e.target.value)}
                      placeholder="যেমন: সন্ধ্যা ৭:৪৫ থেকে রাত ৯:৩০"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Shubho Lagna (English)</label>
                    <input
                      className="sv-input"
                      value={draft.lagnaTextEn}
                      onChange={(e) => updateDraftField('lagnaTextEn', e.target.value)}
                      placeholder="e.g. 7:45 PM – 9:30 PM IST"
                    />
                  </div>
                  <div>
                    <label className="sv-label">বিবাহস্থলের নাম (Venue Name — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.venueNameBn}
                      onChange={(e) => updateDraftField('venueNameBn', e.target.value)}
                      placeholder="অনুষ্ঠান ভবনের নাম"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Venue Name (English)</label>
                    <input
                      className="sv-input"
                      value={draft.venueNameEn}
                      onChange={(e) => updateDraftField('venueNameEn', e.target.value)}
                      placeholder="Venue name"
                    />
                  </div>
                  <div>
                    <label className="sv-label">সম্পূর্ণ ঠিকানা (Full Address — বাংলা)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={draft.venueAddressBn}
                      onChange={(e) => updateDraftField('venueAddressBn', e.target.value)}
                      placeholder="রাস্তা, এলাকা, শহর, পিন কোড"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Full Address (English)</label>
                    <textarea
                      rows={2}
                      className="sv-input"
                      value={draft.venueAddressEn}
                      onChange={(e) => updateDraftField('venueAddressEn', e.target.value)}
                      placeholder="Complete venue address"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">Google Maps Link (HTTPS)</label>
                    <input
                      type="url"
                      className="sv-input font-mono-tabular"
                      value={draft.venueMapsUrl}
                      onChange={(e) => updateDraftField('venueMapsUrl', e.target.value)}
                      placeholder="https://maps.google.com/..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">বৌভাত / সংবর্ধনার বিবরণ (Reception Details — Optional)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={draft.receptionDetailsBn}
                      onChange={(e) => updateDraftField('receptionDetailsBn', e.target.value)}
                      placeholder="বৌভাত বা বিবাহোত্তর সংবর্ধনার তারিখ ও ঠিকানা"
                    />
                  </div>
                </div>
              </div>

              {/* Invitation Messages, Family Contact & Blessings Verse */}
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">নিমন্ত্রণ বার্তা ও পারিবারিক যোগাযোগ</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">আশীর্বাদ বাণী / মন্ত্র (Optional — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.blessingsVerseBn}
                      onChange={(e) => updateDraftField('blessingsVerseBn', e.target.value)}
                      placeholder="যেমন: শ্রী শ্রী প্রজাপতয়ে নমঃ"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Family Information (Optional — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.familyInfoBn}
                      onChange={(e) => updateDraftField('familyInfoBn', e.target.value)}
                      placeholder="উভয় পরিবারের পক্ষ থেকে সাদর আমন্ত্রণ"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">ব্যক্তিগত নিমন্ত্রণ বার্তা (Invitation Message — বাংলা)</label>
                    <textarea
                      rows={3}
                      className="sv-input font-bengali"
                      value={draft.invitationMessageBn}
                      onChange={(e) => updateDraftField('invitationMessageBn', e.target.value)}
                      placeholder="আমাদের এই শুভ দিনে আপনার সপরিবার উপস্থিতি ও আশীর্বাদ একান্ত কাম্য..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">Invitation Message (English, Optional)</label>
                    <textarea
                      rows={2}
                      className="sv-input"
                      value={draft.invitationMessageEn}
                      onChange={(e) => updateDraftField('invitationMessageEn', e.target.value)}
                      placeholder="Optional English message for guests who switch language"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">কৃতজ্ঞতা বার্তা (Closing Thank-You — বাংলা)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={draft.thankYouMessageBn}
                      onChange={(e) => updateDraftField('thankYouMessageBn', e.target.value)}
                      placeholder="আপনার উপস্থিতি আমাদের চিরস্মরণীয় আনন্দ হয়ে থাকবে।"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Family RSVP Contact Label</label>
                    <input
                      className="sv-input font-bengali"
                      value={draft.familyContactLabelBn}
                      onChange={(e) => updateDraftField('familyContactLabelBn', e.target.value)}
                      placeholder="যোগাযোগ (পরিবারের সদস্য)"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Family RSVP Phone (E.164)</label>
                    <input
                      className="sv-input font-mono-tabular"
                      value={draft.familyPhoneE164}
                      onChange={(e) => updateDraftField('familyPhoneE164', e.target.value)}
                      placeholder="+9198XXXXXXXX"
                    />
                  </div>
                  <div className="flex flex-wrap gap-4 sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D8CFC2]">
                      <input
                        type="checkbox"
                        checked={draft.familyPhoneApproved}
                        onChange={(e) => updateDraftField('familyPhoneApproved', e.target.checked)}
                        className="accent-[#C9A24B]"
                      />
                      Confirm phone number is approved to display on public invitation
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D8CFC2]">
                      <input
                        type="checkbox"
                        checked={draft.whatsappRsvpEnabled}
                        onChange={(e) => updateDraftField('whatsappRsvpEnabled', e.target.checked)}
                        className="accent-[#C9A24B]"
                      />
                      Enable WhatsApp RSVP button
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: BENGALI THEME ENGINE */}
          {activeTab === 'themes' && (
            <div className="space-y-5">
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">Bengali Wedding Theme Engine</h2>
                <p className="mt-1 text-xs text-[#9C9080]">
                  Choose from eight heritage Bengali themes. Your live preview updates immediately.
                </p>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {themes.map((t) => {
                    const active = draft.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => updateDraftField('themeId', t.id)}
                        className={`rounded-lg border p-3.5 text-left transition ${
                          active
                            ? 'border-[#C9A24B] bg-[#1D1914]'
                            : 'border-white/10 bg-[#11100E] hover:border-[rgba(201,162,75,0.45)]'
                        }`}
                      >
                        <div
                          className="mb-2.5 flex h-12 items-center justify-between rounded border px-3"
                          style={{ backgroundColor: t.palette.bg, borderColor: t.palette.border }}
                        >
                          <span className="font-bengali text-xs font-semibold" style={{ color: t.palette.primary }}>
                            শুভ বিবাহ
                          </span>
                          <div className="flex gap-1.5">
                            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.palette.primary }} />
                            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.palette.secondary }} />
                            <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.palette.accent }} />
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-bengali text-sm font-semibold text-[#FAF6EE]">{t.nameBn}</div>
                            <div className="text-xs text-[#C9A24B]">{t.nameEn}</div>
                          </div>
                          {active && <Check className="h-4 w-4 text-[#C9A24B]" />}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Default Guest Language</label>
                    <select
                      className="sv-input"
                      value={draft.defaultLanguage}
                      onChange={(e) => updateDraftField('defaultLanguage', e.target.value as 'bn' | 'en')}
                    >
                      <option value="bn">বাংলা (Bengali — Recommended)</option>
                      <option value="en">English</option>
                    </select>
                  </div>
                  <div className="flex items-end">
                    <label className="flex cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-[#11100E] px-3 py-2.5 text-xs text-[#D8CFC2]">
                      <input
                        type="checkbox"
                        checked={draft.allowEnglishToggle}
                        onChange={(e) => updateDraftField('allowEnglishToggle', e.target.checked)}
                        className="accent-[#C9A24B]"
                      />
                      Show বাংলা / EN language switch to guests
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: MEDIA STUDIO */}
          {activeTab === 'media' && (
            <StudioMediaTab
              wedding={workspace}
              metrics={metrics}
              token={token}
              onRefresh={() => loadWorkspace(false)}
              onPatchSlot={handlePatchSlot}
            />
          )}

          {/* TAB 4: CEREMONIES */}
          {activeTab === 'ceremonies' && (
            <div className="space-y-5">
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">বিবাহের শুভ অনুষ্ঠান · Ceremonies</h2>
                <p className="mt-1 text-xs text-[#9C9080]">
                  Click a traditional Bengali ceremony preset to prefill titles, then add your real date and venue.
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ceremonyPresets.map((p) => (
                    <button
                      key={p.ceremonyType}
                      type="button"
                      onClick={() => {
                        setCerType(p.ceremonyType);
                        setCerTitleBn(p.titleBn);
                        setCerTitleEn(p.titleEn);
                        setCerDressBn(p.defaultDressBn);
                        setCerDressEn(p.defaultDressEn);
                      }}
                      className="font-bengali rounded border border-[rgba(201,162,75,0.3)] bg-[#1A1713] px-2.5 py-1 text-xs text-[#E5C77B] hover:border-[#C9A24B]"
                    >
                      + {p.titleBn}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAddCeremony} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">অনুষ্ঠানের নাম (বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      required
                      value={cerTitleBn}
                      onChange={(e) => setCerTitleBn(e.target.value)}
                      placeholder="যেমন: গায়ে হলুদ"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Ceremony Title (English)</label>
                    <input
                      className="sv-input"
                      value={cerTitleEn}
                      onChange={(e) => setCerTitleEn(e.target.value)}
                      placeholder="e.g. Gaye Holud"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Date &amp; Time</label>
                    <input
                      type="datetime-local"
                      className="sv-input font-mono-tabular"
                      value={cerDateLocal}
                      onChange={(e) => setCerDateLocal(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Venue Name (বাংলা / English)</label>
                    <input
                      className="sv-input font-bengali"
                      value={cerVenueBn}
                      onChange={(e) => {
                        setCerVenueBn(e.target.value);
                        if (!cerVenueEn) setCerVenueEn(e.target.value);
                      }}
                      placeholder="অনুষ্ঠানের স্থান"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Dress Code (Optional — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={cerDressBn}
                      onChange={(e) => setCerDressBn(e.target.value)}
                      placeholder="পোশাকের রঙ বা ঐতিহ্য"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Google Maps Link (Optional)</label>
                    <input
                      type="url"
                      className="sv-input font-mono-tabular"
                      value={cerMapsUrl}
                      onChange={(e) => setCerMapsUrl(e.target.value)}
                      placeholder="https://maps.google.com/..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Ceremony
                    </button>
                  </div>
                </form>
              </div>

              {workspace.events.length > 0 && (
                <div className="space-y-2.5">
                  {workspace.events.map((ev, idx) => (
                    <div key={ev.id} className="sv-card flex items-center justify-between gap-3 p-4">
                      <div>
                        <div className="font-bengali text-sm font-semibold text-[#FAF6EE]">
                          {ev.titleBn} {ev.titleEn && ev.titleEn !== ev.titleBn ? `· ${ev.titleEn}` : ''}
                        </div>
                        <div className="mt-0.5 text-xs text-[#9C9080]">
                          {ev.eventDateUtc ? new Date(ev.eventDateUtc).toLocaleString() : 'Date not set'}
                          {ev.venueNameBn ? ` · ${ev.venueNameBn}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleReorderCeremony(idx, -1)}
                          disabled={idx === 0}
                          className="rounded p-1.5 text-[#B6AA99] hover:bg-white/10 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReorderCeremony(idx, 1)}
                          disabled={idx === workspace.events.length - 1}
                          className="rounded p-1.5 text-[#B6AA99] hover:bg-white/10 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCeremony(ev.id)}
                          className="rounded p-1.5 text-[#B6AA99] hover:bg-red-950/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 5: LOVE STORY */}
          {activeTab === 'story' && (
            <div className="space-y-5">
              <div className="sv-card p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">আমাদের ভালোবাসার গল্প · Love Story Timeline</h2>
                <p className="mt-1 text-xs text-[#9C9080]">
                  Optional section — hidden automatically until you add your real milestones.
                </p>
                <form onSubmit={handleAddStory} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">শিরোনাম (Milestone Title — বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      required
                      value={storyTitleBn}
                      onChange={(e) => setStoryTitleBn(e.target.value)}
                      placeholder="যেমন: প্রথম দেখা"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Title (English, Optional)</label>
                    <input
                      className="sv-input"
                      value={storyTitleEn}
                      onChange={(e) => setStoryTitleEn(e.target.value)}
                      placeholder="e.g. First Meeting"
                    />
                  </div>
                  <div>
                    <label className="sv-label">সময় / তারিখ (বাংলা)</label>
                    <input
                      className="sv-input font-bengali"
                      value={storyDateBn}
                      onChange={(e) => setStoryDateBn(e.target.value)}
                      placeholder="যেমন: বর্ষা ২০২৩"
                    />
                  </div>
                  <div>
                    <label className="sv-label">Link Uploaded Photograph (Optional)</label>
                    <select
                      className="sv-input"
                      value={storyPhotoId}
                      onChange={(e) => setStoryPhotoId(e.target.value)}
                    >
                      <option value="">No photograph</option>
                      {imageAssets.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.originalName} ({a.category})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="sv-label">গল্প (বাংলা)</label>
                    <textarea
                      rows={2}
                      className="sv-input font-bengali"
                      value={storyBodyBn}
                      onChange={(e) => setStoryBodyBn(e.target.value)}
                      placeholder="আপনার বাস্তব স্মৃতি লিখুন..."
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A]"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add Milestone
                    </button>
                  </div>
                </form>
              </div>

              {workspace.loveStories.length > 0 && (
                <div className="space-y-2.5">
                  {workspace.loveStories.map((st) => (
                    <div key={st.id} className="sv-card flex items-start justify-between gap-3 p-4">
                      <div className="flex items-start gap-3">
                        {st.mediaAsset && (
                          <img src={st.mediaAsset.url} alt={st.titleBn} className="h-14 w-14 rounded object-cover" />
                        )}
                        <div>
                          <div className="font-bengali text-sm font-semibold text-[#FAF6EE]">
                            {st.titleBn} {st.dateLabelBn ? `· ${st.dateLabelBn}` : ''}
                          </div>
                          <p className="font-bengali mt-1 text-xs text-[#B6AA99]">{st.storyBn || st.storyEn}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteStory(st.id)}
                        className="rounded p-1.5 text-[#B6AA99] hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 6: PUBLISH, VISIBILITY & QR CODE */}
          {activeTab === 'publish' && (
            <div className="space-y-5">
              {publishBanner && (
                <div
                  className={`rounded-md border p-3.5 text-xs ${
                    publishBanner.type === 'ok'
                      ? 'border-emerald-500/30 bg-emerald-950/40 text-emerald-200'
                      : 'border-red-500/30 bg-red-950/40 text-red-200'
                  }`}
                >
                  {publishBanner.text}
                </div>
              )}

              {/* Publish Readiness Checklist */}
              {readiness && (
                <div className="sv-card-gold p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-editorial text-2xl text-[#FAF6EE]">Live Publish Readiness Gate</h2>
                    <span
                      className={`font-mono-tabular text-xs font-semibold ${
                        readiness.ready ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {readiness.ready ? 'READY TO PUBLISH' : `${readiness.blockers.length} BLOCKER(S)`}
                    </span>
                  </div>

                  {readiness.blockers.length > 0 && (
                    <ul className="mt-3 space-y-2 text-xs text-red-200">
                      {readiness.blockers.map((b, i) => (
                        <li key={i} className="flex items-start gap-2 rounded bg-red-950/35 px-3 py-2">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                          <span>{b.message}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {readiness.warnings.length > 0 && (
                    <ul className="mt-3 space-y-1.5 text-xs text-[#D8CFC2]">
                      {readiness.warnings.map((w, i) => (
                        <li key={i} className="rounded bg-white/5 px-3 py-1.5">
                          Recommended: {w.message}
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-5 flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      disabled={publishBusy}
                      onClick={() => void handlePublishAction('publish')}
                      className="inline-flex items-center gap-2 rounded-md bg-[#C9A24B] px-5 py-2.5 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962] disabled:opacity-50"
                    >
                      <Globe2 className="h-4 w-4" />
                      {workspace.status === 'PUBLISHED' ? 'Republish / Sync Live' : 'Publish Wedding Website Live'}
                    </button>
                    {workspace.status === 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={publishBusy}
                        onClick={() => void handlePublishAction('unpublish')}
                        className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-4 py-2.5 text-xs text-[#D8CFC2] hover:border-amber-400"
                      >
                        <EyeOff className="h-3.5 w-3.5" /> Unpublish
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={publishBusy}
                      onClick={() => void handlePublishAction('archive')}
                      className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-4 py-2.5 text-xs text-[#9C9080] hover:border-red-400 hover:text-red-300"
                    >
                      <Archive className="h-3.5 w-3.5" /> Archive
                    </button>
                  </div>
                </div>
              )}

              {/* URL, Privacy & Guest Participation */}
              <div className="sv-card p-5">
                <h3 className="font-editorial text-xl text-[#FAF6EE]">URL Slug, Privacy &amp; Guest Permissions</h3>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Custom Wedding URL Slug</label>
                    <input
                      className="sv-input font-mono-tabular"
                      value={draft.slug}
                      onChange={(e) =>
                        updateDraftField('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
                      }
                    />
                  </div>
                  <div>
                    <label className="sv-label">Invitation Visibility</label>
                    <select
                      className="sv-input"
                      value={draft.visibility}
                      onChange={(e) =>
                        updateDraftField('visibility', e.target.value as 'PUBLIC' | 'PASSWORD_PROTECTED' | 'PRIVATE')
                      }
                    >
                      <option value="PUBLIC">Public (Shareable URL)</option>
                      <option value="PASSWORD_PROTECTED">Password-Protected (Family Passcode)</option>
                      <option value="PRIVATE">Private (Owner Only)</option>
                    </select>
                  </div>

                  {draft.visibility === 'PASSWORD_PROTECTED' && (
                    <div className="sm:col-span-2">
                      <label className="sv-label">
                        Guest Access Password {workspace.accessPasswordSet ? '(Currently Set — Enter to Replace)' : '(Required)'}
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="password"
                          className="sv-input"
                          value={accessPassword}
                          onChange={(e) => setAccessPassword(e.target.value)}
                          placeholder="Minimum 4 characters"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveAccessPassword()}
                          className="shrink-0 rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A]"
                        >
                          Set Password
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-5 sm:col-span-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D8CFC2]">
                      <input
                        type="checkbox"
                        checked={draft.allowBlessings}
                        onChange={(e) => updateDraftField('allowBlessings', e.target.checked)}
                        className="accent-[#C9A24B]"
                      />
                      Allow guest blessings &amp; wishes (moderated)
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-[#D8CFC2]">
                      <input
                        type="checkbox"
                        checked={draft.allowGuestUploads}
                        onChange={(e) => updateDraftField('allowGuestUploads', e.target.checked)}
                        className="accent-[#C9A24B]"
                      />
                      Allow consent-based guest photo uploads (moderated)
                    </label>
                  </div>
                </div>
              </div>

              {/* Shareable Link, WhatsApp & Real Print-Ready QR Code */}
              <div className="sv-card p-5">
                <div className="flex items-center gap-2">
                  <QrCode className="h-4 w-4 text-[#C9A24B]" />
                  <h3 className="font-editorial text-xl text-[#FAF6EE]">Share Live URL &amp; Wedding Card QR</h3>
                </div>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <input readOnly value={liveUrl} className="sv-input font-mono-tabular flex-1 text-xs" />
                  <button
                    type="button"
                    onClick={handleCopyLiveUrl}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2.5 text-xs hover:border-[#C9A24B]"
                  >
                    {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUrl ? 'Copied' : 'Copy'}
                  </button>
                  <a
                    href={whatsappShareHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-600"
                  >
                    Share on WhatsApp
                  </a>
                </div>

                {qrData && (
                  <div className="mt-5 flex flex-col items-start gap-5 rounded-lg border border-white/10 bg-[#11100E] p-4 sm:flex-row sm:items-center">
                    <img
                      src={qrData.pngDataUrl}
                      alt="Wedding QR Code"
                      className="h-36 w-36 rounded-md border border-[rgba(201,162,75,0.4)] bg-[#FAF6EE] p-1"
                    />
                    <div className="space-y-2 text-xs">
                      <div className="font-semibold text-[#FAF6EE]">Print-Ready Invitation QR Code</div>
                      <p className="max-w-xs text-[#9C9080]">
                        Print directly onto Bengali wedding cards or venue welcome standees. Scans route straight to your live invitation and track QR scans automatically.
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <a
                          href={qrData.pngDataUrl}
                          download={`${workspace.slug}-qr.png`}
                          className="inline-flex items-center gap-1.5 rounded bg-[#C9A24B] px-3 py-1.5 font-semibold text-[#0C0B0A]"
                        >
                          <Download className="h-3.5 w-3.5" /> PNG
                        </a>
                        <button
                          type="button"
                          onClick={handleDownloadSvgQr}
                          className="inline-flex items-center gap-1.5 rounded border border-white/15 px-3 py-1.5 text-[#D8CFC2] hover:border-[#C9A24B]"
                        >
                          <Download className="h-3.5 w-3.5" /> Vector SVG
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: LIVE RSVPS, ANALYTICS & MODERATION */}
          {activeTab === 'rsvps' && (
            <StudioRsvpAndModerationTab
              wedding={workspace}
              metrics={metrics}
              token={token}
              onRefresh={() => loadWorkspace(false)}
            />
          )}

          {/* TAB 8: CLIENT ACCOUNT & DATA DELETION */}
          {activeTab === 'account' && (
            <div className="space-y-5">
              {accountMsg && (
                <div className="rounded-md border border-[rgba(201,162,75,0.35)] bg-[#1A1713] p-3.5 text-xs text-[#E5C77B]">
                  {accountMsg}
                </div>
              )}

              <form onSubmit={handleUpdateProfile} className="sv-card space-y-4 p-5">
                <h2 className="font-editorial text-2xl text-[#FAF6EE]">Account &amp; Security</h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="sv-label">Full Name</label>
                    <input className="sv-input" value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                  </div>
                  <div>
                    <label className="sv-label">Mobile (E.164)</label>
                    <input
                      className="sv-input font-mono-tabular"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">Current Password (to change password)</label>
                    <input
                      type="password"
                      className="sv-input"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="sv-label">New Password (8+ chars)</label>
                    <input
                      type="password"
                      className="sv-input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="rounded-md bg-[#C9A24B] px-4 py-2 text-xs font-semibold text-[#0C0B0A]"
                >
                  Save Profile
                </button>
              </form>

              {!user.emailVerified && (
                <form onSubmit={handleVerifyEmail} className="sv-card flex flex-wrap items-end gap-3 p-5">
                  <div className="flex-1">
                    <label className="sv-label">Verify Email Token</label>
                    <input
                      className="sv-input font-mono-tabular"
                      value={verifyToken}
                      onChange={(e) => setVerifyToken(e.target.value)}
                      placeholder="Paste verification token"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-md border border-[rgba(201,162,75,0.4)] px-4 py-2.5 text-xs text-[#E5C77B]"
                  >
                    Verify
                  </button>
                </form>
              )}

              <div className="rounded-lg border border-red-500/30 bg-red-950/20 p-5">
                <h3 className="text-sm font-semibold text-red-200">Delete Account &amp; All Wedding Data</h3>
                <p className="mt-1 text-xs text-red-200/80">
                  Permanently deletes your client account, wedding invitation, guest RSVPs, blessings, and every uploaded media file from disk.
                </p>
                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="mt-4 rounded-md border border-red-400/50 px-4 py-2 text-xs font-semibold text-red-200 hover:bg-red-900/40"
                  >
                    Request Account Deletion
                  </button>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount()}
                      className="rounded-md bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      Confirm Permanent Deletion
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="text-xs text-[#B6AA99] hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT STICKY REAL-TIME LIVE PREVIEW */}
        <div className="lg:col-span-5 xl:col-span-5">
          <div className="sticky top-32">
            <div className="sv-card-gold overflow-hidden">
              <div className="flex items-center justify-between border-b border-white/10 bg-[#141210] px-4 py-2.5">
                <div className="text-xs font-medium text-[#D8CFC2]">
                  Real-Time Live Preview ·{' '}
                  <span className="font-mono-tabular text-[#C9A24B]">
                    {previewDevice === 'mobile' ? '375px Mobile' : 'Desktop'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewNonce((n) => n + 1)}
                  className="inline-flex items-center gap-1 text-xs text-[#9C9080] hover:text-[#E5C77B]"
                >
                  <RefreshCw className="h-3 w-3" /> Reload
                </button>
              </div>
              <div className="flex justify-center bg-[#090807] p-4">
                {previewError ? (
                  <div className="flex h-[680px] w-full flex-col items-center justify-center gap-3 rounded-xl border border-[rgba(201,162,75,0.28)] bg-[#141210] p-6 text-center text-xs text-[#9C9080]">
                    <span>{previewError}</span>
                    <button
                      type="button"
                      onClick={() => setPreviewNonce((n) => n + 1)}
                      className="rounded-md bg-[#C9A24B] px-3.5 py-1.5 text-xs font-semibold text-[#0C0B0A]"
                    >
                      Reload Preview
                    </button>
                  </div>
                ) : previewHtml ? (
                  <iframe
                    key={previewNonce}
                    title="Live Bengali Wedding Website Preview"
                    srcDoc={previewHtml}
                    className="h-[680px] rounded-xl border border-[rgba(201,162,75,0.28)] bg-white shadow-2xl transition-all duration-200"
                    style={{ width: previewDevice === 'mobile' ? '375px' : '100%' }}
                  />
                ) : (
                  <div className="flex h-[680px] w-full items-center justify-center rounded-xl border border-[rgba(201,162,75,0.28)] bg-[#141210] text-xs text-[#9C9080]">
                    Rendering live wedding preview...
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
