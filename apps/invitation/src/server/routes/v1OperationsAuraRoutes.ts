import crypto from 'node:crypto';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import {
  getExternalProviderStatus,
  hashIp,
  requireAuth,
  signPassTokenPayload,
  type AuthenticatedRequest,
} from '../authMiddleware.ts';
import { assertEventAccess } from '../rbacService.ts';
import { DEFAULT_AURA_MODEL } from '../auraAiService.ts';
import { safeJsonParse } from '../validationService.ts';

export const v1OperationsAuraRouter = Router();
v1OperationsAuraRouter.use(requireAuth);

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

// ============================================================================
// 1. DAY-OF OPERATIONS INCIDENTS
// ============================================================================
v1OperationsAuraRouter.get('/events/:eventId/incidents', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'operations:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const incidents = await prisma.eventIncident.findMany({
      where: { eventId: access.event.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ ok: true, data: { incidents }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/incidents', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'operations:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().max(1500).default(''),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).default('MEDIUM'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Incident title required.' } });
    }
    const incident = await prisma.eventIncident.create({
      data: {
        eventId: access.event.id,
        reportedById: req.user!.sub,
        title: parsed.data.title,
        description: parsed.data.description,
        severity: parsed.data.severity,
        status: 'OPEN',
      },
    });
    res.status(201).json({ ok: true, data: { incident }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.patch('/events/:eventId/incidents/:incidentId', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'operations:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      status: z.enum(['OPEN', 'INVESTIGATING', 'RESOLVED']).optional(),
      severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
      resolutionNotes: z.string().trim().max(1500).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid incident update.' } });
    }
    const existing = await prisma.eventIncident.findFirst({
      where: { id: req.params.incidentId, eventId: access.event.id },
    });
    if (!existing) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Incident not found.' } });
    }
    const incident = await prisma.eventIncident.update({
      where: { id: existing.id },
      data: {
        ...parsed.data,
        ...(parsed.data.status === 'RESOLVED' ? { resolvedAt: new Date() } : {}),
      },
    });
    res.json({ ok: true, data: { incident }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. SIGNED REVOCABLE CHECK-IN PASS TOKENS & AUDITED MANUAL OVERRIDE
// ============================================================================
v1OperationsAuraRouter.get('/events/:eventId/passes', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'guests:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const passes = await prisma.passToken.findMany({
      where: { eventId: access.event.id },
      orderBy: { issuedAt: 'desc' },
    });
    res.json({ ok: true, data: { passes }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/passes/issue', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'guests:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const registrationId = String(req.body?.registrationId || '').trim();
    const reg = await prisma.eventRegistration.findFirst({
      where: { id: registrationId, eventId: access.event.id },
    });
    if (!reg) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Registration not found.' } });
    }

    const nonce = crypto.randomBytes(12).toString('hex');
    const signedCode = signPassTokenPayload(access.event.id, reg.id, nonce);
    const pass = await prisma.passToken.create({
      data: {
        eventId: access.event.id,
        registrationId: reg.id,
        tokenHash: sha256(signedCode),
        signedCode,
        status: 'ACTIVE',
      },
    });
    res.status(201).json({ ok: true, data: { pass }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/passes/verify', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'guests:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      signedCode: z.string().trim().min(6).max(80),
      manualOverride: z.boolean().default(false),
      overrideReason: z.string().trim().max(300).default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Signed pass code required.' } });
    }

    const pass = await prisma.passToken.findFirst({
      where: { eventId: access.event.id, tokenHash: sha256(parsed.data.signedCode.toUpperCase()) },
    });
    if (!pass) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'INVALID_PASS', message: 'Pass signature not found for this event.' } });
    }
    if (pass.status === 'REVOKED' && !parsed.data.manualOverride) {
      return void res.status(409).json({ ok: false, data: null, error: { code: 'PASS_REVOKED', message: 'This pass has been revoked.' } });
    }
    if (pass.status === 'USED' && !parsed.data.manualOverride) {
      return void res.status(409).json({
        ok: false,
        data: { usedAt: pass.usedAt },
        error: { code: 'PASS_ALREADY_USED', message: 'Anti-replay guard: this signed pass was already checked in.' },
      });
    }
    if (parsed.data.manualOverride && parsed.data.overrideReason.length < 4) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'OVERRIDE_REASON_REQUIRED', message: 'Manual check-in override requires a clear audit reason.' },
      });
    }

    const updated = await prisma.passToken.update({
      where: { id: pass.id },
      data: {
        status: 'USED',
        usedAt: new Date(),
        checkedInById: req.user!.sub,
        overrideReason: parsed.data.manualOverride ? parsed.data.overrideReason : '',
      },
    });

    await prisma.eventRegistration.updateMany({
      where: { id: pass.registrationId, eventId: access.event.id },
      data: { checkedInAt: new Date(), checkedInById: req.user!.sub },
    });

    if (parsed.data.manualOverride) {
      await prisma.auditLog.create({
        data: {
          actorId: req.user!.sub,
          action: 'CHECKIN_MANUAL_OVERRIDE',
          metadataJson: JSON.stringify({ eventId: access.event.id, passId: pass.id, reason: parsed.data.overrideReason }),
          ipHash: hashIp(req),
        },
      });
    }

    res.json({ ok: true, data: { pass: updated, checkedIn: true }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/passes/:passId/revoke', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'guests:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const updated = await prisma.passToken.updateMany({
      where: { id: req.params.passId, eventId: access.event.id },
      data: { status: 'REVOKED', revokedAt: new Date() },
    });
    if (updated.count === 0) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Pass not found.' } });
    }
    res.json({ ok: true, data: { revoked: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. COMMUNICATION CAMPAIGNS, CONSENT & MEDIA RIGHTS
// ============================================================================
v1OperationsAuraRouter.get('/events/:eventId/campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:read');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const [campaigns, consents] = await Promise.all([
      prisma.campaign.findMany({
        where: { eventId: access.event.id },
        include: { deliveries: { orderBy: { createdAt: 'desc' }, take: 25 } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.consentRecord.findMany({
        where: { eventId: access.event.id },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    res.json({ ok: true, data: { campaigns, consents }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/campaigns', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:write');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      name: z.string().trim().min(2).max(140),
      channel: z.enum(['WHATSAPP', 'EMAIL', 'SMS']).default('WHATSAPP'),
      targetGroup: z.string().trim().max(40).default('ALL'),
      subject: z.string().trim().max(180).default(''),
      body: z.string().trim().min(5).max(3000),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid campaign name and message body required.' } });
    }
    const campaign = await prisma.campaign.create({
      data: {
        eventId: access.event.id,
        createdById: req.user!.sub,
        ...parsed.data,
        status: 'DRAFT',
      },
    });
    res.status(201).json({ ok: true, data: { campaign }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/campaigns/:campaignId/dispatch', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:write');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const campaign = await prisma.campaign.findFirst({
      where: { id: req.params.campaignId, eventId: access.event.id },
    });
    if (!campaign) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Campaign not found.' } });
    }

    const providers = getExternalProviderStatus();
    const providerConfigured =
      campaign.channel === 'EMAIL'
        ? providers.smtpEmail.configured
        : campaign.channel === 'WHATSAPP'
          ? providers.whatsappBusiness.configured
          : providers.mobileOtp.configured;

    const guests = await prisma.eventGuest.findMany({
      where: {
        eventId: access.event.id,
        ...(campaign.targetGroup !== 'ALL' ? { guestGroup: campaign.targetGroup } : {}),
      },
    });

    const optOuts = await prisma.consentRecord.findMany({
      where: { eventId: access.event.id, granted: false },
    });
    const optOutSet = new Set(optOuts.map((c) => c.subjectRef.toLowerCase()));

    let queuedOrSent = 0;
    for (const g of guests) {
      const recipient = campaign.channel === 'EMAIL' ? g.email || '' : g.phoneE164 || '';
      if (!recipient) continue;
      if (optOutSet.has(recipient.toLowerCase())) {
        await prisma.deliveryLog.create({
          data: {
            campaignId: campaign.id,
            guestId: g.id,
            recipient,
            channel: campaign.channel,
            status: 'SKIPPED_NO_CONSENT',
            detail: 'Guest opted out in ConsentRecord',
          },
        });
        continue;
      }
      await prisma.deliveryLog.create({
        data: {
          campaignId: campaign.id,
          guestId: g.id,
          recipient,
          channel: campaign.channel,
          status: providerConfigured ? 'QUEUED' : 'PROVIDER_UNCONFIGURED',
          detail: providerConfigured
            ? `Queued for ${campaign.channel} dispatch`
            : `${campaign.channel} credentials not configured in server env; delivery not simulated.`,
        },
      });
      if (providerConfigured) queuedOrSent += 1;
    }

    const updated = await prisma.campaign.update({
      where: { id: campaign.id },
      data: {
        status: providerConfigured ? 'QUEUED' : 'FAILED',
        sentCount: queuedOrSent,
      },
      include: { deliveries: true },
    });

    res.json({
      ok: true,
      data: {
        campaign: updated,
        providerConfigured,
        note: providerConfigured
          ? `Queued ${queuedOrSent} guest deliveries.`
          : `${campaign.channel} provider keys are not configured in server secrets; logged honestly as PROVIDER_UNCONFIGURED without faking sends.`,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/consents', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'guests:manage');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      subjectRef: z.string().trim().min(3).max(160),
      purpose: z.enum(['MARKETING_UPDATES', 'WHATSAPP_INVITE', 'MEDIA_PUBLISH']).default('WHATSAPP_INVITE'),
      granted: z.boolean(),
      source: z.string().trim().max(80).default('HOST_RECORDED'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid consent fields required.' } });
    }
    const record = await prisma.consentRecord.create({
      data: {
        eventId: access.event.id,
        userId: req.user!.sub,
        ...parsed.data,
      },
    });
    res.status(201).json({ ok: true, data: { consent: record }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.patch('/events/:eventId/media/:mediaId/rights', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'events:write');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      licenseBasis: z.enum(['OWNER_ORIGINAL', 'LICENSED', 'CLIENT_SUPPLIED', 'GUEST_CONSENT']).optional(),
      rightsNote: z.string().trim().max(400).optional(),
      takedownStatus: z.enum(['ACTIVE', 'REPORTED', 'TAKEN_DOWN']).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid media rights update.' } });
    }
    const asset = await prisma.eventMediaAsset.findFirst({
      where: { id: req.params.mediaId, eventId: access.event.id },
    });
    if (!asset) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Media asset not found.' } });
    }
    const updated = await prisma.eventMediaAsset.update({
      where: { id: asset.id },
      data: {
        ...parsed.data,
        ...(parsed.data.takedownStatus === 'TAKEN_DOWN' ? { isPrivate: true } : {}),
      },
    });
    res.json({ ok: true, data: { asset: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. GOVERNED AURA+ COMMAND CENTER ("PROPOSES; CORE VALIDATES")
// ============================================================================
v1OperationsAuraRouter.get('/events/:eventId/aura', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'aura:propose');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }

    const [conversations, proposals, actions] = await Promise.all([
      prisma.auraConversation.findMany({
        where: { eventId: access.event.id },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
        orderBy: { updatedAt: 'desc' },
        take: 10,
      }),
      prisma.auraProposal.findMany({
        where: { eventId: access.event.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.auraAction.findMany({
        where: { eventId: access.event.id },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    res.json({
      ok: true,
      data: {
        conversations,
        proposals: proposals.map((p) => ({
          ...p,
          payload: safeJsonParse(p.payloadJson, {}),
          result: safeJsonParse(p.resultJson, {}),
        })),
        actions: actions.map((a) => ({
          ...a,
          output: safeJsonParse(a.outputJson, {}),
        })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Chat with AURA+ Command Center -> Returns grounded guidance + PENDING structured proposals (Zero direct DB writes)
v1OperationsAuraRouter.post('/events/:eventId/aura/chat', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'aura:propose');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }

    const message = String(req.body?.message || '').trim();
    const conversationIdInput = typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';
    if (message.length < 2 || message.length > 2000) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Enter a message (2-2000 chars).' } });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return void res.status(503).json({
        ok: false,
        data: null,
        error: {
          code: 'GEMINI_KEY_REQUIRED',
          message: 'AURA+ Command Center requires GEMINI_API_KEY in server secrets. Configure GEMINI_API_KEY in Settings > Secrets.',
        },
      });
    }

    const event = await prisma.event.findUniqueOrThrow({
      where: { id: access.event.id },
      include: {
        scheduleItems: { orderBy: { sortOrder: 'asc' }, take: 20 },
        tasks: { take: 20 },
        bookings: { include: { service: true, vendor: true }, take: 15 },
        _count: { select: { guests: true, registrations: true, incidents: true } },
      },
    });

    let conversation = conversationIdInput
      ? await prisma.auraConversation.findFirst({ where: { id: conversationIdInput, eventId: event.id } })
      : null;
    if (!conversation) {
      conversation = await prisma.auraConversation.create({
        data: { eventId: event.id, userId: req.user!.sub, title: message.slice(0, 64) },
      });
    }

    await prisma.auraMessage.create({
      data: { conversationId: conversation.id, role: 'USER', content: message },
    });

    const activePrompt = await prisma.promptVersion.findFirst({
      where: { key: 'aura_command_center', isActive: true },
      orderBy: { version: 'desc' },
    });
    const model = activePrompt?.model || process.env.AI_MODEL || DEFAULT_AURA_MODEL;
    const started = Date.now();

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const groundedContext = JSON.stringify({
      titleEn: event.titleEn,
      categoryKey: event.categoryKey,
      status: event.status,
      startUtc: event.startUtc,
      venueName: event.venueName,
      counts: event._count,
      scheduleCount: event.scheduleItems.length,
      openTasksCount: event.tasks.filter((t) => t.status !== 'DONE').length,
      bookingsCount: event.bookings.length,
    });

    const response = await ai.models.generateContent({
      model,
      contents: `LIVE EVENT FACTS:\n${groundedContext}\n\nHOST REQUEST:\n<HOST_MSG>${message}</HOST_MSG>`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction: [
          activePrompt?.systemPrompt ||
            'You are AURA+ Command Center. Propose concrete structured actions for human approval; never claim an action is already executed.',
          'Allowed proposal actionType values: ADD_TASK, ADD_SCHEDULE_ITEM, CREATE_CAMPAIGN_DRAFT, UPDATE_WELCOME_COPY.',
          'For ADD_TASK payloadJson: {"title":"...","assignee":""}.',
          'For ADD_SCHEDULE_ITEM payloadJson: {"titleEn":"...","descriptionEn":"","venueName":""}.',
          'For CREATE_CAMPAIGN_DRAFT payloadJson: {"name":"...","channel":"WHATSAPP","targetGroup":"ALL","body":"..."}.',
          'For UPDATE_WELCOME_COPY payloadJson: {"welcomeMessageEn":"..."}.',
        ].join(' '),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            proposals: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actionType: { type: Type.STRING },
                  title: { type: Type.STRING },
                  summary: { type: Type.STRING },
                  riskLevel: { type: Type.STRING },
                  payloadJson: { type: Type.STRING },
                },
                required: ['actionType', 'title', 'summary', 'riskLevel', 'payloadJson'],
              },
            },
          },
          required: ['reply', 'proposals'],
        },
      },
    });

    const parsed = JSON.parse((response.text || '{}').trim());
    const replyText = typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply.trim() : 'Proposal draft prepared for your review.';

    await prisma.auraMessage.create({
      data: { conversationId: conversation.id, role: 'ASSISTANT', content: replyText },
    });

    const allowedTypes = new Set(['ADD_TASK', 'ADD_SCHEDULE_ITEM', 'CREATE_CAMPAIGN_DRAFT', 'UPDATE_WELCOME_COPY']);
    const createdProposals = [];
    if (Array.isArray(parsed.proposals)) {
      for (const prop of parsed.proposals.slice(0, 4)) {
        if (!allowedTypes.has(prop?.actionType)) continue;
        const risk = ['LOW', 'MEDIUM', 'HIGH'].includes(prop.riskLevel) ? prop.riskLevel : 'LOW';
        const saved = await prisma.auraProposal.create({
          data: {
            eventId: event.id,
            userId: req.user!.sub,
            conversationId: conversation.id,
            actionType: prop.actionType,
            title: String(prop.title || prop.actionType).slice(0, 140),
            summary: String(prop.summary || '').slice(0, 400),
            riskLevel: risk,
            payloadJson: typeof prop.payloadJson === 'string' ? prop.payloadJson : JSON.stringify(prop.payloadJson || {}),
            status: 'PENDING',
          },
        });
        createdProposals.push(saved);
      }
    }

    await prisma.aIUsageLog
      .create({
        data: {
          userId: req.user!.sub,
          eventId: event.id,
          provider: 'gemini',
          model,
          operation: 'AURA_COMMAND_PROPOSE',
          inputTokens: response.usageMetadata?.promptTokenCount || 0,
          outputTokens: response.usageMetadata?.candidatesTokenCount || 0,
          latencyMs: Date.now() - started,
          status: 'SUCCESS',
        },
      })
      .catch(() => {});

    res.status(201).json({
      ok: true,
      data: {
        conversationId: conversation.id,
        reply: replyText,
        proposals: createdProposals.map((p) => ({ ...p, payload: safeJsonParse(p.payloadJson, {}) })),
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// Explicit Structured Proposal Submission (Allows deterministic proposal creation & testing)
v1OperationsAuraRouter.post('/events/:eventId/aura/proposals', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'aura:propose');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const schema = z.object({
      actionType: z.enum(['ADD_TASK', 'ADD_SCHEDULE_ITEM', 'CREATE_CAMPAIGN_DRAFT', 'UPDATE_WELCOME_COPY']),
      title: z.string().trim().min(3).max(140),
      summary: z.string().trim().max(400).default(''),
      riskLevel: z.enum(['LOW', 'MEDIUM', 'HIGH']).default('LOW'),
      payload: z.record(z.string(), z.unknown()),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid proposal.' } });
    }
    const proposal = await prisma.auraProposal.create({
      data: {
        eventId: access.event.id,
        userId: req.user!.sub,
        actionType: parsed.data.actionType,
        title: parsed.data.title,
        summary: parsed.data.summary,
        riskLevel: parsed.data.riskLevel,
        payloadJson: JSON.stringify(parsed.data.payload),
        status: 'PENDING',
      },
    });
    res.status(201).json({ ok: true, data: { proposal: { ...proposal, payload: parsed.data.payload } }, error: null });
  } catch (err) {
    next(err);
  }
});

// AUTHORIZED TOOL LAYER: Human-Approved Execution of AURA+ Proposals
v1OperationsAuraRouter.post('/events/:eventId/aura/proposals/:proposalId/approve', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'aura:approve');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'You need aura:approve permission to execute proposals.' } });
    }

    const proposal = await prisma.auraProposal.findFirst({
      where: { id: req.params.proposalId, eventId: access.event.id },
    });
    if (!proposal) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Proposal not found.' } });
    }
    if (proposal.status !== 'PENDING') {
      return void res.status(409).json({ ok: false, data: null, error: { code: 'ALREADY_PROCESSED', message: `Proposal is already ${proposal.status}.` } });
    }

    const payload = safeJsonParse<Record<string, unknown>>(proposal.payloadJson, {});
    const idempotencyKey = `proposal:${proposal.id}`;
    let output: Record<string, unknown> = {};

    if (proposal.actionType === 'ADD_TASK') {
      const title = String(payload.title || proposal.title).trim().slice(0, 160);
      const assignee = String(payload.assignee || '').trim().slice(0, 80);
      const task = await prisma.eventTask.create({
        data: { eventId: access.event.id, title, assignee, status: 'TODO' },
      });
      output = { createdTaskId: task.id, title: task.title };
    } else if (proposal.actionType === 'ADD_SCHEDULE_ITEM') {
      const titleEn = String(payload.titleEn || proposal.title).trim().slice(0, 160);
      const descriptionEn = String(payload.descriptionEn || '').trim().slice(0, 500);
      const venueName = String(payload.venueName || '').trim().slice(0, 140);
      const count = await prisma.eventScheduleItem.count({ where: { eventId: access.event.id } });
      const item = await prisma.eventScheduleItem.create({
        data: { eventId: access.event.id, titleEn, descriptionEn, venueName, sortOrder: count },
      });
      output = { createdScheduleItemId: item.id, titleEn: item.titleEn };
    } else if (proposal.actionType === 'CREATE_CAMPAIGN_DRAFT') {
      const name = String(payload.name || proposal.title).trim().slice(0, 140);
      const channel = ['WHATSAPP', 'EMAIL', 'SMS'].includes(String(payload.channel)) ? String(payload.channel) : 'WHATSAPP';
      const body = String(payload.body || proposal.summary || proposal.title).trim().slice(0, 3000);
      const campaign = await prisma.campaign.create({
        data: {
          eventId: access.event.id,
          createdById: req.user!.sub,
          name,
          channel,
          targetGroup: String(payload.targetGroup || 'ALL').slice(0, 40),
          body,
          status: 'DRAFT',
        },
      });
      output = { createdCampaignId: campaign.id, status: 'DRAFT' };
    } else if (proposal.actionType === 'UPDATE_WELCOME_COPY') {
      const welcomeMessageEn = String(payload.welcomeMessageEn || '').trim().slice(0, 1500);
      if (!welcomeMessageEn) {
        return void res.status(400).json({ ok: false, data: null, error: { code: 'INVALID_PAYLOAD', message: 'welcomeMessageEn cannot be empty.' } });
      }
      await prisma.event.update({
        where: { id: access.event.id },
        data: { welcomeMessageEn, sourceRevision: { increment: 1 } },
      });
      output = { updatedField: 'welcomeMessageEn' };
    } else {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'UNSUPPORTED_ACTION', message: 'Unsupported proposal action type.' } });
    }

    const [updatedProposal, action] = await prisma.$transaction([
      prisma.auraProposal.update({
        where: { id: proposal.id },
        data: {
          status: 'EXECUTED',
          reviewedById: req.user!.sub,
          reviewedAt: new Date(),
          resultJson: JSON.stringify(output),
        },
      }),
      prisma.auraAction.create({
        data: {
          proposalId: proposal.id,
          eventId: access.event.id,
          actorId: req.user!.sub,
          actionType: proposal.actionType,
          idempotencyKey,
          status: 'EXECUTED',
          outputJson: JSON.stringify(output),
        },
      }),
      prisma.auditLog.create({
        data: {
          actorId: req.user!.sub,
          action: 'AURA_PROPOSAL_EXECUTED',
          metadataJson: JSON.stringify({ eventId: access.event.id, proposalId: proposal.id, actionType: proposal.actionType }),
          ipHash: hashIp(req),
        },
      }),
    ]);

    res.json({ ok: true, data: { proposal: updatedProposal, action, output }, error: null });
  } catch (err) {
    next(err);
  }
});

v1OperationsAuraRouter.post('/events/:eventId/aura/proposals/:proposalId/reject', async (req: AuthenticatedRequest, res, next) => {
  try {
    const access = await assertEventAccess(req.params.eventId, req.user!, 'aura:approve');
    if (!access.allowed || !access.event) {
      return void res.status(403).json({ ok: false, data: null, error: { code: 'FORBIDDEN', message: 'Access denied.' } });
    }
    const updated = await prisma.auraProposal.updateMany({
      where: { id: req.params.proposalId, eventId: access.event.id, status: 'PENDING' },
      data: { status: 'REJECTED', reviewedById: req.user!.sub, reviewedAt: new Date() },
    });
    if (updated.count === 0) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Pending proposal not found.' } });
    }
    res.json({ ok: true, data: { rejected: true }, error: null });
  } catch (err) {
    next(err);
  }
});
