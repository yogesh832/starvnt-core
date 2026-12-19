# Vendor handbook implementation review

Reviewed: 18 December 2026, Asia/Kolkata. Branch: vendor-dev (local changes, no production promotion).
Source: C:/Users/Hp/Downloads/Complete_Image_Based_Step_by_Step_Guide (1).pdf, 34 pages. Extracted all page text and visually inspected relevant chapters and appendix screenshot sheets. The handbook is treated as product requirements/reference, not proof of deployed features or authority to change production.

## Existing design and work preserved

The current Partner shell, dark/light styles, six-step wizard and existing routes are reused. No dashboard redesign or replacement, no package changes, no production deployment. Preexisting edited files were snapshotted under tmp/qa/handbook-review/preexisting before this work. The tree already contained Customer/event/contact fields, agreed advance, private uploads, lifecycle, receipt/refund and schedule fixes; those edits are retained, not presented as newly authored here.

## Cross-check against the guide

| Guide section | Repository evidence | Outcome |
| --- | --- | --- |
| Home / command center, p5 | web/src/pages/vendor/pages/DashboardHome.jsx; server/src/external/services/vendorDashboard.service.js | Existing implementation: per-source loading/error/last-sync states and live readiness; no illustrative counts added. Source reviewed, not every Home scenario browser-tested in this batch. |
| Leads / CRM, p6 | web/src/pages/vendor/pages/Enquiries.jsx | Existing enquiry workspace retained. No invented SLA, conversion numbers or ranking promise. |
| Quotes, p7 | web/src/pages/vendor/pages/Quotes.jsx | Existing ordinary quotes retained; approval/payment/booking remain separate. Archived Proposal Studio is not restored. |
| Bookings / operations, p8 | web/src/pages/vendor/pages/Bookings.jsx; CalendarPage.jsx | Existing separate STARVNT/External routes and calendar links retained. Mobile global search is already hidden below lg. |
| Finance, p9 | externalBookingContract.js; externalBookings.routes.js | Existing external receipt/refund ledger retained; no external amount enters Core payment or settlement records. Verified by targeted tests. |
| Aura+, p10 | server/src/external/aura; existing Partner Aura routes | Existing assistant retained. No automatic booking, KYC or payment authority introduced. No live AI/provider call tested. |
| Business Hub, p11 | ReadinessPage.jsx; vendorActivation.service.js | Existing profile/verification/activation/matching separation retained; evaluated by existing readiness regression suite. |
| Growth / academy, p12 | Academy.jsx; GrowthMeetings.jsx; DiscoveryRewards.jsx; SeoGrowth.jsx | Existing source-backed modules retained. No fabricated XP, funded trip or ranking policy introduced. |
| External customer/event details, p13 | ExternalBookingWizard.jsx; shared/externalBookingDetails.js | Preexisting private contact, company, communication preferences, venue/instructions retained. Added editable latitude/longitude, complete-pair/range validation and normalized numeric submission. |
| Services/resources, p14 | externalBookingOperations.js; availability.service.js; wizard step 3 | Existing resources, quantities and setup/travel/pack-up buffers retained; API regression tests exercise conflict checks. |
| Financial details, p14 | wizard step 4; externalBookingContract.js | Agreed advance remains separate from actual receipts. Browser test: contract 50,000, agreed advance 15,000, no automatic receipt; recording 10,000 receipt yields 40,000 outstanding. |
| Source/documents, p15 | shared/externalBookingLifecycle.js; externalBookings.routes.js | Added explicit GOOGLE and OTHER_PLATFORM sources. Existing private document purpose/upload/retry retained; internal request hashes stripped from returned history. Admin document downloads now permission-gated, audited and signed for five minutes. |
| Confirmation/calendar, p15 | externalBookingCalendar.js; ExternalBookings.jsx | Added private ICS export with stable UID, saved UTC dates, no contact details and optional one-hour/one-day reminder. Users import the file into their calendar; no pretend server SMS/email reminder. |
| Admin reflection, pp15/17 | admin/routes/externalBookingRegistry.routes.js; admin/ExternalBookingRegistry.jsx | Added dedicated registry reading the same canonical VendorBlockout records (no duplicate mirror). Filters: Partner/name/category, event date range, city, source, lifecycle, administrative review and recorded conflict-review state. Detail performs a current operational feasibility check. |
| Admin flags/audit, p17 | externalBookingRegistry.routes.js | Flag/resolve with permission, current revision, reason and idempotency key. Append-only embedded history, actor/time/before/after saved atomically. Original Partner declarations and money untouched. |
| Photographer gallery, p16 | ClientGalleries.jsx; existing event-media module | Separate existing gallery implementation retained. New Smart Media/unrelated dirty files not merged or deployed. Live storage, policies and delivery are not claimed verified by this batch. |

## Remaining explicit limits

- Team calendar visibility requires a real organization/team membership access model. External records remain Partner-private plus authorized admin access; there is no misleading Team toggle granting broad access.
- A server-delivered external booking reminder worker is not implemented. The new calendar file is a working local export, and notification delivery belongs to the user's calendar after import.
- Expenses/profit accounting and external-payment bank/provider reconciliation are not invented. External receipts remain declarations.
- New records still follow the established lifecycle: create enquiry/hold/confirmed, then transition through in-progress/completed or cancellation with history. The form does not bypass operational lifecycle checks to claim past completion.
- The registry conflict filter means saved CONFLICT_REVIEW status, explicitly labelled. Open a record for current live conflict evaluation; it is not a cached claim that every record was rechecked globally.
- Existing required customer/contact policy is preserved: optional private details can be omitted; supplied details must validate. The reference document itself distinguishes recommended fields and approved policy.
- Reward/trip budget, storage retention, team authorization and related policies need real product configuration; illustrative mockup values were not made live.

## Implementation routes

- Partner: /vendor/external-bookings, Add external booking (six existing steps), saved booking detail, record receipt/refund, private calendar reminder.
- Admin: /admin/external-bookings, with link to /admin/availability.
- API: /api/admin/availability/external-bookings (inherited requireAdminAuth + vendors.read). PII additionally requires availability.personal.read; money additionally requires payments.read; private documents require both. Reviews require vendors.update.

## Verification completed

- 7 new registry integration tests pass: real Partner-save/admin reflection, retry de-duplication, no Core booking creation, auth, PII/finance redaction, escaped filters/date ranges, flag idempotency/revisions, pre-pagination review filter and private document access/audit/expiry.
- 88 existing external-readiness and unified-product tests pass, covering scheduling, external finance/lifecycle and owner/tenant boundaries.
- 57 frontend tests pass, including 4 new calendar/coordinates tests (UTC timing, stable identity, alarm, UTF-8 line folding, injection resistance, closed-state rejection and coordinate normalization).
- Sidebar TypeScript check and Vite production build pass. Output: tmp/qa/handbook-review/site; API points only to local port 4144.
- Browser verified all six wizard steps, synthetic confirmed save, agreed-vs-actual advance separation, actual reported receipt and outstanding update, corresponding admin record and amounts, administrative flag save, and restricted staff list redaction.
- Partner page widths 390 and 320: document/client/scroll widths match, no horizontal overflow. Admin registry also checked at 390 with no document overflow.
- Browser calendar-download capture timed out in the browser-control tool; no successful browser download is claimed. Calendar content generation is covered by automated tests.
- No live Cloudinary/AI/email/SMS provider or production Atlas record used. Provider-specific live document delivery still needs environment verification before release.

## Local review

Run the already-built preview with node server/scripts/preview-external-booking-handbook.js. It starts an ephemeral MongoDB, real API on 127.0.0.1:4144 and built frontend on 127.0.0.1:5248. The helper only binds to loopback, disables live providers and is not mounted in the production application.

1. http://127.0.0.1:5248/__qa/partner - opens a synthetic Partner session and the external booking workspace.
2. http://127.0.0.1:5248/__qa/admin - opens authorized synthetic staff and the new registry.
3. http://127.0.0.1:5248/__qa/restricted - optional restricted staff verification; it replaces the admin session in that browser, so revisit /__qa/admin afterwards to restore full staff review.

Choose Add external booking; complete Customer, Event, Resources, Financial, Documents and Confirm. Set a future date and distinct resource/time when testing a confirmed booking. Save, then record an actual receipt separately. Open Admin registry and inspect the same event, review flag and financial declarations. Use Edit/reschedule and Calendar for operational changes. Import downloaded .ics into a calendar to test that calendar application's own reminder.

The helper's seeded Demo Wedding Coverage uses 20 February 2027 and reserves Camera Kit A/Lead Photographer with setup/travel/pack-up buffers. Try an overlap to see a real conflict response; do not bypass it. All data is synthetic and disappears when the helper MongoDB stops.

## Release status

This work is left as local vendor-dev changes for user review. No git push, production branch promotion, AWS deployment, DNS or production database mutation was performed for this request. The worktree contained substantial preexisting edits; no wholesale stage/commit was made.


## Follow-up: visual step-by-step form

At the user's request, the external booking presentation now has a desktop step rail and mobile compact progress bar, Individual/Company selection cards, grouped event/date/venue sections, resource allocation cards, prominent agreement values, private upload area and a final booking-summary card with edit shortcuts. Advanced map, buffer and note fields are progressively disclosed. Creating/editing has its own focused workspace: list, totals and duplicate page heading are hidden until closing or saving. Existing backend payload, permission, financial and retry logic are reused. Light/dark palettes and reduced-motion preference are supported.

Verification: production preview build and 57 frontend tests passed; sidebar TypeScript passed. Browser navigated all six redesigned steps, entered synthetic client/date/prices, saved the enquiry successfully, and inspected both themes. At 390px and 320px viewport/document/scroll widths matched, with no document overflow. Preview remains local vendor-dev; no production push.

## Follow-up: complete responsive workflow QA

All six steps were traversed in the browser at 320, 390, 768 and 1440 CSS pixels; document scroll width matched viewport width at every step. Light and dark layouts were visually inspected. The final refreshed preview reported no browser console errors.

Browser checks covered Individual/Company fields, invalid international phone, overnight end date, incomplete map coordinates, HTTPS map URL, missing resource allocation, catalogue service and setup buffer, advance exceeding contract amount, declaration-gated save and missing tentative-hold expiry. A synthetic confirmed booking saved successfully with agreed advance 15,000 and actual receipts zero. Editing into the seeded resource overlap returned a schedule conflict; correcting the date saved successfully.

Three fixes resulted from testing:

- Validate only fields belonging to the current step, so an invalid map URL cannot trap the user on Customer after Back navigation.
- Preserve the immutable acquisition source during commercial edits by updating subdocument children. Mongoose stripped the immutable field when replacing the parent subdocument. A regression now asserts GOOGLE survives both PATCH and a fresh GET. Browser retest preserved Google, recorded receipts 15,000 and outstanding 45,000.
- Always reset the upload input after selection, including the document-count rejection, so users can retry the same selection. Shared client validation now has exact size-limit, supported MIME and combined existing/queued document-count tests. Server checks still validate file signatures and ownership independently.

Validation after fixes: 61 frontend tests, 95 backend integration tests, sidebar TypeScript and Vite production build pass. Logs are in tmp/qa/handbook-review/mobile-step-tests.log, mobile-backend-tests.log, sidebar-typecheck.log and mobile-step-build.log.

Browser file-chooser and calendar-download automation did not complete reliably. No successful live upload/download is claimed. Upload validation, tenant access, signed download metadata and idempotency are covered by automated tests with mocked storage; live Cloudinary delivery remains a pre-release check. No production services or Atlas data were used. Changes remain local on vendor-dev, and the local form is open for review.

## Follow-up: remaining upload/retry review

Added and passed a real API/ephemeral-database regression with mocked storage outage: a failed upload leaves the saved booking revision, attachments and audit history unchanged; retrying the same key succeeds exactly once; replay does not re-upload; changing file bytes with that key returns 409. Booking count and financial declarations remain unchanged. Both targeted upload integration tests pass (upload-retry-tests.log). The previous full 95-test backend result remains valid for its earlier snapshot; the new targeted test was run separately.

Review now distinguishes already saved documents from pending selections, including when editing an existing booking. The Documents step also shows the saved count. Calendar feedback says download requested rather than claiming an unobserved successful download. Removed a duplicate initialization key that generated a build warning. The 61 frontend tests and rebuilt preview pass.

Remaining release checks: browser-selected file upload through actual private Cloudinary storage, opening the resulting signed download and verifying expiry; actual .ics download and import into a calendar app. Browser event capture previously stalled, and the local preview deliberately disables live providers, so these are still unverified. Production promotion/deployment has not been requested for this review batch. Team sharing, a server reminder worker and expenses/reconciliation remain the explicitly documented feature limits above.

## Actual storage and calendar verification

The opt-in verify-external-booking-live-storage.js check passed using only an ephemeral database and a synthetic PDF against real Cloudinary. Signed download returned 200 with matching SHA-256; unsigned access returned 401; a 12-second test link returned 200 before expiry and 401 afterwards. Idempotent replay retained one attachment, and the synthetic remote asset was removed successfully. Evidence: tmp/qa/handbook-review/live-storage/report.json. No production MongoDB records were written.

Google Calendar native-browser import returned “Imported 1 out of 1 event.” The event detail showed 20 February 2027 22:00 to 21 February 2027 02:00, Private visibility and a one-hour notification. The synthetic event was deleted afterwards (Event deleted confirmation). The file used the actual saved API timestamps and the production calendar generator. Partner UI file-picker upload remains a separate pending browser check; API/provider upload and calendar import are verified.

## Entry-point review against PDF

PDF page 8 places Add External Booking in Bookings & Operations, alongside the separate external booking source view; page 13 describes the six-step form. Desktop navigation is sidebar → Bookings & Operations; mobile is More → Bookings & Operations. The calendar also provides Add External Booking. Browser confirmed the More menu and booking-source tabs. Corrected the Bookings page Add action to /vendor/external-bookings?new=1 so it opens the form directly, retaining /vendor/external-bookings for the list tab. External booking/calendar pages now highlight their Bookings parent in navigation. The full PDF mockup's All Bookings aggregation is not implemented by these separate source tabs.
