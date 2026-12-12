import { z } from 'zod';
import type { Wedding, WeddingEvent } from '@prisma/client';

export const E164_REGEX = /^\+[1-9]\d{7,14}$/;
export const SLUG_REGEX = /^[a-z0-9][a-z0-9-]{2,62}[a-z0-9]$/;

const DUMMY_PHONES = new Set([
  '+910000000000',
  '+919999999999',
  '+911234567890',
  '+919876543210',
  '+10000000000',
  '+19999999999',
]);

const PLACEHOLDER_REGEX = /\b(XXXX|TODO|TBD|LOREM|IPSUM|PLACEHOLDER)\b/i;

export const SafeUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => v === '' || /^https?:\/\//i.test(v),
    'Must be a valid http:// or https:// URL'
  );

export const RegisterClientSchema = z.object({
  name: z.string().trim().min(2, 'Full name is required').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  phoneE164: z.string().trim().regex(E164_REGEX, 'Use international format like +919830123456').optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  desiredSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(SLUG_REGEX, 'Slug must be 4–64 chars: lowercase letters, numbers, and hyphens')
    .optional()
    .or(z.literal('')),
});

export const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(128),
});

export const ProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phoneE164: z.string().trim().regex(E164_REGEX).nullable().optional().or(z.literal('')),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(8).max(128).optional(),
});

export const WeddingUpdateSchema = z.object({
  slug: z.string().trim().toLowerCase().regex(SLUG_REGEX, 'Invalid URL slug').optional(),
  themeId: z.string().min(1).optional(),
  defaultLanguage: z.enum(['bn', 'en']).optional(),
  allowEnglishToggle: z.boolean().optional(),
  visibility: z.enum(['PUBLIC', 'PASSWORD_PROTECTED', 'PRIVATE']).optional(),
  accessPassword: z.string().min(4, 'Wedding password must be at least 4 characters').max(64).nullable().optional(),

  brideNameBn: z.string().trim().max(120).optional(),
  brideNameEn: z.string().trim().max(120).optional(),
  brideParentsBn: z.string().trim().max(240).optional(),
  brideParentsEn: z.string().trim().max(240).optional(),
  brideBioBn: z.string().trim().max(1000).optional(),
  brideBioEn: z.string().trim().max(1000).optional(),
  bridePhotoId: z.string().nullable().optional(),

  groomNameBn: z.string().trim().max(120).optional(),
  groomNameEn: z.string().trim().max(120).optional(),
  groomParentsBn: z.string().trim().max(240).optional(),
  groomParentsEn: z.string().trim().max(240).optional(),
  groomBioBn: z.string().trim().max(1000).optional(),
  groomBioEn: z.string().trim().max(1000).optional(),
  groomPhotoId: z.string().nullable().optional(),

  couplePhotoId: z.string().nullable().optional(),
  coverVideoId: z.string().nullable().optional(),
  backgroundMusicId: z.string().nullable().optional(),

  familyInfoBn: z.string().trim().max(1200).optional(),
  familyInfoEn: z.string().trim().max(1200).optional(),
  invitationMessageBn: z.string().trim().max(1200).optional(),
  invitationMessageEn: z.string().trim().max(1200).optional(),
  blessingsVerseBn: z.string().trim().max(600).optional(),
  blessingsVerseEn: z.string().trim().max(600).optional(),
  thankYouMessageBn: z.string().trim().max(1000).optional(),
  thankYouMessageEn: z.string().trim().max(1000).optional(),

  weddingDateUtc: z.string().datetime().nullable().optional().or(z.literal('')),
  weddingEndUtc: z.string().datetime().nullable().optional().or(z.literal('')),
  displayTimezone: z.string().trim().min(2).max(80).optional(),
  lagnaTextBn: z.string().trim().max(240).optional(),
  lagnaTextEn: z.string().trim().max(240).optional(),

  venueNameBn: z.string().trim().max(160).optional(),
  venueNameEn: z.string().trim().max(160).optional(),
  venueAddressBn: z.string().trim().max(400).optional(),
  venueAddressEn: z.string().trim().max(400).optional(),
  venueMapsUrl: SafeUrlSchema.optional(),
  receptionDetailsBn: z.string().trim().max(600).optional(),
  receptionDetailsEn: z.string().trim().max(600).optional(),

  familyContactLabelBn: z.string().trim().max(120).optional(),
  familyContactLabelEn: z.string().trim().max(120).optional(),
  familyPhoneE164: z.string().trim().max(24).nullable().optional(),
  familyPhoneApproved: z.boolean().optional(),
  whatsappRsvpEnabled: z.boolean().optional(),

  allowGuestUploads: z.boolean().optional(),
  allowBlessings: z.boolean().optional(),
});

export const CeremonySchema = z.object({
  ceremonyType: z.string().trim().min(1).max(40).default('CUSTOM'),
  titleBn: z.string().trim().min(1, 'Bengali ceremony title is required').max(120),
  titleEn: z.string().trim().max(120).optional().default(''),
  eventDateUtc: z.string().datetime().nullable().optional().or(z.literal('')),
  endDateUtc: z.string().datetime().nullable().optional().or(z.literal('')),
  venueNameBn: z.string().trim().max(160).optional().default(''),
  venueNameEn: z.string().trim().max(160).optional().default(''),
  venueAddressBn: z.string().trim().max(400).optional().default(''),
  venueAddressEn: z.string().trim().max(400).optional().default(''),
  dressCodeBn: z.string().trim().max(160).optional().default(''),
  dressCodeEn: z.string().trim().max(160).optional().default(''),
  mapsUrl: SafeUrlSchema.optional().default(''),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export const LoveStorySchema = z.object({
  titleBn: z.string().trim().min(1, 'Milestone title is required').max(140),
  titleEn: z.string().trim().max(140).optional().default(''),
  dateLabelBn: z.string().trim().max(80).optional().default(''),
  dateLabelEn: z.string().trim().max(80).optional().default(''),
  storyBn: z.string().trim().max(1200).optional().default(''),
  storyEn: z.string().trim().max(1200).optional().default(''),
  mediaAssetId: z.string().nullable().optional(),
  sortOrder: z.number().int().min(0).max(100).optional(),
});

export const GuestCreateSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phoneE164: z.string().trim().regex(E164_REGEX).optional().or(z.literal('')),
  email: z.string().trim().email().optional().or(z.literal('')),
  familySide: z.enum(['BRIDE', 'GROOM', 'BOTH']).optional().default('BOTH'),
  maxPartySize: z.number().int().min(1).max(20).optional().default(2),
  invitedCeremonyIds: z.array(z.string()).optional().default([]),
  notes: z.string().trim().max(400).optional().default(''),
});

export const PublicRsvpSchema = z.object({
  guestName: z.string().trim().min(2, 'Please enter your name').max(120),
  attendanceStatus: z.enum(['ATTENDING', 'DECLINED', 'MAYBE']),
  attendeeCount: z.number().int().min(1).max(25).default(1),
  selectedCeremonyIds: z.array(z.string().max(64)).max(20).optional().default([]),
  dietaryPreferences: z.string().trim().max(300).optional().default(''),
  personalMessage: z.string().trim().max(600).optional().default(''),
  channel: z.enum(['WEB_FORM', 'WHATSAPP']).optional().default('WEB_FORM'),
  website: z.string().optional(), // Bot honeypot
});

export const PublicBlessingSchema = z.object({
  authorName: z.string().trim().min(2, 'Please enter your name').max(100),
  relation: z.string().trim().max(80).optional().default(''),
  message: z.string().trim().min(3, 'Please write a short blessing').max(600),
  website: z.string().optional(),
});

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function isValidIanaTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isDummyPhone(phone: string): boolean {
  const cleaned = phone.trim();
  if (DUMMY_PHONES.has(cleaned)) return true;
  const digits = cleaned.replace(/^\+/, '');
  const tail = digits.slice(-8);
  if (/^(\d)\1+$/.test(tail)) return true;
  if ('0123456789'.includes(tail) || '9876543210'.includes(tail)) return true;
  return false;
}

export interface ReadinessItem {
  field: string;
  code: string;
  message: string;
}

export interface WeddingPublishReadiness {
  ready: boolean;
  blockers: ReadinessItem[];
  warnings: ReadinessItem[];
}

export function evaluateWeddingPublishReadiness(
  wedding: Wedding & { events?: WeddingEvent[] }
): WeddingPublishReadiness {
  const blockers: ReadinessItem[] = [];
  const warnings: ReadinessItem[] = [];

  const hasBride = Boolean(wedding.brideNameBn.trim() || wedding.brideNameEn.trim());
  const hasGroom = Boolean(wedding.groomNameBn.trim() || wedding.groomNameEn.trim());
  if (!hasBride) {
    blockers.push({
      field: 'brideNameBn',
      code: 'MISSING_BRIDE_NAME',
      message: 'Enter the bride’s real name (Bengali or English) before publishing.',
    });
  }
  if (!hasGroom) {
    blockers.push({
      field: 'groomNameBn',
      code: 'MISSING_GROOM_NAME',
      message: 'Enter the groom’s real name (Bengali or English) before publishing.',
    });
  }

  if (!wedding.weddingDateUtc) {
    blockers.push({
      field: 'weddingDateUtc',
      code: 'MISSING_WEDDING_DATE',
      message: 'Set the actual wedding date and time before publishing.',
    });
  }

  if (!isValidIanaTimezone(wedding.displayTimezone)) {
    blockers.push({
      field: 'displayTimezone',
      code: 'INVALID_TIMEZONE',
      message: `Timezone "${wedding.displayTimezone}" is not a valid IANA timezone.`,
    });
  }

  const hasVenue = Boolean(
    wedding.venueNameBn.trim() ||
      wedding.venueNameEn.trim() ||
      wedding.venueAddressBn.trim() ||
      wedding.venueAddressEn.trim()
  );
  if (!hasVenue) {
    blockers.push({
      field: 'venueAddressBn',
      code: 'MISSING_VENUE',
      message: 'Provide the real wedding venue name and address before publishing.',
    });
  }

  // Validate family RSVP phone when provided (or required for WhatsApp RSVP)
  const phone = (wedding.familyPhoneE164 || '').trim();
  if (phone) {
    if (!E164_REGEX.test(phone) || isDummyPhone(phone)) {
      blockers.push({
        field: 'familyPhoneE164',
        code: 'INVALID_FAMILY_PHONE',
        message: 'Family RSVP contact must be a real E.164 international phone number (e.g., +919830123456).',
      });
    } else if (!wedding.familyPhoneApproved) {
      blockers.push({
        field: 'familyPhoneApproved',
        code: 'FAMILY_PHONE_UNAPPROVED',
        message: 'Confirm explicit authorization to display the family RSVP phone number publicly.',
      });
    }
  } else {
    warnings.push({
      field: 'familyPhoneE164',
      code: 'NO_FAMILY_PHONE',
      message: 'No family phone number added yet — WhatsApp RSVP & Call buttons will remain hidden until configured.',
    });
  }

  if (wedding.visibility === 'PASSWORD_PROTECTED' && !wedding.accessPasswordHash) {
    blockers.push({
      field: 'accessPassword',
      code: 'MISSING_WEDDING_PASSWORD',
      message: 'Set an access password before publishing in Password-Protected mode.',
    });
  }

  const inspectFields = [
    wedding.brideNameBn,
    wedding.brideNameEn,
    wedding.groomNameBn,
    wedding.groomNameEn,
    wedding.venueNameBn,
    wedding.venueNameEn,
    wedding.venueAddressBn,
    wedding.venueAddressEn,
    wedding.invitationMessageBn,
    wedding.invitationMessageEn,
  ];
  if (inspectFields.some((s) => s && PLACEHOLDER_REGEX.test(s))) {
    blockers.push({
      field: 'content',
      code: 'PLACEHOLDER_DETECTED',
      message: 'Remove placeholder tokens (TODO, TBD, XXXX, LOREM) before publishing.',
    });
  }

  if (!wedding.couplePhotoId && !wedding.bridePhotoId && !wedding.groomPhotoId) {
    warnings.push({
      field: 'couplePhotoId',
      code: 'NO_COVER_PHOTO',
      message: 'Upload a real couple photograph in Media Studio for your cover and WhatsApp preview card.',
    });
  }

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
  };
}
