# Wedding offers campaign delivery

Updated 13 December 2026 (Asia/Kolkata).

The public destination is `https://starvnt.com/offers`. The page uses the user's exact Bengali headline, the six requested benefits, Burgundy/Champagne Gold/Ivory styling and the current STARVNT office address: 448, Michael Nagar, Madhyamgram, Kolkata, West Bengal – 700133, India.

## Implementation

- Source campaign copy is maintained in `web/content/wedding-offers.json`; `web/scripts/build-offers-page.mjs` generates crawlable HTML. The normal web build regenerates it. Existing Customer and Partner business logic and unrelated worktree changes are preserved.
- Six benefit cards expose eligibility and exclusions. The five-stage journey distinguishes registration, an eligible campaign reference, an office visit, authorized verification/redemption and consultation/quotation/booking/payment.
- Registration links to the independent platform's existing `/welcome-rewards` route, which shows registration to signed-out visitors and the campaign to authenticated users. No fake Coupon ID, online scratch result, guaranteed prize, fabricated inventory, lender or expiry is generated on the marketing page.
- Existing approved campaign configuration remains authoritative. No new campaign was activated or production coupon records altered. The earlier 31 May 2027 promo validity was not assumed to apply to an unconfigured Lucky Coupon campaign.
- The current phone from the existing campaign is preserved as call-only. Conflicting poster phone/address details and online scratch-to-win statements were not copied. Illustrative visuals are labelled; no synthetic customer testimonials or ratings are presented.

## SEO and performance

The page includes one canonical `/offers` URL, a unique title/description, Open Graph/Twitter preview, Organization/address, WebPage, Breadcrumb and factual ItemList JSON-LD. It contains no invented Product price or aggregate rating. Main-site navigation, terms, contact, planning and `/invitation` links remain connected. The main sitemap already contains `/offers`.

Visible offer copy, terms and FAQs are in the initial HTML. The page needs no React bundle or third-party font for rendering. The hero has responsive AVIF/WebP variants, an aligned responsive preload, high fetch priority and explicit dimensions; card photos are lazy-loaded with responsive sources and dimensions. The 800px AVIF hero is 29,695 bytes and the 1200px AVIF is 54,666 bytes. A separate JPEG supports social sharing.

Optional GTM analytics is denied until consent, loaded once after acceptance and updated on withdrawal. Custom page/CTA events omit query strings, private form values and fake purchase conversions. GTM/GA property configuration and Search Console access/indexing are not verified merely by adding markup. Asset loading follows [Google's LCP guidance](https://web.dev/articles/optimize-lcp/).

## Validation

CSS and the consent script use content-hash URL versions so the newly released assets are not hidden behind stale browser caches. Browser verification confirmed that the current caption and label styles loaded after versioning.

- 106 frontend regression tests passed on the clean Customer release checkout, including four new offers/SEO/asset-budget/consent checks; Sidebar TypeScript validation passed.
- Production build passed with Customer/Partner API origins configured. It retains the pre-existing warning about a large Partner chunk; this does not add that bundle to the static offers landing page.
- Three existing isolated MongoDB coupon/reward tests passed: discount engine, smart coupon lifecycle/concurrency and physical-office rewards lifecycle/security. They use synthetic replica-set databases, not production customer accounts or Atlas records.
- Desktop and 390px/320px browser checks verified offer content, responsive assets, no horizontal overflow, no broken images, menu selection auto-close, Escape-key close and keyboard FAQ expansion. Small caption/label colors were darkened after contrast review.
- Main-site root pages and app routes have not been replaced by this work. A production end-to-end signup/redemption test, public crawler inspection, Search Console submission and field Core Web Vitals remain release checks, not claimed results.

## Release and infrastructure

Customer marketing assets belong to `customer-dev` and are promoted to `customer` when release prerequisites are met. Shared Caddy routing belongs to the Vendor/Core product line; its prepared `/offers` static handler must be included in `main` before the final public path is declared live. Do not merge unrelated development changes.

Final architecture: `starvnt.com` serves the brand, Customer platform, `/invitation` marketing page and `/offers`; `invitation.starvnt.com` hosts the independent invitation application/backend; `partner.starvnt.com` remains the Partner product. Application data remains in the existing Atlas setup.

Existing AWS Mumbai EC2 `i-050ba337d9d81dd2c` is reused. DNS is managed through Banglar Server; Caddy provides HTTPS. No new EC2, load balancer, ASG capacity or fixed compute service was provisioned for this offers page. Incremental fixed compute cost for this static-page change is zero; existing hosting, transfer, storage, monitoring and optional API/provider usage still apply. Actual monthly bills depend on usage.

As of this validation, `invitation.starvnt.com` still returns NXDOMAIN. The previously inspected Banglar panel reports expired/inactive domain management. Consequently the final registration hostname and public end-to-end journey cannot yet be verified. Do not publish a knowingly broken registration CTA, claim indexing success or mark the final migration complete. Existing production remains in place until DNS/SSL and the independent app cutover are ready.
