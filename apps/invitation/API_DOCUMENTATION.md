# STARVNT INVITE & EventVerse AI — API Documentation

All JSON endpoints return a consistent envelope:

```json
{
  "ok": true,
  "data": { ... },
  "error": null
}
```

## Public Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/healthz` | Liveness and database connectivity check |
| `GET` | `/api/v1/templates` | Returns 35+ event categories, 31 themes (6 families), 28 locales, and Aura+ AI readiness |
| `POST` | `/api/v1/aura/chat` | Rate-limited Aura+ one-question conversational builder & structured voice/text commands (`gemini-4-hydrogen`) |
| `POST` | `/api/v1/aura/transcribe` | Multipart audio (`<= 5MB`, WebM/OGG/MP4/MP3/WAV) transcription via `gemini-3.5-transcribe`; buffer zeroed immediately |
| `POST` | `/api/v1/aura/speak` | Optional opt-in voice reply synthesis via `gemini-3.8-flash-lite-tts` (`audio/wav` base64) |
| `GET` | `/api/v1/public/invitations/:slug` | Returns published public/unlisted invitation snapshot or redirect target |
| `POST` | `/api/v1/public/invitations/:slug/rsvp` | Submits guest RSVP with atomic capacity check and duplicate-guest (`409 DUPLICATE_RSVP`) guard |
| `GET` | `/i/:slug` & `/i/:slug/:locale` | Canonical localized SSR invitation page (also honors `301` `EventSlugRedirect` and `?invite=<token>`) |
| `GET` | `/e/:slug` & `/e/:slug/:locale` | Backward-compatible localized SSR route emitting `<link rel="canonical" href=".../i/:slug">` |
| `GET` | `/robots.txt`, `/sitemap.xml`, `/llms.txt` | Dynamic crawler governance, public-only XML sitemap, and factual entity summary |

## Authenticated Invitation Endpoints (`Authorization: Bearer <token>` or HttpOnly cookie)

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/v1/invitations` | Lists host invitations with real RSVP counts, attending headcount, readiness score, and `/i/:slug` URL |
| `POST` | `/api/v1/invitations` | Creates a new invitation (defaults personal celebrations to `UNLISTED`) |
| `POST` | `/api/v1/invitations/sync` | Idempotent IndexedDB-to-cloud draft sync keyed by `(ownerId, clientDraftId)` |
| `GET` | `/api/v1/invitations/:id` | Full invitation detail including schedule, media, translations, guests, and RSVPs |
| `PATCH` | `/api/v1/invitations/:id` | Updates invitation fields; records `EventSlugRedirect` when renaming a published slug |
| `POST` | `/api/v1/invitations/:id/duplicate` | Clones an invitation and its schedule as a fresh `DRAFT` |
| `POST` | `/api/v1/invitations/:id/archive` | Soft-archives an invitation |
| `POST` | `/api/v1/invitations/:id/translate` | Translates English source fields into target locale with protected date/time/URL placeholders |
| `POST` | `/api/v1/invitations/:id/publish` | Validates strict readiness rules, captures immutable revision snapshot, and publishes live |
| `POST` | `/api/v1/invitations/:id/unpublish` | Takes a live invitation offline immediately |
| `POST` | `/api/v1/media/upload-url` | Returns authenticated media upload endpoint and size/MIME constraints |

## Preserved EventVerse AI Core Endpoints

All existing `/api/auth/*`, `/api/studio/*`, `/api/v1/events/*`, `/api/v1/vendors/*`, `/api/v1/bookings/*`, `/api/v1/orders/*`, `/api/v1/public/discover`, and `/api/admin/*` routes remain live and share the exact same database records.
