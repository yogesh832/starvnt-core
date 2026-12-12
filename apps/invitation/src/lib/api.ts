import { appPath } from './appPath';
export interface ApiEnvelope<T> {
  ok: boolean;
  data: T | null;
  error: { code: string; message: string } | null;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phoneE164?: string | null;
  role: 'CLIENT' | 'VENDOR' | 'PLANNER' | 'SUPER_ADMIN';
  emailVerified: boolean;
  welcomeRewardsSeenAt?: string | null;
  vendorId?: string | null;
}

export function formatMinorCurrency(minorUnits: number, currency = 'INR'): string {
  const major = (minorUnits || 0) / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(2)}`;
  }
}

export interface ExternalProviderStatus {
  googleOAuth: { configured: boolean; requiredEnvVars: string[] };
  mobileOtp: { configured: boolean; requiredEnvVars: string[] };
  smtpEmail: { configured: boolean; requiredEnvVars: string[] };
  whatsappBusiness?: { configured: boolean; requiredEnvVars: string[] };
  paymentGateway?: {
    provider: string;
    webhookSecretConfigured: boolean;
    gatewayKeysConfigured: boolean;
    requiredEnvVars: string[];
  };
  objectStorage?: { activeAdapter: string; cloudinaryConfigured: boolean; s3Configured: boolean };
  cloudStorage?: { provider: string; configured: boolean; requiredEnvVars: string[] };
  customDomains?: { dnsSslAutomationConfigured: boolean; note: string };
}

export interface ThemePalette {
  bg: string;
  surface: string;
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
  muted: string;
  border: string;
}

export interface WeddingThemeItem {
  id: string;
  key: string;
  nameBn: string;
  nameEn: string;
  descriptionBn: string;
  descriptionEn: string;
  motifStyle: string;
  isActive: boolean;
  sortOrder: number;
  palette: ThemePalette;
}

export interface CeremonyPreset {
  ceremonyType: string;
  titleBn: string;
  titleEn: string;
  defaultDressBn: string;
  defaultDressEn: string;
}

export interface MediaAssetItem {
  id: string;
  weddingId: string;
  category: string;
  url: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  focalX: number;
  focalY: number;
  captionBn: string;
  captionEn: string;
  isPrivate: boolean;
  createdAt: string;
}

export interface CeremonyItem {
  id: string;
  ceremonyType: string;
  titleBn: string;
  titleEn: string;
  eventDateUtc: string | null;
  endDateUtc: string | null;
  venueNameBn: string;
  venueNameEn: string;
  venueAddressBn: string;
  venueAddressEn: string;
  dressCodeBn: string;
  dressCodeEn: string;
  mapsUrl: string;
  sortOrder: number;
}

export interface LoveStoryItem {
  id: string;
  titleBn: string;
  titleEn: string;
  dateLabelBn: string;
  dateLabelEn: string;
  storyBn: string;
  storyEn: string;
  mediaAssetId: string | null;
  mediaAsset?: MediaAssetItem | null;
  sortOrder: number;
}

export interface GuestItem {
  id: string;
  fullName: string;
  phoneE164: string | null;
  email: string | null;
  familySide: string;
  maxPartySize: number;
  invitedCeremonyIds: string[];
  notes: string;
  createdAt: string;
}

export interface RsvpItem {
  id: string;
  guestName: string;
  attendanceStatus: 'ATTENDING' | 'DECLINED' | 'MAYBE';
  attendeeCount: number;
  selectedCeremonyIds: string[];
  dietaryPreferences: string;
  personalMessage: string;
  channel: string;
  createdAt: string;
}

export interface BlessingItem {
  id: string;
  authorName: string;
  relation: string;
  message: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REPORTED';
  createdAt: string;
}

export interface GuestUploadItem {
  id: string;
  uploaderName: string;
  caption: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'REPORTED';
  createdAt: string;
  mediaAsset: MediaAssetItem;
}

export interface WeddingWorkspace {
  id: string;
  slug: string;
  customDomain: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
  visibility: 'PUBLIC' | 'PASSWORD_PROTECTED' | 'PRIVATE';
  accessPasswordSet: boolean;
  defaultLanguage: 'bn' | 'en';
  allowEnglishToggle: boolean;
  themeId: string;
  theme: WeddingThemeItem;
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
  weddingDateUtc: string | null;
  weddingEndUtc: string | null;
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
  familyPhoneE164: string | null;
  familyPhoneApproved: boolean;
  whatsappRsvpEnabled: boolean;
  bridePhotoId: string | null;
  groomPhotoId: string | null;
  couplePhotoId: string | null;
  coverVideoId: string | null;
  backgroundMusicId: string | null;
  allowGuestUploads: boolean;
  allowBlessings: boolean;
  events: CeremonyItem[];
  mediaAssets: MediaAssetItem[];
  loveStories: LoveStoryItem[];
  guests: GuestItem[];
  rsvps: RsvpItem[];
  blessings: BlessingItem[];
  guestUploads: GuestUploadItem[];
  subscription?: {
    plan: string;
    status: string;
    storageQuotaBytes: number;
    customDomainEnabled: boolean;
  } | null;
  updatedAt: string;
}

export interface PublishReadiness {
  ready: boolean;
  blockers: Array<{ field: string; message: string }>;
  warnings: Array<{ field: string; message: string }>;
}

export interface StudioMetrics {
  totalResponses: number;
  confirmedResponses: number;
  declinedResponses: number;
  maybeResponses: number;
  totalExpectedAttendees: number;
  ceremonyAttendance: Array<{
    ceremonyId: string;
    titleBn: string;
    titleEn: string;
    confirmedGuests: number;
    maybeGuests: number;
    declinedResponses: number;
  }>;
  visits: number;
  mapClicks: number;
  calendarDownloads: number;
  whatsappClicks: number;
  qrScans: number;
  totalBlessings: number;
  approvedBlessings: number;
  uploadedMediaCount: number;
  storageUsedBytes: number;
  storageQuotaBytes: number;
}

export interface StudioWorkspacePayload {
  wedding: WeddingWorkspace;
  liveUrl: string;
  readiness: PublishReadiness;
  metrics: StudioMetrics;
}

function isWarmupOrHtmlPayload(text: string, contentType: string | null): boolean {
  const ct = (contentType || '').toLowerCase();
  const trimmed = text.trim().toLowerCase();
  return (
    ct.includes('text/html') ||
    trimmed.startsWith('<!doctype html') ||
    trimmed.startsWith('<html') ||
    trimmed.includes('starting server...') ||
    trimmed.includes('__aistudio_warmup_failed')
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string | null;
  } = {}
): Promise<ApiEnvelope<T>> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const retryDelays = [1500, 2500, 4000];
  let lastStatus = 0;
  let lastWasWarmup = false;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const res = await fetch(appPath(path), {
        method: options.method || 'GET',
        headers,
        credentials: 'include',
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

      lastStatus = res.status;
      const text = await res.text();
      const contentType = res.headers.get('content-type');

      try {
        return JSON.parse(text) as ApiEnvelope<T>;
      } catch {
        const htmlOrWarmup = isWarmupOrHtmlPayload(text, contentType);
        lastWasWarmup = htmlOrWarmup;
        const transient = htmlOrWarmup || res.status === 502 || res.status === 503 || res.status === 504;
        if (transient && attempt < retryDelays.length) {
          await sleep(retryDelays[attempt]);
          continue;
        }
        return {
          ok: false,
          data: null,
          error: {
            code: htmlOrWarmup ? 'SERVER_STARTING' : 'INVALID_RESPONSE',
            message: htmlOrWarmup
              ? 'The server is waking up or restarting. Please wait a few seconds and try again.'
              : `Unexpected response from server (HTTP ${res.status}). Please try again.`,
          },
        };
      }
    } catch {
      if (attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }
      return {
        ok: false,
        data: null,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Unable to reach the server right now. Please check your connection and try again.',
        },
      };
    }
  }

  return {
    ok: false,
    data: null,
    error: {
      code: lastWasWarmup ? 'SERVER_STARTING' : 'REQUEST_FAILED',
      message: lastWasWarmup
        ? 'The server is waking up or restarting. Please wait a few seconds and try again.'
        : `Request failed (HTTP ${lastStatus || 503}). Please try again.`,
    },
  };
}

export async function apiFetchHtml(
  path: string,
  token?: string | null
): Promise<{ ok: boolean; html: string | null; error: string | null }> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const retryDelays = [1500, 2500];
  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const res = await fetch(appPath(path), { headers, credentials: 'include' });
      const text = await res.text();
      const lower = text.toLowerCase();
      const isWarmup = lower.includes('starting server...') || lower.includes('__aistudio_warmup_failed');
      if ((isWarmup || res.status === 502 || res.status === 503 || res.status === 504) && attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }
      if (!res.ok || isWarmup) {
        return {
          ok: false,
          html: null,
          error: isWarmup
            ? 'Preview server is starting up. Click refresh in a moment.'
            : `Unable to load live preview (HTTP ${res.status}).`,
        };
      }
      return { ok: true, html: text, error: null };
    } catch {
      if (attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }
      return { ok: false, html: null, error: 'Network error while loading preview.' };
    }
  }
  return { ok: false, html: null, error: 'Unable to load preview.' };
}

export async function downloadAuthenticatedCsv(path: string, filename: string, token?: string | null): Promise<void> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(appPath(path), { headers, credentials: 'include' });
  if (!res.ok) throw new Error('Unable to download CSV export.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Automatic client-side image compression via HTML5 <canvas> before upload.
 * Keeps crisp portrait quality while capping width at 1920px and reducing file size for fast WhatsApp/mobile delivery.
 */
export async function compressImageFile(file: File, maxDimension = 1920, quality = 0.85): Promise<File> {
  if (!file.type.startsWith('image/') || file.size < 250 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(file);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const outputMime = file.type === 'image/png' ? 'image/webp' : 'image/jpeg';
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) return resolve(file);
          const ext = outputMime === 'image/webp' ? '.webp' : '.jpg';
          const baseName = file.name.replace(/\.[^.]+$/, '');
          resolve(new File([blob], `${baseName}${ext}`, { type: outputMime }));
        },
        outputMime,
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export function uploadFileWithProgress<T>(
  url: string,
  formData: FormData,
  token: string | null,
  onProgress: (percent: number) => void
): Promise<ApiEnvelope<T>> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        onProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };
    xhr.onload = () => {
      try {
        resolve(JSON.parse(xhr.responseText) as ApiEnvelope<T>);
      } catch {
        const warmup = isWarmupOrHtmlPayload(xhr.responseText || '', xhr.getResponseHeader('content-type'));
        resolve({
          ok: false,
          data: null,
          error: {
            code: warmup ? 'SERVER_STARTING' : 'UPLOAD_ERROR',
            message: warmup
              ? 'The server is waking up. Please wait a few seconds and retry the upload.'
              : 'Upload failed. Please try again.',
          },
        });
      }
    };
    xhr.onerror = () => {
      resolve({ ok: false, data: null, error: { code: 'NETWORK_ERROR', message: 'Network error during upload.' } });
    };
    xhr.send(formData);
  });
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// ============================================================================
// STARVNT EVENTVERSE AI — v1 UNIVERSAL MULTILINGUAL MULTI-EVENT TYPES
// ============================================================================
export interface CategoryFieldDef {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select';
  required?: boolean;
  translatable?: boolean;
  placeholder?: string;
  options?: string[];
}

export interface EventCategoryDef {
  key: string;
  group: 'PERSONAL' | 'CORPORATE' | 'ENTERTAINMENT' | 'CUSTOM';
  label: string;
  description: string;
  rsvpMode: 'PERSONAL_RSVP' | 'CORPORATE_REGISTRATION' | 'ENTERTAINMENT_TICKETS';
  ticketingEligible: boolean;
  defaultThemeFamily: 'WEDDING' | 'BIRTHDAY' | 'ANNIVERSARY' | 'CORPORATE' | 'ENTERTAINMENT' | 'UNIVERSAL';
  defaultTone: string;
  defaultSections: string[];
  fields: CategoryFieldDef[];
  popular?: boolean;
  childPrivacyNote?: boolean;
}

export interface EventThemeDef {
  key: string;
  family: 'WEDDING' | 'BIRTHDAY' | 'ANNIVERSARY' | 'CORPORATE' | 'ENTERTAINMENT' | 'UNIVERSAL';
  name: string;
  description: string;
  tokens: {
    bg: string;
    surface: string;
    primary: string;
    secondary: string;
    accent: string;
    ink: string;
    muted: string;
    border: string;
    fontDisplay: string;
    fontBody: string;
    radius: string;
    motif: string;
  };
}

export interface LocaleDef {
  code: string;
  nameEn: string;
  nativeName: string;
  region: 'INDIAN' | 'INTERNATIONAL';
  dir: 'ltr' | 'rtl';
  bcp47: string;
}

export interface EventVerseMeta {
  categories: EventCategoryDef[];
  sections: Array<{ key: string; label: string }>;
  themes: EventThemeDef[];
  locales: LocaleDef[];
  translationModes: Array<{ key: 'ACCURATE' | 'NATIVE' | 'CREATIVE' | 'BILINGUAL'; label: string; desc: string }>;
  writingTones: string[];
  ai: {
    activeProvider: string;
    activeModel: string;
    geminiConfigured: boolean;
    openaiConfigured: boolean;
  };
  integrations?: {
    paymentsConfigured: boolean;
    whatsappApiConfigured: boolean;
    smtpConfigured: boolean;
  };
}

export interface EventSummaryItem {
  id: string;
  slug: string;
  categoryKey: string;
  status: string;
  visibility: string;
  titleEn: string;
  subtitleEn: string;
  startUtc: string | null;
  venueName: string;
  themeKey: string;
  defaultLocale: string;
  enabledLocales: string[];
  liveUrl: string;
  counts: { registrations: number; guests: number; translations: number; mediaAssets: number };
  totalVisits: number;
  totalCheckIns: number;
  updatedAt: string;
}

export interface EventTranslationRow {
  id: string;
  locale: string;
  fieldKey: string;
  sourceRevision: number;
  sourceText: string;
  generatedText: string;
  approvedText: string | null;
  translationMode: string;
  tone: string;
  status: 'PENDING' | 'GENERATED' | 'NEEDS_REVIEW' | 'APPROVED' | 'OUTDATED' | 'FAILED';
  isManualEdit: boolean;
  approvedAt: string | null;
}

export interface EventGlossaryRow {
  id: string;
  locale: string;
  sourceTerm: string;
  approvedSpelling: string;
}

export interface EventScheduleRow {
  id: string;
  titleEn: string;
  descriptionEn: string;
  startUtc: string | null;
  endUtc: string | null;
  venueName: string;
  dressCodeEn: string;
  mapsUrl: string;
}

export interface EventParticipantRow {
  id: string;
  roleType: string;
  name: string;
  designationEn: string;
  bioEn: string;
  mediaAssetId: string | null;
}

export interface EventMediaRow {
  id: string;
  category: string;
  url: string;
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  focalX: number;
  focalY: number;
  captionEn: string;
  isPrivate: boolean;
}

export interface EventGuestRow {
  id: string;
  fullName: string;
  email: string | null;
  phoneE164: string | null;
  guestGroup: string;
  preferredLocale: string;
  maxPartySize: number;
  inviteToken: string;
  seatingLabel: string;
  hotelInfo: string;
  travelInfo: string;
  notes: string;
}

export interface EventTicketRow {
  id: string;
  name: string;
  description: string;
  priceMinorUnits: number;
  currency: string;
  capacity: number;
  soldCount: number;
}

export interface EventRegistrationRow {
  id: string;
  guestName: string;
  email: string;
  phoneE164: string | null;
  company: string;
  designation: string;
  attendanceStatus: string;
  attendeeCount: number;
  dietaryPreferences: string;
  personalMessage: string;
  submittedLocale: string;
  checkInToken: string;
  checkedInAt: string | null;
  createdAt: string;
  ticketType?: { name: string } | null;
}

export interface EventMessageRow {
  id: string;
  authorName: string;
  relation: string;
  message: string;
  locale: string;
  status: string;
  createdAt: string;
}

export interface EventTaskRow {
  id: string;
  title: string;
  assignee: string;
  dueDateUtc: string | null;
  status: 'TODO' | 'IN_PROGRESS' | 'DONE';
}

export interface EventBudgetRow {
  id: string;
  category: string;
  vendorName: string;
  estimatedMinor: number;
  actualMinor: number;
  paidMinor: number;
  notes: string;
}

export interface EventRevisionRow {
  id: string;
  revisionNum: number;
  note: string;
  createdAt: string;
}

export interface EventDetailPayload {
  event: {
    id: string;
    slug: string;
    categoryKey: string;
    status: string;
    visibility: 'PUBLIC' | 'UNLISTED' | 'PASSWORD_PROTECTED' | 'PRIVATE';
    hasPassword: boolean;
    titleEn: string;
    subtitleEn: string;
    descriptionEn: string;
    welcomeMessageEn: string;
    thankYouMessageEn: string;
    hostNameEn: string;
    categoryData: Record<string, string>;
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
    rsvpCapacity: number | null;
    allowGuestMessages: boolean;
    allowGuestUploads: boolean;
    allowConcierge: boolean;
    ticketingEnabled: boolean;
    currency: string;
    themeKey: string;
    themeOverrides: Record<string, string>;
    sections: Array<{ key: string; enabled: boolean }>;
    coverMediaId: string | null;
    defaultLocale: string;
    enabledLocales: string[];
    preferredTone: string;
    sourceRevision: number;
    publishedRevision: number;
    scheduleItems: EventScheduleRow[];
    participants: EventParticipantRow[];
    mediaAssets: EventMediaRow[];
    translations: EventTranslationRow[];
    glossaries: EventGlossaryRow[];
    revisions: EventRevisionRow[];
    guests: EventGuestRow[];
    ticketTypes: EventTicketRow[];
    registrations: EventRegistrationRow[];
    guestMessages: EventMessageRow[];
    tasks: EventTaskRow[];
    budgetItems: EventBudgetRow[];
  };
  category: EventCategoryDef;
  readiness: { ready: boolean; blockers: string[]; warnings: string[]; percent: number };
  liveUrl: string;
  localizedUrls: Array<{ locale: string; url: string }>;
  metrics: {
    totalRegistrations: number;
    confirmedHeadcount: number;
    checkedInCount: number;
    remainingCapacity: number | null;
    totalVisits: number;
    totalBudgetEstimatedMinor: number;
    totalBudgetActualMinor: number;
    totalBudgetPaidMinor: number;
  };
}

export interface ExtractedEventPayload {
  categoryKey: string;
  titleEn: string;
  subtitleEn: string;
  descriptionEn: string;
  welcomeMessageEn: string;
  hostNameEn: string;
  startIso: string | null;
  venueName: string;
  venueAddress: string;
  recommendedThemeKey: string;
  recommendedTone: string;
  categoryData: Record<string, string>;
  scheduleItems: Array<{ titleEn: string; descriptionEn: string; startIso: string | null; venueName: string; dressCodeEn: string }>;
  missingRequiredFields: string[];
  followUpQuestions: string[];
  uncertainFields?: string[];
}

// Convenience throwing helpers used by STARVNT INVITE local sync & components
export async function apiFetch<T>(
  path: string,
  init: { method?: string; body?: string; token?: string | null } = {}
): Promise<T> {
  const token = init.token ?? (typeof window !== 'undefined' ? window.localStorage.getItem('starvnt_token') : null);
  const parsedBody = init.body ? JSON.parse(init.body) : undefined;
  const env = await apiRequest<T>(path, { method: init.method || 'GET', body: parsedBody, token });
  if (!env.ok || env.data == null) {
    throw new Error(env.error?.message || 'Request failed.');
  }
  return env.data;
}

export async function apiUpload<T>(
  path: string,
  formData: FormData,
  tokenOverride?: string | null,
  onProgress?: (pct: number) => void
): Promise<T> {
  const token = tokenOverride ?? (typeof window !== 'undefined' ? window.localStorage.getItem('starvnt_token') : null);
  const env = await uploadFileWithProgress<T>(path, formData, token, onProgress || (() => {}));
  if (!env.ok || env.data == null) {
    throw new Error(env.error?.message || 'Upload failed.');
  }
  return env.data;
}


