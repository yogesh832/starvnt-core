# Wedding offers campaign delivery

Updated 13 December 2026 (Asia/Kolkata).

The public destination is `https://starvnt.com/offers`. The page uses the user's exact Bengali headline, the six requested benefits, Burgundy/Champagne Gold/Ivory styling and the current STARVNT office address: 448, Michael Nagar, Madhyamgram, Kolkata, West Bengal – 700133, India.

## Implementation

- Source campaign copy is maintained in `web/content/wedding-offers.json`; `web/scripts/build-offers-page.mjs` generates crawlable HTML. The normal web build regenerates it. Existing Customer and Partner business logic and unrelated worktree changes are preserved.
- Six benefit cards expose eligibility and exclusions. The five-stage journey distinguishes registration, an eligible campaign reference, an office visit, authorized verification/redemption and consultation/quotation/booking/payment.
- Registration uses the existing STARVNT Customer login with a validated local `/offers#registration` return. The separate invitation application is never involved in Customer coupon registration, authentication, terms, verification or redemption. The protected Core API creates a persistent `SV-WED-…` Coupon ID, unique per Customer and campaign, and returns the same ID on repeat or concurrent registration. No reward is awarded online.
- Core-owned Atlas collections `WeddingOfferCampaign` and `WeddingOfferRegistration` store availability, accepted terms, Customer ownership, state transitions, reward details and atomic audit entries. Registration opens for this authorized campaign; authorized staff can pause/reopen it with an audited reason. No campaign expiry, prize stock or financing provider is invented. The earlier 31 May 2027 Partner promo validity is not applied to this separate campaign.
- The current phone from the existing campaign is preserved as call-only. Conflicting poster phone/address details and online scratch-to-win statements were not copied. Illustrative visuals are labelled; no synthetic customer testimonials or ratings are presented.

## SEO and performance

The page includes one canonical `/offers` URL, a unique title/description, Open Graph/Twitter preview, Organization/address, WebPage, Breadcrumb and factual ItemList JSON-LD. It contains no invented Product price or aggregate rating. Main-site navigation, terms, contact, planning and `/invitation` links remain connected. The main sitemap already contains `/offers`.

Visible offer copy, terms and FAQs are in the initial HTML. The page needs no React bundle or third-party font for rendering. The hero has responsive AVIF/WebP variants, an aligned responsive preload, high fetch priority and explicit dimensions; card photos are lazy-loaded with responsive sources and dimensions. The 800px AVIF hero is 29,695 bytes and the 1200px AVIF is 54,666 bytes. A separate JPEG supports social sharing.

Optional GTM analytics is denied until consent, loaded once after acceptance and updated on withdrawal. Custom page/CTA events omit query strings, private form values and fake purchase conversions. GTM/GA property configuration and Search Console access/indexing are not verified merely by adding markup. Asset loading follows [Google's LCP guidance](https://web.dev/articles/optimize-lcp/).

## Validation

CSS and the consent script use content-hash URL versions so the newly released assets are not hidden behind stale browser caches. Browser verification confirmed that the current caption and label styles loaded after versioning.

- 107 frontend regression tests passed on the clean Customer release checkout, including four new offers/SEO/asset-budget/consent checks; Sidebar TypeScript validation passed.
- Production build passed with Customer/Partner API origins configured. It retains the pre-existing warning about a large Partner chunk; this does not add that bundle to the static offers landing page.
- Thirteen new Core Wedding Offers tests pass against an isolated local MongoDB; they validate the actual Customer campaign rather than the independent invitation prototype.
- Desktop and 390px/320px browser checks verified offer content, responsive assets, no horizontal overflow, no broken images, menu selection auto-close, Escape-key close and keyboard FAQ expansion. Small caption/label colors were darkened after contrast review.
- Main-site root pages and app routes have not been replaced by this work. A production end-to-end signup/redemption test, public crawler inspection, Search Console submission and field Core Web Vitals remain release checks, not claimed results.

## Release and infrastructure

Customer marketing assets belong to `customer-dev` and are promoted to `customer` when release prerequisites are met. Shared Caddy routing belongs to the Vendor/Core product line; its prepared `/offers` static handler must be included in `main` before the final public path is declared live. Do not merge unrelated development changes.

Final architecture: `starvnt.com` serves the brand, Customer platform, `/invitation` marketing page and `/offers`; `invitation.starvnt.com` hosts the independent invitation application/backend; `partner.starvnt.com` remains the Partner product. Application data remains in the existing Atlas setup.

Existing AWS Mumbai EC2 `i-050ba337d9d81dd2c` is reused. DNS is managed through Banglar Server; Caddy provides HTTPS. No new EC2, load balancer, ASG capacity or fixed compute service was provisioned for this offers page. Incremental fixed compute cost for this static-page change is zero; existing hosting, transfer, storage, monitoring and optional API/provider usage still apply. Actual monthly bills depend on usage.

The independent invitation subdomain DNS/cutover remains a separate migration. Offers registration no longer depends on that hostname. Preserve the existing `/invite` application proxy until its independent cutover is ready.

## Coupon operation and test scope

- Customer: `/offers#registration` → Customer login → accept current campaign terms → Generate my Coupon ID. Refresh/relogin reads the same saved coupon. The private receipt is not embedded in crawlable HTML or analytics.
- Staff: `https://partner.starvnt.com/admin/wedding-offers`. Read requires `financeCoupons.read` or `financeCoupons.manage`; state changes require `financeCoupons.manage`. Super Admin retains its existing permission behavior.
- `REGISTERED` → `VERIFIED` requires a physical office visit, identity confirmation and notes. `VERIFIED` → `REDEEMED` separately requires eligibility confirmation, one of all six benefits, exact service scope, written conditions, future reward validity and approval reason. Optimistic revisions prevent concurrent double approval/redemption; state and audit are saved in one MongoDB document update.
- Package discount range is 30–50%; Lucky Coupon discount must be greater than zero and at most 100%, limited to the stated services. Travel is limited to Digha/Puri/Darjeeling with itinerary conditions. EMI requires an actual provider and verified approval reference plus written financing conditions. Photography and décor use explicitly recorded eligible inclusions. Benefits are not silently stacked.
- Redemption records an approved entitlement; it never fabricates a random prize, confirms lender credit, changes a booking price, charges a payment or marks a booking paid. Existing consultation, written quote, booking and payment workflows follow; the Customer receipt links back to event planning.
- New backend regression suite covers six reward types, Customer/Partner/Admin boundaries, consent and ownership, concurrency/idempotency, office prerequisites, invalid/expired reward terms, stale revisions, permissions, availability pause and audit persistence.
- `server/scripts/verify-wedding-offers.js` tests real Customer OTP/password login, the local Offers return, persisted Coupon ID, staff office verification, staff redemption, Customer reward visibility and responsive widths using ephemeral MongoDB and a local SMTP sink. No test connects to production Atlas or sends real mail.

Earlier invitation prototype tests are not evidence for this Customer flow. Release validation on 13 December 2026: 107 Customer frontend tests, 50 Partner frontend tests, both Sidebar TypeScript checks, Partner performance budgets and both production builds passed. All 13 new Wedding Offers API tests passed. The isolated browser test passed nine checks including real SMTP-sink OTP/password login, Customer return, saved Coupon ID on refresh, separate office verification, approved redemption visibility, 390px/320px no-overflow and no Customer runtime errors. Screenshots/report are under `tmp/qa/wedding-offers` in the clean Core release checkout. Search Console verification, indexing and measured field Core Web Vitals are not claimed by these application tests.
