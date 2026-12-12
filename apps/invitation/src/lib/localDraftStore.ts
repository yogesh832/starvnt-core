import { apiFetch, apiUpload } from './api';

export type DraftSyncStatus =
  | 'idle'
  | 'saving'
  | 'saved_local'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'sync_failed';

export interface LocalScheduleItem {
  id: string;
  titleEn: string;
  descriptionEn: string;
  startUtc: string | null;
  endUtc: string | null;
  venueName: string;
  dressCodeEn: string;
}

export interface LocalInvitationDraft {
  clientDraftId: string;
  syncedEventId: string | null;
  step: number; // 1..7
  categoryKey: string;
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  welcomeMessageEn: string;
  thankYouMessageEn: string;
  hostNameEn: string;
  startUtc: string; // ISO or empty
  endUtc: string;
  displayTimezone: string;
  venueName: string;
  venueAddress: string;
  venueMapsUrl: string;
  isVirtual: boolean;
  contactLabel: string;
  contactPhoneE164: string;
  contactPhoneApproved: boolean;
  contactEmail: string;
  categoryData: Record<string, string>;
  scheduleItems: LocalScheduleItem[];
  themeKey: string;
  themeOverrides: Record<string, string>;
  reducedMotion: boolean;
  defaultLocale: string;
  enabledLocales: string[];
  visibility: 'PUBLIC' | 'UNLISTED' | 'PASSWORD_PROTECTED' | 'PRIVATE';
  slug: string;
  sections: Array<{ key: string; enabled: boolean }>;
  updatedAt: number;
  expiresAt: number;
}

export interface LocalDraftMediaItem {
  id: string;
  clientDraftId: string;
  category: 'COVER' | 'GALLERY' | 'VIDEO' | 'AUDIO';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  captionEn: string;
  focalX: number;
  focalY: number;
  sortOrder: number;
  blob: Blob;
  createdAt: number;
}

const DB_NAME = 'starvnt_invite_drafts_v1';
const DB_VERSION = 1;
const STORE_DRAFTS = 'drafts';
const STORE_MEDIA = 'draftMedia';
const ACTIVE_KEY_LS = 'starvnt_invite_active_draft_id';
const FALLBACK_LS_PREFIX = 'starvnt_invite_fallback_draft_';
const DEFAULT_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

function generateDraftId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `draft_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  }
  return `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyLocalDraft(overrides?: Partial<LocalInvitationDraft>): LocalInvitationDraft {
  const now = Date.now();
  const tz =
    typeof Intl !== 'undefined' && Intl.DateTimeFormat().resolvedOptions().timeZone
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : 'Asia/Kolkata';

  return {
    clientDraftId: generateDraftId(),
    syncedEventId: null,
    step: 1,
    categoryKey: 'wedding',
    titleEn: '',
    subtitleEn: '',
    descriptionEn: '',
    welcomeMessageEn: '',
    thankYouMessageEn: '',
    hostNameEn: '',
    startUtc: '',
    endUtc: '',
    displayTimezone: tz,
    venueName: '',
    venueAddress: '',
    venueMapsUrl: '',
    isVirtual: false,
    contactLabel: '',
    contactPhoneE164: '',
    contactPhoneApproved: false,
    contactEmail: '',
    categoryData: {},
    scheduleItems: [],
    themeKey: 'royal-bengal',
    themeOverrides: {},
    reducedMotion: false,
    defaultLocale: 'en',
    enabledLocales: ['en'],
    visibility: 'UNLISTED', // Privacy-first default
    slug: '',
    sections: [],
    updatedAt: now,
    expiresAt: now + DEFAULT_TTL_MS,
    ...overrides,
  };
}

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_DRAFTS)) {
          db.createObjectStore(STORE_DRAFTS, { keyPath: 'clientDraftId' });
        }
        if (!db.objectStoreNames.contains(STORE_MEDIA)) {
          const store = db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
          store.createIndex('byDraft', 'clientDraftId', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function purgeExpiredDrafts(): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  const now = Date.now();
  try {
    const tx = db.transaction([STORE_DRAFTS, STORE_MEDIA], 'readwrite');
    const draftStore = tx.objectStore(STORE_DRAFTS);
    const mediaStore = tx.objectStore(STORE_MEDIA);
    const mediaIndex = mediaStore.index('byDraft');

    await new Promise<void>((resolve) => {
      const req = draftStore.getAll();
      req.onsuccess = () => {
        const all = (req.result || []) as LocalInvitationDraft[];
        for (const d of all) {
          if (d.expiresAt && d.expiresAt < now) {
            draftStore.delete(d.clientDraftId);
            const mReq = mediaIndex.getAllKeys(d.clientDraftId);
            mReq.onsuccess = () => {
              for (const k of mReq.result || []) {
                mediaStore.delete(k);
              }
            };
          }
        }
        resolve();
      };
      req.onerror = () => resolve();
    });
  } catch {
    // ignore storage errors
  } finally {
    db.close();
  }
}

export async function saveLocalDraft(draft: LocalInvitationDraft): Promise<LocalInvitationDraft> {
  const now = Date.now();
  const clean: LocalInvitationDraft = {
    ...draft,
    updatedAt: now,
    expiresAt: now + DEFAULT_TTL_MS,
  };

  try {
    window.localStorage.setItem(ACTIVE_KEY_LS, clean.clientDraftId);
  } catch {
    // ignore
  }

  const db = await openDraftDb();
  if (!db) {
    try {
      window.localStorage.setItem(`${FALLBACK_LS_PREFIX}${clean.clientDraftId}`, JSON.stringify(clean));
    } catch {
      // ignore
    }
    return clean;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_DRAFTS, 'readwrite');
      tx.objectStore(STORE_DRAFTS).put(clean);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  return clean;
}

export async function loadActiveLocalDraft(): Promise<LocalInvitationDraft | null> {
  await purgeExpiredDrafts();
  let activeId: string | null = null;
  try {
    activeId = window.localStorage.getItem(ACTIVE_KEY_LS);
  } catch {
    activeId = null;
  }

  const db = await openDraftDb();
  if (!db) {
    if (!activeId) return null;
    try {
      const raw = window.localStorage.getItem(`${FALLBACK_LS_PREFIX}${activeId}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalInvitationDraft;
      return parsed.expiresAt > Date.now() ? parsed : null;
    } catch {
      return null;
    }
  }

  try {
    return await new Promise<LocalInvitationDraft | null>((resolve) => {
      const tx = db.transaction(STORE_DRAFTS, 'readonly');
      const store = tx.objectStore(STORE_DRAFTS);
      if (activeId) {
        const req = store.get(activeId);
        req.onsuccess = () => {
          if (req.result) {
            resolve(req.result as LocalInvitationDraft);
            return;
          }
          const allReq = store.getAll();
          allReq.onsuccess = () => {
            const list = ((allReq.result || []) as LocalInvitationDraft[]).sort((a, b) => b.updatedAt - a.updatedAt);
            resolve(list[0] || null);
          };
          allReq.onerror = () => resolve(null);
        };
        req.onerror = () => resolve(null);
      } else {
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const list = ((allReq.result || []) as LocalInvitationDraft[]).sort((a, b) => b.updatedAt - a.updatedAt);
          resolve(list[0] || null);
        };
        allReq.onerror = () => resolve(null);
      }
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalDraft(clientDraftId: string): Promise<void> {
  try {
    if (window.localStorage.getItem(ACTIVE_KEY_LS) === clientDraftId) {
      window.localStorage.removeItem(ACTIVE_KEY_LS);
    }
    window.localStorage.removeItem(`${FALLBACK_LS_PREFIX}${clientDraftId}`);
  } catch {
    // ignore
  }

  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_DRAFTS, STORE_MEDIA], 'readwrite');
      tx.objectStore(STORE_DRAFTS).delete(clientDraftId);
      const mediaStore = tx.objectStore(STORE_MEDIA);
      const idx = mediaStore.index('byDraft');
      const req = idx.getAllKeys(clientDraftId);
      req.onsuccess = () => {
        for (const k of req.result || []) {
          mediaStore.delete(k);
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function saveLocalMediaBlob(item: Omit<LocalDraftMediaItem, 'id' | 'createdAt'>): Promise<LocalDraftMediaItem> {
  const full: LocalDraftMediaItem = {
    ...item,
    id: `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };

  const db = await openDraftDb();
  if (!db) {
    throw new Error('Browser storage unavailable for offline media queueing. Sign in to upload directly.');
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
  return full;
}

export async function listLocalMediaBlobs(clientDraftId: string): Promise<LocalDraftMediaItem[]> {
  const db = await openDraftDb();
  if (!db) return [];
  try {
    return await new Promise<LocalDraftMediaItem[]>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const idx = tx.objectStore(STORE_MEDIA).index('byDraft');
      const req = idx.getAll(clientDraftId);
      req.onsuccess = () => {
        const rows = ((req.result || []) as LocalDraftMediaItem[]).sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt - b.createdAt);
        resolve(rows);
      };
      req.onerror = () => resolve([]);
    });
  } finally {
    db.close();
  }
}

export async function updateLocalMediaBlobMeta(
  id: string,
  patch: Partial<Pick<LocalDraftMediaItem, 'captionEn' | 'focalX' | 'focalY' | 'category' | 'sortOrder'>>
): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      const store = tx.objectStore(STORE_MEDIA);
      const req = store.get(id);
      req.onsuccess = () => {
        if (req.result) {
          store.put({ ...req.result, ...patch });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function deleteLocalMediaBlob(id: string): Promise<void> {
  const db = await openDraftDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } finally {
    db.close();
  }
}

/**
 * Compresses oversized images client-side (max 1920px, JPEG/WebP quality 0.85) before saving or uploading.
 * Videos and audio files are returned unchanged.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 450 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 1920;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const outName = file.name.replace(/\.[^.]+$/, '.jpg');
          resolve(new File([blob], outName, { type: 'image/jpeg' }));
        },
        'image/jpeg',
        0.85
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export interface SyncLocalDraftResult {
  eventId: string;
  slug: string;
  canonicalUrl: string;
  uploadedMediaCount: number;
  failedMediaCount: number;
  readiness: { ready: boolean; blockers: string[]; warnings: string[]; percent: number };
}

/**
 * Idempotently syncs a local IndexedDB draft + queued media blobs to the authenticated host's cloud account.
 * Removes temporary local media blobs immediately after each verified cloud upload.
 */
export async function syncLocalDraftToCloud(
  draft: LocalInvitationDraft,
  options?: {
    token?: string | null;
    overwriteConfirmed?: boolean;
    onMediaProgress?: (uploaded: number, total: number) => void;
  }
): Promise<SyncLocalDraftResult> {
  const payload = {
    clientDraftId: draft.clientDraftId,
    existingEventId: draft.syncedEventId || undefined,
    overwriteConfirmed: options?.overwriteConfirmed,
    categoryKey: draft.categoryKey,
    titleEn: draft.titleEn,
    subtitleEn: draft.subtitleEn,
    descriptionEn: draft.descriptionEn,
    welcomeMessageEn: draft.welcomeMessageEn,
    thankYouMessageEn: draft.thankYouMessageEn,
    hostNameEn: draft.hostNameEn,
    startUtc: draft.startUtc ? new Date(draft.startUtc).toISOString() : null,
    endUtc: draft.endUtc ? new Date(draft.endUtc).toISOString() : null,
    displayTimezone: draft.displayTimezone,
    venueName: draft.venueName,
    venueAddress: draft.venueAddress,
    venueMapsUrl: draft.venueMapsUrl,
    isVirtual: draft.isVirtual,
    contactLabel: draft.contactLabel,
    contactPhoneE164: draft.contactPhoneE164 || null,
    contactPhoneApproved: draft.contactPhoneApproved,
    contactEmail: draft.contactEmail,
    themeKey: draft.themeKey,
    themeOverrides: draft.themeOverrides,
    reducedMotion: draft.reducedMotion,
    defaultLocale: draft.defaultLocale,
    enabledLocales: draft.enabledLocales,
    visibility: draft.visibility,
    slug: draft.slug || undefined,
    categoryData: draft.categoryData,
    sections: draft.sections.length > 0 ? draft.sections : undefined,
    scheduleItems: draft.scheduleItems
      .filter((s) => s.titleEn.trim())
      .map((s) => ({
        titleEn: s.titleEn,
        descriptionEn: s.descriptionEn,
        startUtc: s.startUtc ? new Date(s.startUtc).toISOString() : null,
        endUtc: s.endUtc ? new Date(s.endUtc).toISOString() : null,
        venueName: s.venueName,
        dressCodeEn: s.dressCodeEn,
      })),
  };

  const syncRes = await apiFetch<{
    created: boolean;
    event: { id: string; slug: string };
    canonicalUrl: string;
    readiness: { ready: boolean; blockers: string[]; warnings: string[]; percent: number };
  }>('/api/v1/invitations/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
    token: options?.token ?? null,
  });

  const eventId = syncRes.event.id;
  const pendingMedia = await listLocalMediaBlobs(draft.clientDraftId);
  let uploadedMediaCount = 0;
  let failedMediaCount = 0;

  for (let i = 0; i < pendingMedia.length; i++) {
    const item = pendingMedia[i];
    try {
      const formData = new FormData();
      const file = new File([item.blob], item.fileName, { type: item.mimeType });
      formData.append('file', file);
      formData.append('category', item.category);
      formData.append('captionEn', item.captionEn || '');
      formData.append('focalX', String(item.focalX));
      formData.append('focalY', String(item.focalY));

      await apiUpload(`/api/v1/events/${encodeURIComponent(eventId)}/media`, formData, options?.token ?? null);
      // Clear local blob immediately upon verified cloud upload
      await deleteLocalMediaBlob(item.id);
      uploadedMediaCount++;
      options?.onMediaProgress?.(uploadedMediaCount, pendingMedia.length);
    } catch {
      failedMediaCount++;
    }
  }

  // Persist syncedEventId back to local draft so future edits update the same event idempotently
  await saveLocalDraft({
    ...draft,
    syncedEventId: eventId,
    slug: syncRes.event.slug,
  });

  return {
    eventId,
    slug: syncRes.event.slug,
    canonicalUrl: syncRes.canonicalUrl,
    uploadedMediaCount,
    failedMediaCount,
    readiness: syncRes.readiness,
  };
}
