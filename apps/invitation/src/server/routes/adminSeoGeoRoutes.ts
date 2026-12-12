import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db.ts';
import { hashIp, requireAuth, requireSuperAdmin, type AuthenticatedRequest } from '../authMiddleware.ts';

export const adminSeoGeoRouter = Router();

adminSeoGeoRouter.use(requireAuth, requireSuperAdmin);

// ============================================================================
// 1. LIVE TECHNICAL SEO, INDEXABILITY & AI VISIBILITY OVERVIEW
// ============================================================================
adminSeoGeoRouter.get('/seo-geo/overview', async (_req, res, next) => {
  try {
    const [
      indexableEvents,
      shieldedEvents,
      indexableVendors,
      shieldedVendors,
      indexableWeddings,
      crawlerPolicy,
      platforms,
      aiTests,
    ] = await Promise.all([
      prisma.event.count({ where: { status: 'PUBLISHED', visibility: 'PUBLIC', archivedAt: null } }),
      prisma.event.count({
        where: {
          OR: [{ status: { not: 'PUBLISHED' } }, { visibility: { not: 'PUBLIC' } }, { archivedAt: { not: null } }],
        },
      }),
      prisma.vendor.count({ where: { verificationStatus: 'VERIFIED', isActive: true, profileStatus: 'COMPLETE' } }),
      prisma.vendor.count({
        where: {
          OR: [
            { verificationStatus: { not: 'VERIFIED' } },
            { isActive: false },
            { profileStatus: { not: 'COMPLETE' } },
          ],
        },
      }),
      prisma.wedding.count({ where: { status: 'PUBLISHED', visibility: 'PUBLIC' } }),
      prisma.crawlerPolicySetting.findUnique({ where: { id: 'default' } }),
      prisma.discoveryPlatformEntry.findMany({ orderBy: [{ priority: 'asc' }, { name: 'asc' }] }),
      prisma.aiVisibilityTestLog.findMany({ orderBy: { testedAt: 'desc' }, take: 100 }),
    ]);

    const totalTests = aiTests.length;
    const mentionCount = aiTests.filter((t) => t.brandMentioned).length;
    const recommendationCount = aiTests.filter((t) => t.brandRecommended).length;
    const citationCount = aiTests.filter((t) => t.sourceCited).length;
    const accurateCount = aiTests.filter((t) => t.descriptionAccurate).length;

    res.json({
      ok: true,
      data: {
        technicalHealth: {
          indexablePublicEvents: indexableEvents,
          shieldedPrivateOrDraftEvents: shieldedEvents,
          indexableVerifiedVendors: indexableVendors,
          shieldedUnverifiedOrIncompleteVendors: shieldedVendors,
          indexablePublicWeddings: indexableWeddings,
          endpoints: {
            robotsTxt: '/robots.txt',
            sitemapXml: '/sitemap.xml',
            llmsTxt: '/llms.txt',
            entityKnowledge: '/api/v1/public/entity-knowledge',
          },
        },
        aiVisibilitySummary: {
          totalTestsLogged: totalTests,
          mentionCount,
          recommendationCount,
          citationCount,
          accurateCount,
          mentionRatePct: totalTests > 0 ? Math.round((mentionCount / totalTests) * 100) : 0,
          recommendationRatePct: totalTests > 0 ? Math.round((recommendationCount / totalTests) * 100) : 0,
          citationRatePct: totalTests > 0 ? Math.round((citationCount / totalTests) * 100) : 0,
        },
        crawlerPolicy: crawlerPolicy || {
          id: 'default',
          allowSearchCrawlers: true,
          allowAiSearchCrawlers: true,
          allowAiTrainingCrawlers: false,
          customDisallowPathsJson: '[]',
        },
        platforms,
        aiTests,
      },
      error: null,
    });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 2. LOG REPEATABLE AI RECOMMENDATION & SEARCH VISIBILITY TEST OBSERVATION
// ============================================================================
adminSeoGeoRouter.post('/seo-geo/ai-tests', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      platform: z.string().trim().min(2).max(80),
      surface: z.string().trim().min(2).max(60).default('Web'),
      queryText: z.string().trim().min(4).max(300),
      language: z.enum(['en', 'bn', 'hi', 'other']).default('en'),
      geography: z.string().trim().min(2).max(100).default('Kolkata, India'),
      webSearchEnabled: z.boolean().default(true),
      brandMentioned: z.boolean().default(false),
      brandRecommended: z.boolean().default(false),
      sourceCited: z.boolean().default(false),
      directLinkShown: z.boolean().default(false),
      descriptionAccurate: z.boolean().default(false),
      competitorsMentioned: z.string().trim().max(400).default(''),
      evidenceNotes: z.string().trim().max(1200).default(''),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({
        ok: false,
        data: null,
        error: { code: 'VALIDATION_ERROR', message: parsed.error.issues[0]?.message || 'Invalid AI test observation.' },
      });
    }

    // Enforce honesty: cannot mark recommended without being mentioned
    const data = {
      ...parsed.data,
      brandMentioned: parsed.data.brandMentioned || parsed.data.brandRecommended,
      testedById: req.user!.sub,
    };

    const testLog = await prisma.aiVisibilityTestLog.create({ data });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'AI_VISIBILITY_TEST_LOGGED',
        metadataJson: JSON.stringify({
          platform: testLog.platform,
          mentioned: testLog.brandMentioned,
          recommended: testLog.brandRecommended,
          cited: testLog.sourceCited,
        }),
        ipHash: hashIp(req),
      },
    });

    res.status(201).json({ ok: true, data: { testLog }, error: null });
  } catch (err) {
    next(err);
  }
});

adminSeoGeoRouter.delete('/seo-geo/ai-tests/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const existing = await prisma.aiVisibilityTestLog.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      return void res.status(404).json({ ok: false, data: null, error: { code: 'NOT_FOUND', message: 'Test record not found.' } });
    }
    await prisma.aiVisibilityTestLog.delete({ where: { id: existing.id } });
    res.json({ ok: true, data: { deleted: true }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 3. UPDATE PLATFORM COVERAGE REGISTER STATUS
// ============================================================================
adminSeoGeoRouter.patch('/seo-geo/platforms/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      priority: z.enum(['P0', 'P1', 'P2', 'P3', 'WATCHLIST', 'EXCLUDE']).optional(),
      currentPresence: z.enum(['NOT_STARTED', 'IN_PROGRESS', 'LIVE_VERIFIED']).optional(),
      visibilityGap: z.string().trim().max(400).optional(),
      recommendedAction: z.string().trim().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid platform update.' } });
    }

    const updated = await prisma.discoveryPlatformEntry.update({
      where: { id: req.params.id },
      data: {
        ...parsed.data,
        lastVerifiedAt: new Date(),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'DISCOVERY_PLATFORM_UPDATED',
        metadataJson: JSON.stringify({ key: updated.key, currentPresence: updated.currentPresence, priority: updated.priority }),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { platform: updated }, error: null });
  } catch (err) {
    next(err);
  }
});

// ============================================================================
// 4. UPDATE CRAWLER POLICY (SEPARATE SEARCH VISIBILITY FROM AI TRAINING CONSENT)
// ============================================================================
adminSeoGeoRouter.patch('/seo-geo/crawler-policy', async (req: AuthenticatedRequest, res, next) => {
  try {
    const schema = z.object({
      allowSearchCrawlers: z.boolean(),
      allowAiSearchCrawlers: z.boolean(),
      allowAiTrainingCrawlers: z.boolean(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return void res.status(400).json({ ok: false, data: null, error: { code: 'VALIDATION_ERROR', message: 'Invalid crawler policy settings.' } });
    }

    const updated = await prisma.crawlerPolicySetting.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        ...parsed.data,
        updatedById: req.user!.sub,
      },
      update: {
        ...parsed.data,
        updatedById: req.user!.sub,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: req.user!.sub,
        action: 'CRAWLER_POLICY_UPDATED',
        metadataJson: JSON.stringify(parsed.data),
        ipHash: hashIp(req),
      },
    });

    res.json({ ok: true, data: { crawlerPolicy: updated }, error: null });
  } catch (err) {
    next(err);
  }
});
