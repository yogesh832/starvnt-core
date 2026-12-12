# STARVNT INVITE — Universal AI Smart Invitation Builder

**Powered by STARVNT Entertainment & Aura+ AI**

> *As simple as sending a WhatsApp message. As beautiful as a professionally designed event website.*

STARVNT INVITE is the simple, customer-facing universal invitation builder layered cleanly on top of the STARVNT EventVerse AI Core. Hosts can create, translate, style, preview, publish, and share real invitations across 35+ event types and 28 languages in minutes — while retaining seamless 1-click escalation into EventVerse AI Advanced Studio, Bengali Wedding Storybook, Vendor OS, SEO/GEO Discovery, and Super Admin.

## Core Capabilities

- **Zero-Friction Start (Pre-Login Local Autosave)**: Start building immediately without a login wall. Drafts and temporary media Blobs autosave to IndexedDB (`starvnt_invite_drafts_v1`, 14-day expiry) with zero secrets stored locally, syncing idempotently via `clientDraftId` on sign-in/publish.
- **7-Step Guided Creation Flow**: Event Type → English Details → Real Photos/Videos/Music → Language & Side-by-Side Translation → 31 Curated Themes → Live Mobile/Desktop Preview → Privacy, Custom `/i/{slug}` Link & Share.
- **Aura+ Hybrid Voice & Conversational Builder**: One-question-at-a-time chat + browser Web Speech API + bounded `MediaRecorder` fallback to server-side `gemini-3.5-transcribe` (temporary buffers zeroed immediately). Supports voice/text editing commands and optional non-autoplaying voice replies.
- **Canonical `/i/:slug` Publishing & 301 Redirects**: Publishes atomically at `/i/{slug}` and `/i/{slug}/{locale}` while maintaining `/e/{slug}` backward compatibility and automatic `301` redirects via `EventSlugRedirect` whenever a published slug is renamed.
- **Privacy & Child Safety First**: Personal celebrations default to `UNLISTED` (`noindex, nofollow`, excluded from `/sitemap.xml` and `/discover`), with optional password protection and strict E.164/date/URL readiness validation.
- **WhatsApp, QR, PNG Card & Printable PDF Sharing**: Real SVG QR generation, HTML5 Canvas 1080×1350 PNG invitation card export, clean print/PDF layout, and real RSVP tracking with duplicate submission protection.

## Quick Start

```bash
npm install
npm run db:push
npm run seed
npm run dev
```

Run the full automated verification suite (`backend`, `eventverse`, `enterprise`, and `invite`):

```bash
npm test
npm run lint
npm run build
```

See [API_DOCUMENTATION.md](./API_DOCUMENTATION.md), [DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md), and [REQUIREMENTS_TRACEABILITY.md](./REQUIREMENTS_TRACEABILITY.md) for full details.
