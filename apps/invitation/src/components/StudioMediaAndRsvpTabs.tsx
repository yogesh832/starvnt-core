import { useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  Check,
  Download,
  Film,
  Heart,
  Image as ImageIcon,
  Lock,
  Music,
  Plus,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  apiRequest,
  compressImageFile,
  downloadAuthenticatedCsv,
  formatBytes,
  uploadFileWithProgress,
  type MediaAssetItem,
  type StudioMetrics,
  type WeddingWorkspace,
} from '../lib/api';

const MEDIA_CATEGORIES = [
  { value: 'COUPLE', label: 'Couple Hero Photo (যুগল ছবি)' },
  { value: 'BRIDE', label: 'Bride Portrait (পাত্রী)' },
  { value: 'GROOM', label: 'Groom Portrait (পাত্র)' },
  { value: 'GALLERY', label: 'Wedding Gallery (স্মৃতির অ্যালবাম)' },
  { value: 'PRE_WEDDING', label: 'Pre-Wedding Photo' },
  { value: 'FAMILY', label: 'Family Photograph (পরিবার)' },
  { value: 'LOVE_STORY', label: 'Love Story Milestone Photo' },
  { value: 'VIDEO', label: 'Invitation Video (MP4 / WebM)' },
  { value: 'MUSIC', label: 'Background Music (MP3 / M4A / OGG)' },
];

interface MediaTabProps {
  wedding: WeddingWorkspace;
  metrics: StudioMetrics;
  token: string | null;
  onRefresh: () => Promise<void>;
  onPatchSlot: (patch: Record<string, string | null>) => Promise<void>;
}

export function StudioMediaTab({ wedding, metrics, token, onRefresh, onPatchSlot }: MediaTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState('COUPLE');
  const [captionBn, setCaptionBn] = useState('');
  const [captionEn, setCaptionEn] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [focalX, setFocalX] = useState(50);
  const [focalY, setFocalY] = useState(50);

  const usedPercent = Math.min(100, Math.round((metrics.storageUsedBytes / Math.max(1, metrics.storageQuotaBytes)) * 100));

  async function processFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploadError(null);
    setUploading(true);
    setProgress(5);

    try {
      for (let i = 0; i < files.length; i++) {
        const raw = files[i];
        const optimized = raw.type.startsWith('image/') ? await compressImageFile(raw) : raw;
        const fd = new FormData();
        fd.append('file', optimized);
        fd.append('category', category);
        fd.append('captionBn', captionBn.trim());
        fd.append('captionEn', captionEn.trim());
        fd.append('isPrivate', String(isPrivate));

        const res = await uploadFileWithProgress<{ asset: MediaAssetItem }>(
          '/api/studio/media',
          fd,
          token,
          (pct) => setProgress(pct)
        );
        if (!res.ok) {
          setUploadError(res.error?.message || 'Upload failed.');
          break;
        }
      }
      setCaptionBn('');
      setCaptionEn('');
      await onRefresh();
    } finally {
      setUploading(false);
      setProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    void processFiles(e.dataTransfer.files);
  }

  async function handleSaveFocal(assetId: string) {
    const res = await apiRequest(`/api/studio/media/${assetId}`, {
      method: 'PATCH',
      token,
      body: { focalX, focalY },
    });
    if (res.ok) {
      setEditingAssetId(null);
      await onRefresh();
    }
  }

  async function handleTogglePrivate(asset: MediaAssetItem) {
    await apiRequest(`/api/studio/media/${asset.id}`, {
      method: 'PATCH',
      token,
      body: { isPrivate: !asset.isPrivate },
    });
    await onRefresh();
  }

  async function handleDelete(assetId: string) {
    const res = await apiRequest(`/api/studio/media/${assetId}`, {
      method: 'DELETE',
      token,
    });
    if (res.ok) await onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Storage Quota Meter */}
      <div className="sv-card p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold tracking-wider text-[#B6AA99] uppercase">Media Storage Quota</span>
          <span className="font-mono-tabular text-[#E5C77B]">
            {formatBytes(metrics.storageUsedBytes)} / {formatBytes(metrics.storageQuotaBytes)} ({usedPercent}%)
          </span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div className="h-full bg-[#C9A24B] transition-all" style={{ width: `${usedPercent}%` }} />
        </div>
      </div>

      {/* Upload Dropzone */}
      <div className="sv-card-gold p-5">
        <h3 className="font-editorial text-xl text-[#FAF6EE]">Upload Authentic Wedding Media</h3>
        <p className="mt-1 text-xs text-[#A49888]">
          Images are automatically optimized in your browser before upload. Missing slots are cleanly hidden on your published invitation — never filled with stock portraits.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="sv-label">Media Slot / Category</label>
            <select
              className="sv-input"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {MEDIA_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-white/10 bg-[#11100E] px-3 py-2.5 text-xs text-[#D8CFC2]">
              <input
                type="checkbox"
                checked={isPrivate}
                onChange={(e) => setIsPrivate(e.target.checked)}
                className="accent-[#C9A24B]"
              />
              Keep file private (owner preview only)
            </label>
          </div>
          <div>
            <label className="sv-label">Caption (বাংলা, Optional)</label>
            <input
              className="sv-input font-bengali"
              value={captionBn}
              onChange={(e) => setCaptionBn(e.target.value)}
              placeholder="ছবির ক্যাপশন"
            />
          </div>
          <div>
            <label className="sv-label">Caption (English, Optional)</label>
            <input
              className="sv-input"
              value={captionEn}
              onChange={(e) => setCaptionEn(e.target.value)}
              placeholder="Optional caption"
            />
          </div>
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed p-7 text-center transition ${
            dragging
              ? 'border-[#C9A24B] bg-[#211C15]'
              : 'border-[rgba(201,162,75,0.38)] bg-[#11100E] hover:border-[#C9A24B]'
          }`}
        >
          <Upload className="h-6 w-6 text-[#C9A24B]" />
          <div className="mt-2 text-sm font-medium text-[#FAF6EE]">
            Drag &amp; drop photographs, video, or audio here — or click to browse
          </div>
          <div className="mt-1 text-xs text-[#9C9080]">
            JPEG, PNG, WebP (up to 10MB) · MP4/WebM video (up to 25MB) · MP3/M4A/OGG audio (up to 12MB)
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/ogg,audio/wav"
            className="hidden"
            onChange={(e) => void processFiles(e.target.files)}
          />
        </div>

        {uploading && (
          <div className="mt-3">
            <div className="flex justify-between text-xs text-[#E5C77B]">
              <span>Uploading &amp; verifying file signature...</span>
              <span className="font-mono-tabular">{progress}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full bg-[#C9A24B] transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}

        {uploadError && (
          <div className="mt-3 rounded-md border border-red-500/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">
            {uploadError}
          </div>
        )}
      </div>

      {/* Uploaded Media Library */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h4 className="text-xs font-semibold tracking-[0.14em] text-[#B6AA99] uppercase">
            Uploaded Assets ({wedding.mediaAssets.length})
          </h4>
        </div>

        {wedding.mediaAssets.length === 0 ? (
          <div className="sv-card p-8 text-center text-xs text-[#9C9080]">
            No media uploaded yet. Upload your real couple, bride, groom, or gallery photographs above.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {wedding.mediaAssets.map((asset) => {
              const isImage = asset.mimeType.startsWith('image/');
              const isVideo = asset.mimeType.startsWith('video/');
              const isAudio = asset.mimeType.startsWith('audio/');
              const isEditing = editingAssetId === asset.id;

              const assignedLabels: string[] = [];
              if (wedding.couplePhotoId === asset.id) assignedLabels.push('Couple Hero');
              if (wedding.bridePhotoId === asset.id) assignedLabels.push('Bride');
              if (wedding.groomPhotoId === asset.id) assignedLabels.push('Groom');
              if (wedding.coverVideoId === asset.id) assignedLabels.push('Invitation Video');
              if (wedding.backgroundMusicId === asset.id) assignedLabels.push('Background Music');

              return (
                <div key={asset.id} className="sv-card overflow-hidden">
                  <div className="relative h-44 bg-[#0C0B0A]">
                    {isImage ? (
                      <img
                        src={asset.url}
                        alt={asset.captionEn || asset.originalName}
                        className="h-full w-full object-cover"
                        style={{
                          objectPosition: `${isEditing ? focalX : asset.focalX}% ${isEditing ? focalY : asset.focalY}%`,
                        }}
                      />
                    ) : isVideo ? (
                      <div className="flex h-full flex-col items-center justify-center gap-2 text-[#C9A24B]">
                        <Film className="h-8 w-8" />
                        <span className="text-xs text-[#D8CFC2]">{asset.originalName}</span>
                      </div>
                    ) : isAudio ? (
                      <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-[#C9A24B]">
                        <Music className="h-8 w-8" />
                        <audio controls src={asset.url} className="w-full" />
                      </div>
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#9C9080]">
                        <ImageIcon className="h-7 w-7" />
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-[#FAF6EE]">{asset.originalName}</div>
                        <div className="mt-0.5 text-[11px] text-[#9C9080]">
                          {asset.category} · {formatBytes(asset.sizeBytes)}
                          {assignedLabels.length > 0 && ` · Active: ${assignedLabels.join(', ')}`}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleTogglePrivate(asset)}
                          title={asset.isPrivate ? 'Private (click to make visible)' : 'Visible (click to make private)'}
                          className="rounded p-1.5 text-[#B6AA99] hover:bg-white/10 hover:text-[#E5C77B]"
                        >
                          {asset.isPrivate ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(asset.id)}
                          title="Delete permanently"
                          className="rounded p-1.5 text-[#B6AA99] hover:bg-red-950/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isImage && (
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => void onPatchSlot({ couplePhotoId: asset.id })}
                          className={`rounded border px-2 py-1 transition ${
                            wedding.couplePhotoId === asset.id
                              ? 'border-[#C9A24B] bg-[#241E14] text-[#E5C77B]'
                              : 'border-white/10 text-[#B6AA99] hover:border-white/30'
                          }`}
                        >
                          Set Couple
                        </button>
                        <button
                          type="button"
                          onClick={() => void onPatchSlot({ bridePhotoId: asset.id })}
                          className={`rounded border px-2 py-1 transition ${
                            wedding.bridePhotoId === asset.id
                              ? 'border-[#C9A24B] bg-[#241E14] text-[#E5C77B]'
                              : 'border-white/10 text-[#B6AA99] hover:border-white/30'
                          }`}
                        >
                          Set Bride
                        </button>
                        <button
                          type="button"
                          onClick={() => void onPatchSlot({ groomPhotoId: asset.id })}
                          className={`rounded border px-2 py-1 transition ${
                            wedding.groomPhotoId === asset.id
                              ? 'border-[#C9A24B] bg-[#241E14] text-[#E5C77B]'
                              : 'border-white/10 text-[#B6AA99] hover:border-white/30'
                          }`}
                        >
                          Set Groom
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingAssetId(null);
                            } else {
                              setEditingAssetId(asset.id);
                              setFocalX(asset.focalX);
                              setFocalY(asset.focalY);
                            }
                          }}
                          className="rounded border border-white/10 px-2 py-1 text-[#B6AA99] hover:border-[#C9A24B] hover:text-[#E5C77B]"
                        >
                          {isEditing ? 'Cancel Crop' : 'Reposition'}
                        </button>
                      </div>
                    )}

                    {isVideo && (
                      <button
                        type="button"
                        onClick={() => void onPatchSlot({ coverVideoId: asset.id })}
                        className="rounded border border-white/10 px-2.5 py-1 text-[11px] text-[#E5C77B] hover:border-[#C9A24B]"
                      >
                        {wedding.coverVideoId === asset.id ? 'Active Invitation Video' : 'Set as Invitation Video'}
                      </button>
                    )}

                    {isAudio && (
                      <button
                        type="button"
                        onClick={() => void onPatchSlot({ backgroundMusicId: asset.id })}
                        className="rounded border border-white/10 px-2.5 py-1 text-[11px] text-[#E5C77B] hover:border-[#C9A24B]"
                      >
                        {wedding.backgroundMusicId === asset.id ? 'Active Background Music' : 'Set as Background Music'}
                      </button>
                    )}

                    {isEditing && (
                      <div className="space-y-2 rounded-md border border-[rgba(201,162,75,0.28)] bg-[#11100E] p-3">
                        <div className="flex items-center justify-between text-[11px] text-[#B6AA99]">
                          <span>Horizontal Focus (X)</span>
                          <span className="font-mono-tabular">{focalX}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={focalX}
                          onChange={(e) => setFocalX(Number(e.target.value))}
                          className="w-full accent-[#C9A24B]"
                        />
                        <div className="flex items-center justify-between text-[11px] text-[#B6AA99]">
                          <span>Vertical Focus (Y)</span>
                          <span className="font-mono-tabular">{focalY}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={focalY}
                          onChange={(e) => setFocalY(Number(e.target.value))}
                          className="w-full accent-[#C9A24B]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSaveFocal(asset.id)}
                          className="mt-1 inline-flex items-center gap-1.5 rounded bg-[#C9A24B] px-3 py-1.5 text-xs font-semibold text-[#0C0B0A]"
                        >
                          <Check className="h-3.5 w-3.5" /> Save Focal Position
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

interface RsvpTabProps {
  wedding: WeddingWorkspace;
  metrics: StudioMetrics;
  token: string | null;
  onRefresh: () => Promise<void>;
}

export function StudioRsvpAndModerationTab({ wedding, metrics, token, onRefresh }: RsvpTabProps) {
  const [guestName, setGuestName] = useState('');
  const [familySide, setFamilySide] = useState('BOTH');
  const [maxPartySize, setMaxPartySize] = useState(2);
  const [guestPhone, setGuestPhone] = useState('');
  const [guestNotes, setGuestNotes] = useState('');
  const [savingGuest, setSavingGuest] = useState(false);

  async function handleAddGuest(e: FormEvent) {
    e.preventDefault();
    if (!guestName.trim()) return;
    setSavingGuest(true);
    try {
      const res = await apiRequest('/api/studio/guests', {
        method: 'POST',
        token,
        body: {
          fullName: guestName.trim(),
          familySide,
          maxPartySize,
          phoneE164: guestPhone.trim() || undefined,
          notes: guestNotes.trim(),
          invitedCeremonyIds: wedding.events.map((ev) => ev.id),
        },
      });
      if (res.ok) {
        setGuestName('');
        setGuestPhone('');
        setGuestNotes('');
        await onRefresh();
      }
    } finally {
      setSavingGuest(false);
    }
  }

  async function handleDeleteGuest(id: string) {
    await apiRequest(`/api/studio/guests/${id}`, { method: 'DELETE', token });
    await onRefresh();
  }

  async function handleModerateBlessing(id: string, status: 'APPROVED' | 'REJECTED') {
    await apiRequest(`/api/studio/blessings/${id}`, { method: 'PATCH', token, body: { status } });
    await onRefresh();
  }

  async function handleDeleteBlessing(id: string) {
    await apiRequest(`/api/studio/blessings/${id}`, { method: 'DELETE', token });
    await onRefresh();
  }

  async function handleModerateUpload(id: string, status: 'APPROVED' | 'REJECTED') {
    await apiRequest(`/api/studio/guest-uploads/${id}`, { method: 'PATCH', token, body: { status } });
    await onRefresh();
  }

  async function handleDeleteUpload(id: string) {
    await apiRequest(`/api/studio/guest-uploads/${id}`, { method: 'DELETE', token });
    await onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Real-Time KPI Strip (Starts at 0 — Pure Database Counters) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Expected Guests', value: metrics.totalExpectedAttendees },
          { label: 'Confirmed RSVPs', value: metrics.confirmedResponses },
          { label: 'Invitation Visits', value: metrics.visits },
          { label: 'Map / Cal / WA', value: `${metrics.mapClicks}/${metrics.calendarDownloads}/${metrics.whatsappClicks}` },
        ].map((kpi) => (
          <div key={kpi.label} className="sv-card p-3.5">
            <div className="text-[11px] font-semibold tracking-wider text-[#9C9080] uppercase">{kpi.label}</div>
            <div className="font-mono-tabular mt-1.5 text-2xl font-semibold text-[#FAF6EE]">{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Ceremony-wise Attendance */}
      {metrics.ceremonyAttendance.length > 0 && (
        <div className="sv-card p-4">
          <div className="mb-3 text-xs font-semibold tracking-[0.14em] text-[#C9A24B] uppercase">
            Ceremony-Wise Confirmed Guests
          </div>
          <div className="divide-y divide-white/10 text-xs">
            {metrics.ceremonyAttendance.map((c) => (
              <div key={c.ceremonyId} className="flex items-center justify-between py-2">
                <span className="font-bengali text-[#FAF6EE]">
                  {c.titleBn} <span className="text-[#9C9080]">({c.titleEn})</span>
                </span>
                <span className="font-mono-tabular text-[#E5C77B]">
                  {c.confirmedGuests} confirmed · {c.maybeGuests} maybe
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live RSVPs Table + CSV Export */}
      <div className="sv-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-editorial text-xl text-[#FAF6EE]">Guest RSVPs ({wedding.rsvps.length})</h3>
            <p className="text-xs text-[#9C9080]">Live responses submitted through your published wedding website.</p>
          </div>
          <button
            type="button"
            onClick={() => void downloadAuthenticatedCsv('/api/studio/rsvps/export.csv', `${wedding.slug}-rsvps.csv`, token)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[rgba(201,162,75,0.4)] bg-[#1A1713] px-3 py-1.5 text-xs font-medium text-[#E5C77B] hover:border-[#C9A24B]"
          >
            <Download className="h-3.5 w-3.5" /> Export RSVPs CSV
          </button>
        </div>

        {wedding.rsvps.length === 0 ? (
          <div className="rounded-md border border-white/10 bg-[#11100E] p-6 text-center text-xs text-[#9C9080]">
            No guest RSVPs received yet. Real guest responses appear here instantly once your wedding is published.
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {wedding.rsvps.map((r) => (
              <div key={r.id} className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center">
                <div>
                  <div className="text-sm font-medium text-[#FAF6EE]">{r.guestName}</div>
                  <div className="mt-0.5 text-xs text-[#9C9080]">
                    {r.attendanceStatus} · {r.attendeeCount} guest(s)
                    {r.dietaryPreferences ? ` · ${r.dietaryPreferences}` : ''}
                  </div>
                  {r.personalMessage && (
                    <p className="mt-1 text-xs italic text-[#D8CFC2]">“{r.personalMessage}”</p>
                  )}
                </div>
                <div className="font-mono-tabular text-[11px] text-[#8E8273]">
                  {new Date(r.createdAt).toLocaleDateString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Private Family Guest List */}
      <div className="sv-card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-editorial text-xl text-[#FAF6EE]">Private Guest List ({wedding.guests.length})</h3>
            <p className="text-xs text-[#9C9080]">Organize bride &amp; groom family invitees privately.</p>
          </div>
          <button
            type="button"
            onClick={() => void downloadAuthenticatedCsv('/api/studio/guests/export.csv', `${wedding.slug}-guests.csv`, token)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-1.5 text-xs text-[#D8CFC2] hover:border-[#C9A24B]"
          >
            <Download className="h-3.5 w-3.5" /> Export Guest List
          </button>
        </div>

        <form onSubmit={handleAddGuest} className="mb-4 grid gap-2.5 sm:grid-cols-4">
          <input
            className="sv-input sm:col-span-2"
            required
            placeholder="Guest / Family Name"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
          />
          <select className="sv-input" value={familySide} onChange={(e) => setFamilySide(e.target.value)}>
            <option value="BOTH">Both Sides</option>
            <option value="BRIDE">Bride Side</option>
            <option value="GROOM">Groom Side</option>
          </select>
          <input
            type="number"
            min={1}
            max={25}
            className="sv-input font-mono-tabular"
            value={maxPartySize}
            onChange={(e) => setMaxPartySize(Number(e.target.value))}
          />
          <input
            className="sv-input font-mono-tabular sm:col-span-2"
            placeholder="Phone (+91..., optional)"
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
          />
          <input
            className="sv-input"
            placeholder="Notes (optional)"
            value={guestNotes}
            onChange={(e) => setGuestNotes(e.target.value)}
          />
          <button
            type="submit"
            disabled={savingGuest}
            className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#C9A24B] px-3 py-2 text-xs font-semibold text-[#0C0B0A] hover:bg-[#DFB962]"
          >
            <UserPlus className="h-3.5 w-3.5" /> Add Guest
          </button>
        </form>

        {wedding.guests.length > 0 && (
          <div className="divide-y divide-white/10 text-xs">
            {wedding.guests.map((g) => (
              <div key={g.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-medium text-[#FAF6EE]">{g.fullName}</span>
                  <span className="ml-2 text-[#9C9080]">
                    {g.familySide} · Party of {g.maxPartySize} {g.phoneE164 ? `· ${g.phoneE164}` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteGuest(g.id)}
                  className="text-[#9C9080] hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Blessings & Wishes Moderation */}
      <div className="sv-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Heart className="h-4 w-4 text-[#C9A24B]" />
          <h3 className="font-editorial text-xl text-[#FAF6EE]">
            Blessings &amp; Wishes Moderation ({wedding.blessings.length})
          </h3>
        </div>
        <p className="mb-4 text-xs text-[#9C9080]">
          Guest wishes stay hidden from your public invitation until you explicitly approve them.
        </p>

        {wedding.blessings.length === 0 ? (
          <div className="rounded-md border border-white/10 bg-[#11100E] p-5 text-center text-xs text-[#9C9080]">
            No blessings submitted yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {wedding.blessings.map((b) => (
              <div key={b.id} className="rounded-md border border-white/10 bg-[#11100E] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#FAF6EE]">
                      {b.authorName} {b.relation ? <span className="font-normal text-[#9C9080]">· {b.relation}</span> : null}
                    </div>
                    <p className="font-bengali mt-1 text-xs leading-relaxed text-[#D8CFC2]">{b.message}</p>
                  </div>
                  <span className="font-mono-tabular text-[10px] uppercase text-[#C9A24B]">{b.status}</span>
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  {b.status !== 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() => void handleModerateBlessing(b.id, 'APPROVED')}
                      className="inline-flex items-center gap-1 rounded bg-emerald-600/20 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-600/30"
                    >
                      <Check className="h-3 w-3" /> Approve
                    </button>
                  )}
                  {b.status !== 'REJECTED' && (
                    <button
                      type="button"
                      onClick={() => void handleModerateBlessing(b.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded bg-amber-600/20 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:bg-amber-600/30"
                    >
                      <X className="h-3 w-3" /> Hide
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleDeleteBlessing(b.id)}
                    className="inline-flex items-center gap-1 rounded bg-red-900/30 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-900/50"
                  >
                    <Trash2 className="h-3 w-3" /> Delete
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Guest Photo Upload Moderation */}
      <div className="sv-card p-5">
        <div className="mb-3 flex items-center gap-2">
          <Plus className="h-4 w-4 text-[#C9A24B]" />
          <h3 className="font-editorial text-xl text-[#FAF6EE]">
            Guest Uploaded Photographs ({wedding.guestUploads.length})
          </h3>
        </div>
        {wedding.guestUploads.length === 0 ? (
          <div className="rounded-md border border-white/10 bg-[#11100E] p-5 text-center text-xs text-[#9C9080]">
            No guest photographs submitted yet. Enable guest photo sharing in Publish &amp; Privacy settings when desired.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {wedding.guestUploads.map((gu) => (
              <div key={gu.id} className="overflow-hidden rounded-md border border-white/10 bg-[#11100E]">
                <img src={gu.mediaAsset.url} alt={gu.caption || gu.uploaderName} className="h-36 w-full object-cover" />
                <div className="p-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#FAF6EE]">{gu.uploaderName}</span>
                    <span className="font-mono-tabular text-[10px] text-[#C9A24B]">{gu.status}</span>
                  </div>
                  {gu.caption && <p className="mt-1 text-xs text-[#9C9080]">{gu.caption}</p>}
                  <div className="mt-2.5 flex gap-2">
                    {gu.status !== 'APPROVED' && (
                      <button
                        type="button"
                        onClick={() => void handleModerateUpload(gu.id, 'APPROVED')}
                        className="rounded bg-emerald-600/20 px-2.5 py-1 text-[11px] text-emerald-300"
                      >
                        Approve to Album
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDeleteUpload(gu.id)}
                      className="rounded bg-red-900/30 px-2.5 py-1 text-[11px] text-red-300"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
