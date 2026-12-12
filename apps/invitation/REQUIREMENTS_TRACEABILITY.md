# STARVNT INVITE — Requirements Traceability Matrix

| Requirement Area | Implementation | Verification |
| --- | --- | --- |
| Primary Customer Homepage (4 essential actions + Resume Draft) | `src/components/InviteHomeView.tsx`, `src/App.tsx` | Live render + `npm run build` |
| Simple 5-Link Customer Navigation (`Home`, `Templates`, `Create`, `My Invitations`, `Profile`) | `src/App.tsx`, `src/components/ProfileServicesView.tsx` | Responsive desktop & mobile header |
| Universal Event Categories (Wedding, Birthday, Corporate, School, Festival, Custom, etc.) | `src/server/eventCategories.ts` (38 built-in categories) | `tests/invite.test.ts` (`/api/v1/templates`) |
| 25+ Curated Invitation Themes incl. Universal Family | `src/server/eventThemes.ts` (31 themes), `src/components/TemplatesExplorerView.tsx` | `tests/invite.test.ts` (`/api/v1/templates`) |
| 7-Step Beginner Invitation Builder | `src/components/InviteWizardView.tsx` | Interactive 7-step flow + `tsc --noEmit` |
| Pre-Login IndexedDB Local Autosave & Idempotent Cloud Sync | `src/lib/localDraftStore.ts`, `POST /api/v1/invitations/sync` | `tests/invite.test.ts` (`clientDraftId` idempotency) |
| Hybrid Voice + Aura+ Conversational Builder (1 question at a time + voice commands) | `src/components/AuraVoiceBuilderView.tsx`, `src/server/auraAiService.ts`, `POST /api/v1/aura/*` | Server schema + rate limiting + honest 503 when key unset |
| Strict Readiness Validation (E.164 phone, `endUtc > startUtc`, Maps URL, Date Mismatch) | `src/server/eventService.ts` (`evaluateEventReadiness`) | `tests/invite.test.ts` (blocks invalid phone/time/URL, warns date mismatch) |
| Canonical `/i/:slug` & `/i/:slug/:locale` + Backward-Compatible `/e/:slug` + `301` Redirects | `src/server/app.ts`, `src/server/eventSsrService.ts`, `prisma/schema.prisma` (`EventSlugRedirect`) | `tests/invite.test.ts` (`301` redirect & canonical tag verified) |
| Privacy & Child Safety (`UNLISTED` default, `noindex`, excluded from sitemap) | `src/server/routes/v1InvitationRoutes.ts`, `src/server/eventSsrService.ts`, `src/server/routes/seoDiscoveryRoutes.ts` | `tests/invite.test.ts` & `tests/enterprise.test.ts` |
| WhatsApp, QR SVG, Canvas PNG Card & Printable PDF Share | `src/components/InviteShareDialog.tsx` | Client canvas PNG + print iframe + `/api/v1/events/:id/qr` |
| Public RSVP with Duplicate Guest Protection & Tenant Isolation | `src/server/routes/v1InvitationRoutes.ts`, `src/components/MyInvitationsView.tsx` | `tests/invite.test.ts` (`409 DUPLICATE_RSVP` & `403` cross-tenant check) |
| Non-Autoplaying Optional Music & Reduced Motion Accessibility | `src/server/eventSsrService.ts`, `src/components/InviteWizardView.tsx` | `<audio preload="none">` tap button + `prefers-reduced-motion` |
| Preservation of Full EventVerse AI Ecosystem (Studio, Bengali Wedding, Vendor OS, SEO/GEO, Admin) | `src/App.tsx`, `src/components/ProfileServicesView.tsx` | `tests/backend.test.ts`, `tests/eventverse.test.ts`, `tests/enterprise.test.ts` |
