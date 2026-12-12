import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  GUEST_UNLOCK_COOKIE_PREFIX,
  hashIp,
  setHttpOnlyCookie,
  signWeddingUnlockToken,
  verifyWeddingUnlockToken,
} from '../authMiddleware.ts';
import { ALL_EVENT_SECTIONS } from '../eventCategories.ts';
import { EVENTVERSE_THEMES } from '../eventThemes.ts';
import { SUPPORTED_LOCALES } from '../locales.ts';
import { answerGuestConcierge, getAuraAiStatus } from '../auraAiService.ts';
import { getAllCategoriesWithCustom } from '../eventService.ts';
import type { PublishedEventSnapshot } from '../eventSsrService.ts';
import { safeJsonParse } from '../validationService.ts';

export const v1PublicRouter = Router();

const publicWriteLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { ok: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a moment.' } },
});

type EventLookupResult =
  | { ok: false; errorStatus: number; errorCode: string; errorMessage: string }
  | { ok: true; event: NonNullable<Awaited<ReturnType<typeof prisma.event.findFirst>>> };

async function getPublishedEventOrError(slug: string, reqCookies?: Record<string, string>): Promise<EventLookupResult> {
  const event = await prisma.event.findFirst({
    where: { slug: slug.toLowerCase(), archivedAt: null, status: 'PUBLISHED' },
  });
  if (!event || event.visibility === 'PRIVATE') {
    return { ok: false, errorStatus: 404, errorCode: 'NOT_FOUND', errorMessage: 'Published event not found.' };
  }
  if (event.visibility === 'PASSWORD_PROTECTED') {
    const token = reqCookies?.[`${GUEST_UNLOCK_COOKIE_PREFIX}ev_${event.id}`];
    if (!token || !verifyWeddingUnlockToken(token, `ev_${event.id}`)) {
      return { ok: false, errorStatus: 403, errorCode: 'EVENT_LOCKED', errorMessage: 'Password required to access this event.' };
    }
  }
  return { ok: true, event };
}

// Public Platform Catalog for Landing Page (Zero Fake Client Data)
v1PublicRouter.get('/meta', async (_req, res, next) => {
  try {
    const categories = await getAllCategoriesWithCustom();
    res.json({
      ok: true,
      data: {
        categories,
        sections: ALL_EVENT_SECTIONS,
        themes: EVENTVERSE_THEMES,
        locales: SUPPORTED_LOCALES,
        ai: getAuraAiStatus(),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Password Gate Unlock for Password-Protected Events
v1PublicRouter.post('/events/:slug/unlock', publicWriteLimiter, async (req, res, next) => {
  try {
    const event = await prisma.event.findFirst({
      where: { slug: String(req.params.slug || '').toLowerCase(), status: 'PUBLISHED', archivedAt: null },
    });
    if (!event || !event.accessPasswordHash) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Event not found.' } });
    }
    const password = String(req.body?.password || '');
    const match = await bcrypt.compare(password, event.accessPasswordHash);
    if (!match) {
      return void res.status(401).json({ ok: false, data: null, error: { code: 'WRONG_PASSWORD', message: 'Incorrect guest password.' } });
    }
    const token = signWeddingUnlockToken(`ev_${event.id}`);
    setHttpOnlyCookie(res, `${GUEST_UNLOCK_COOKIE_PREFIX}ev_${event.id}`, token, 6 * 3600);
    res.json({ ok: true, data: { unlocked: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// RFC 5545 UTC Calendar (.ics) Download
v1PublicRouter.get('/events/:slug/calendar.ics', async (req, res, next) => {
  try {
    const check = await getPublishedEventOrError(String(req.params.slug || ''), req.cookies);
    if (!check.ok) {
      return void res.status(check.errorStatus).send(check.errorMessage);
    }
    const { event } = check;
    const snap = safeJsonParse<PublishedEventSnapshot | null>(event.publishedSnapshotJson, null);
    const locale = String(req.query.locale || event.defaultLocale || 'en');
    const title = (locale !== 'en' && snap?.translations?.[locale]?.title) || snap?.source.title || event.titleEn || 'Event';
    const start = event.startUtc || new Date();
    const end = event.endUtc || new Date(start.getTime() + 3 * 3600 * 1000);

    const fmtUtc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const cleanText = (s: string) => s.replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//StarVnt Entertainment//EventVerse AI//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${event.id}@starvnt.eventverse`,
      `DTSTAMP:${fmtUtc(new Date())}`,
      `DTSTART:${fmtUtc(start)}`,
      `DTEND:${fmtUtc(end)}`,
      `SUMMARY:${cleanText(title)}`,
      `LOCATION:${cleanText([event.venueName, event.venueAddress].filter(Boolean).join(', '))}`,
      `DESCRIPTION:${cleanText(event.descriptionEn || title)}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${event.slug}.ics"`);
    res.send(ics);
  } catch (err) {
    next(err);
  }
});

// Atomic Cross-Locale Shared Capacity RSVP / Corporate Registration / Ticket Booking
v1PublicRouter.post('/events/:slug/rsvp', publicWriteLimiter, async (req, res, next) => {
  try {
    const check = await getPublishedEventOrError(String(req.params.slug || ''), req.cookies);
    if (!check.ok) {
      return void res.status(check.errorStatus).json({ ok: false, data: null, error: { code: check.errorCode, message: check.errorMessage } });
    }
    const { event } = check;

    const schema = z.object({
      guestName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().optional().or(z.literal('')),
      phoneE164: z.string().trim().max(24).optional().or(z.literal('')),
      company: z.string().trim().max(120).default(''),
      designation: z.string().trim().max(120).default(''),
      attendanceStatus: z.enum(['ATTENDING', 'MAYBE', 'DECLINED']).default('ATTENDING'),
      attendeeCount: z.number().int().min(1).max(30).default(1),
      ticketTypeId: z.string().trim().optional().or(z.literal('')),
      dietaryPreferences: z.string().trim().max(240).default(''),
      personalMessage: z.string().trim().max(1000).default(''),
      submittedLocale: z.string().trim().min(2).max(10).default('en'),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Please check your registration details.' },
      });
    }
    const d = parsed.data;
    const countToReserve = d.attendanceStatus === 'ATTENDING' ? d.attendeeCount : 0;

    const result = await prisma.$transaction(async (tx) => {
      // All RSVP transactions touch the event so Mongo detects cross-locale write conflicts.
      await tx.event.update({ where: { id: event.id }, data: { rsvpRevision: { increment: 1 } } });
      // Shared atomic event capacity across ALL locales
      if (event.rsvpCapacity != null && countToReserve > 0) {
        const agg = await tx.eventRegistration.aggregate({
          where: { eventId: event.id, attendanceStatus: 'ATTENDING' },
          _sum: { attendeeCount: true },
        });
        const used = agg._sum.attendeeCount || 0;
        if (used + countToReserve > event.rsvpCapacity) {
          return { error: { status: 409, code: 'CAPACITY_EXCEEDED', message: `Only ${Math.max(0, event.rsvpCapacity - used)} seat(s) remaining for this event.` } } as const;
        }
      }

      // Atomic ticket inventory check & increment
      let resolvedTicketId: string | null = null;
      if (d.ticketTypeId) {
        const ticket = await tx.eventTicketType.findFirst({ where: { id: d.ticketTypeId, eventId: event.id, isActive: true } });
        if (!ticket) {
          return { error: { status: 404, code: 'TICKET_NOT_FOUND', message: 'Selected ticket tier is unavailable.' } } as const;
        }
        if (countToReserve > 0) {
          if (ticket.soldCount + countToReserve > ticket.capacity) {
            return { error: { status: 409, code: 'TICKET_SOLD_OUT', message: `Only ${Math.max(0, ticket.capacity - ticket.soldCount)} pass(es) left in "${ticket.name}".` } } as const;
          }
          await tx.eventTicketType.update({
            where: { id: ticket.id },
            data: { soldCount: { increment: countToReserve } },
          });
        }
        resolvedTicketId = ticket.id;
      }

      const checkInToken = `STV-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;
      const reg = await tx.eventRegistration.create({
        data: {
          eventId: event.id,
          guestName: d.guestName,
          email: d.email || '',
          phoneE164: d.phoneE164 || null,
          company: d.company,
          designation: d.designation,
          attendanceStatus: d.attendanceStatus,
          attendeeCount: d.attendeeCount,
          ticketTypeId: resolvedTicketId,
          dietaryPreferences: d.dietaryPreferences,
          personalMessage: d.personalMessage,
          submittedLocale: d.submittedLocale,
          checkInToken,
          submittedIpHash: hashIp(req),
        },
      });

      const dayBucket = new Date().toISOString().slice(0, 10);
      await tx.eventAnalyticsDay.upsert({
        where: { eventId_dayBucket_locale: { eventId: event.id, dayBucket, locale: d.submittedLocale } },
        create: { eventId: event.id, dayBucket, locale: d.submittedLocale, registrations: 1 },
        update: { registrations: { increment: 1 } },
      });

      return { registration: reg } as const;
    });

    if ('error' in result && result.error) {
      return void res.status(result.error.status).json({
        ok: false,
        data: null,
        error: { code: result.error.code, message: result.error.message },
      });
    }

    res.status(201).json({
      ok: true,
      data: {
        id: result.registration.id,
        checkInToken: result.registration.checkInToken,
        attendanceStatus: result.registration.attendanceStatus,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Moderated Guestbook Wishes (always created as PENDING)
v1PublicRouter.post('/events/:slug/messages', publicWriteLimiter, async (req, res, next) => {
  try {
    const check = await getPublishedEventOrError(String(req.params.slug || ''), req.cookies);
    if (!check.ok) {
      return void res.status(check.errorStatus).json({ ok: false, data: null, error: { code: check.errorCode, message: check.errorMessage } });
    }
    const { event } = check;
    if (!event.allowGuestMessages) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'MESSAGES_DISABLED', message: 'Guestbook is disabled for this event.' } });
    }

    const schema = z.object({
      authorName: z.string().trim().min(2).max(100),
      relation: z.string().trim().max(80).default(''),
      message: z.string().trim().min(2).max(1200),
      locale: z.string().trim().min(2).max(10).default('en'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid message.' } });
    }

    const msg = await prisma.eventGuestMessage.create({
      data: {
        eventId: event.id,
        authorName: parsed.data.authorName,
        relation: parsed.data.relation,
        message: parsed.data.message,
        locale: parsed.data.locale,
        status: 'PENDING',
      },
    });
    res.status(201).json({ ok: true, data: { id: msg.id, status: msg.status }, error: null });
  } catch (err) {
    next(err);
  }
});

// Aura+ Event Guest Concierge (Strictly Grounded in Published Snapshot)
v1PublicRouter.post('/events/:slug/concierge', publicWriteLimiter, async (req, res) => {
  try {
    const check = await getPublishedEventOrError(String(req.params.slug || ''), req.cookies);
    if (!check.ok) {
      return void res.status(check.errorStatus).json({ ok: false, data: null, error: { code: check.errorCode, message: check.errorMessage } });
    }
    const { event } = check;
    if (!event.allowConcierge) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'CONCIERGE_DISABLED', message: 'Aura+ Concierge is disabled for this event.' } });
    }

    const question = String(req.body?.question || '').trim();
    const locale = String(req.body?.locale || event.defaultLocale || 'en');
    if (question.length < 3 || question.length > 600) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Ask a concise question (3-600 characters).' } });
    }

    const snap = safeJsonParse<PublishedEventSnapshot | null>(event.publishedSnapshotJson, null);
    if (!snap) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NO_SNAPSHOT', message: 'Published event snapshot unavailable.' } });
    }

    // Pass ONLY approved public event facts — never private guest lists or owner emails
    const safeFacts = {
      title: snap.source.title,
      subtitle: snap.source.subtitle,
      hostName: snap.source.hostName,
      description: snap.source.description,
      welcomeMessage: snap.source.welcomeMessage,
      categoryDetails: snap.source.categoryData,
      startUtc: snap.startUtc,
      endUtc: snap.endUtc,
      timezone: snap.displayTimezone,
      venueName: snap.venueName,
      venueAddress: snap.venueAddress,
      venueMapsUrl: snap.venueMapsUrl,
      isVirtual: snap.isVirtual,
      schedule: snap.scheduleItems.map((s) => ({
        title: s.titleEn,
        startUtc: s.startUtc,
        venue: s.venueName,
        dressCode: s.dressCodeEn,
        description: s.descriptionEn,
      })),
      participants: snap.participants.map((p) => ({ role: p.roleType, name: p.name, designation: p.designationEn })),
      tickets: snap.ticketTypes.map((t) => ({ name: t.name, priceMinorUnits: t.priceMinorUnits, currency: t.currency })),
      hostContact: snap.contactPhoneApproved && snap.contactPhoneE164 ? `${snap.contactLabel || 'Host'}: ${snap.contactPhoneE164}` : snap.contactEmail || 'Not listed',
    };

    const answer = await answerGuestConcierge({
      eventId: event.id,
      locale,
      question,
      publishedFactsJson: JSON.stringify(safeFacts),
    });

    res.json({ ok: true, data: { answer }, error: null });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Aura+ Concierge unavailable.';
    const status = message.includes('GEMINI_API_KEY') ? 503 : 502;
    res.status(status).json({ ok: false, data: null, error: { code: 'CONCIERGE_ERROR', message } });
  }
});
