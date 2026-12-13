import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assetUrl = name => `/${name}?v=${createHash('sha256').update(readFileSync(path.join(root, 'public', name), 'utf8').replace(/\r\n/g, '\n')).digest('hex').slice(0, 12)}`;
export const offersContent = JSON.parse(readFileSync(path.join(root, 'content/wedding-offers.json'), 'utf8'));
const esc = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const iconPaths = {
  camera: '<path d="M14.5 4h-5L7 7H3v13h18V7h-4z"/><circle cx="12" cy="13" r="4"/>',
  sparkles: '<path d="m12 3 2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4zM20 2v4M18 4h4"/>',
  flower: '<path d="M12 12c-9-10 7-14 0 0 10-9 14 7 0 0 9 10-7 14 0 0-10 9-14-7 0 0Z"/><circle cx="12" cy="12" r="2"/>',
  plane: '<path d="m22 2-7 20-4-9-9-4Z M11 13 22 2"/>',
  gift: '<path d="M3 8h18v4H3zM5 12v9h14v-9M12 8v13"/><path d="M12 8H8a3 3 0 1 1 3-3zM12 8h4a3 3 0 1 0-3-3z"/>',
  wallet: '<path d="M3 6h16v15H3zM3 6V3h14v3M15 11h6v5h-6z"/><path d="M17 13.5h1"/>',
  arrow: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
};
const icon = (name, className = '') => `<svg class="${className}" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPaths[name] || iconPaths.sparkles}</svg>`;
const nav = '<a href="/#experiences">Weddings &amp; services</a><a href="/invitation">Digital invitations</a><a href="/offers" aria-current="page">Lucky Coupon offers</a><a href="#how-it-works">How it works</a><a href="#campaign-terms">Terms &amp; conditions</a><a href="#contact">Contact us</a>';
const action = (url, label, name, secondary = false) => `<a class="offer-button${secondary ? ' secondary' : ''}" href="${esc(url)}" data-action="${esc(name)}">${esc(label)}${icon('arrow')}</a>`;

export function renderOffersPage(content = offersContent) {
  const office = content.office;
  const title = 'Wedding Offers & Lucky Coupon in Kolkata | STARVNT';
  const description = 'Explore STARVNT wedding offers in Kolkata and Madhyamgram: selected-service shoots, 30%–50% package savings and office-verified Lucky Coupon rewards. Terms apply.';
  const image = 'https://starvnt.com/marketing/offers/starvnt-wedding-offers-social.jpg';
  const schema = {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', '@id': 'https://starvnt.com/#organization', name: office.name, url: 'https://starvnt.com/', telephone: office.phone, address: { '@type': 'PostalAddress', streetAddress: office.street, addressLocality: office.locality, addressRegion: office.state, postalCode: office.postalCode, addressCountry: 'IN' } },
      { '@type': 'WebPage', '@id': `${content.canonical}#webpage`, url: content.canonical, name: title, description, inLanguage: ['en-IN', 'bn-IN'], primaryImageOfPage: { '@type': 'ImageObject', url: image, width: 1200, height: 800 }, publisher: { '@id': 'https://starvnt.com/#organization' }, about: { '@id': `${content.canonical}#benefits` } },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'STARVNT', item: 'https://starvnt.com/' }, { '@type': 'ListItem', position: 2, name: 'Wedding offers', item: content.canonical }] },
      { '@type': 'ItemList', '@id': `${content.canonical}#benefits`, name: 'Conditional wedding campaign benefits', itemListElement: content.offers.map((offer, index) => ({ '@type': 'ListItem', position: index + 1, url: `${content.canonical}#${offer.id}`, name: offer.title, description: `${offer.description} ${offer.terms.join(' ')}` })) },
    ],
  };
  const cards = content.offers.map(offer => `<article class="benefit-card benefit-${esc(offer.id)}" id="${esc(offer.id)}">
    ${offer.image ? `<div class="benefit-photo"><img src="/marketing/offers/${offer.image}-480.webp" srcset="/marketing/offers/${offer.image}-480.webp 480w, /marketing/offers/${offer.image}-800.webp 800w" sizes="(max-width: 680px) calc(100vw - 40px), (max-width: 1000px) 45vw, 360px" width="800" height="597" loading="lazy" decoding="async" alt="${esc(offer.alt)}"><span>Illustrative campaign visual</span></div>` : `<div class="benefit-illustration" aria-hidden="true">${icon(offer.icon)}${offer.destinations ? `<div class="destination-pills">${offer.destinations.map(d => `<span>${esc(d)}</span>`).join('')}</div>` : `<span>${offer.id === 'lucky-coupon' ? 'A LITTLE LUCK' : 'PLAN WITH CLARITY'}</span>`}</div>`}
    <div class="benefit-copy"><span class="benefit-label">${icon(offer.icon)}${esc(offer.label)}</span><span class="benefit-badge">${esc(offer.badge)}</span><h3>${esc(offer.title)}</h3><p>${esc(offer.description)}</p><details class="offer-terms"><summary>Eligibility &amp; exclusions <span aria-hidden="true">+</span></summary><ul>${offer.terms.map(term => `<li>${esc(term)}</li>`).join('')}</ul></details></div>
  </article>`).join('\n');
  const journey = content.journey.map((step, index) => `<li><span class="journey-number">0${index + 1}</span><h3>${esc(step.label)}</h3><p>${esc(step.description)}</p></li>`).join('\n');
  const faqs = content.faqs.map(faq => `<details><summary>${esc(faq.question)}<span aria-hidden="true">+</span></summary><p>${esc(faq.answer)}</p></details>`).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#4b1e2b">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index,follow,max-image-preview:large">
  <link rel="canonical" href="${esc(content.canonical)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="STARVNT ENTERTAINMENT">
  <meta property="og:locale" content="en_IN">
  <meta property="og:locale:alternate" content="bn_IN">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(content.canonical)}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:width" content="1200"><meta property="og:image:height" content="800">
  <meta property="og:image:alt" content="Illustrative STARVNT wedding consultation with a couple and gold reward envelopes">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${image}">
  <link rel="icon" href="/brand/favicon-64.png">
  <link rel="stylesheet" href="${assetUrl('marketing/offers.css')}">
  <link rel="preload" as="image" type="image/avif" href="/marketing/offers/wedding-coupon-consultation-800.avif" imagesrcset="/marketing/offers/wedding-coupon-consultation-480.avif 480w, /marketing/offers/wedding-coupon-consultation-800.avif 800w, /marketing/offers/wedding-coupon-consultation-1200.avif 1200w" imagesizes="(max-width: 900px) calc(100vw - 40px), 50vw" fetchpriority="high">
  <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>
  <script src="${assetUrl('marketing/consent.js')}" defer></script>
  <script src="${assetUrl('marketing/offers-registration.js')}" defer></script>
</head>
<body class="offers-page">
<a class="skip" href="#main">Skip to content</a>
<header class="offer-header"><div class="shell header-inner">
  <a class="offer-brand" href="/" aria-label="STARVNT home"><img src="/brand/favicon-64.png" width="40" height="40" alt=""><span>STARVNT<small>ENTERTAINMENT</small></span></a>
  <nav class="offer-nav" aria-label="Main navigation"><a href="/#experiences">Weddings &amp; services</a><a href="/invitation">Digital invitations</a><a href="/offers" aria-current="page">Offers</a><a href="#contact">Contact</a></nav>
  <a class="header-cta" href="${esc(content.registrationUrl)}" data-action="header_coupon_registration">Register for Lucky Coupon ${icon('arrow')}</a>
  <details class="mobile"><summary aria-label="Navigation menu">Menu <span aria-hidden="true">☰</span></summary><nav aria-label="Mobile navigation">${nav}<a href="/?plan=true">Book your event</a></nav></details>
</div></header>
<main id="main">
<section class="offer-hero shell" aria-labelledby="campaign-title">
  <div class="hero-copy"><div class="campaign-eyebrow"><span class="tiny-diamond" aria-hidden="true">✦</span>${esc(content.name)}</div>
    <p class="english-intro">Your wedding. A little more wonderful.</p>
    <h1 id="campaign-title" lang="bn">${esc(content.headline)}</h1>
    <p class="hero-tagline">${esc(content.tagline)}</p>
    <p class="hero-description">A little luck for your big day. Explore wedding benefits, keep your Coupon ID and meet us at our Madhyamgram office to discover what your eligible celebration can include.</p>
    <div class="hero-actions">${action(content.registrationUrl, 'Register for Lucky Coupon', 'hero_coupon_registration')}${action('#benefits', 'Explore the offers', 'explore_benefits', true)}</div>
    <p class="hero-note">Selected services &amp; packages. Office verification required. Registration does not guarantee a reward.</p>
  </div>
  <figure class="hero-visual"><picture>
    <source type="image/avif" srcset="/marketing/offers/wedding-coupon-consultation-480.avif 480w, /marketing/offers/wedding-coupon-consultation-800.avif 800w, /marketing/offers/wedding-coupon-consultation-1200.avif 1200w" sizes="(max-width: 900px) calc(100vw - 40px), 50vw">
    <img class="hero-image" src="/marketing/offers/wedding-coupon-consultation-800.webp" srcset="/marketing/offers/wedding-coupon-consultation-480.webp 480w, /marketing/offers/wedding-coupon-consultation-800.webp 800w, /marketing/offers/wedding-coupon-consultation-1200.webp 1200w" sizes="(max-width: 900px) calc(100vw - 40px), 50vw" width="1200" height="800" fetchpriority="high" loading="eager" decoding="async" alt="Illustrative wedding consultation with a couple, a consultant and gold reward envelopes">
    </picture><div class="hero-reward"><span>LUCKY COUPON REWARDS</span><strong><small>UP TO</small>100<em>%</em><small>OFF</small></strong><span>ON SELECTED SERVICES</span></div><figcaption>Illustrative campaign visual · Every wedding has its own story.</figcaption>
  </figure>
</section>
<div class="campaign-ribbon"><div class="shell"><span>${icon('gift')} Registration online</span><i aria-hidden="true">✦</i><span>${icon('pin')} Verification at our office</span><i aria-hidden="true">✦</i><span>${icon('sparkles')} Clear terms before booking</span></div></div>
<section class="offer-section shell" id="benefits" aria-labelledby="benefits-title"><div class="section-heading"><div><span class="eyebrow">A little extra for your celebration</span><h2 id="benefits-title">Beautiful possibilities.<br><em>Thoughtfully chosen.</em></h2></div><p>From the first photograph to your first getaway, discover selected-service privileges. Your verified coupon and written quotation confirm what is included.</p></div><div class="benefits-grid">${cards}</div><p class="section-footnote">Benefits are conditional and are not automatically combined. Confirm eligible services, approved reward, availability and all applicable charges in writing.</p></section>
<section class="journey-section" id="how-it-works" aria-labelledby="journey-title"><div class="shell"><span class="eyebrow">From a little curiosity to a beautiful celebration</span><h2 id="journey-title">Your Lucky Coupon journey.</h2><p class="journey-intro">Register online. Bring your reference. Let our team take you through the rest.</p><ol class="journey-grid">${journey}</ol><div class="journey-bottom"><p>${icon('pin')} Online registration and actual reward redemption are separate steps.</p>${action(content.registrationUrl, 'Begin your registration', 'journey_coupon_registration')}</div></div></section>
<section class="offer-section shell packages-section" aria-labelledby="packages-title"><div><span class="eyebrow">One wedding. Every thoughtful detail.</span><h2 id="packages-title">Make room for<br><em>what matters to you.</em></h2><p>Photography, décor, planning and a celebration that feels personal. Tell us your priorities; our team can explain eligible packages and prepare a written quotation.</p><div class="hero-actions">${action('/?plan=true', 'Discuss your wedding', 'wedding_consultation')}${action('/invitation', 'Explore free invitations', 'digital_invitation', true)}</div></div><div class="planning-note"><span class="note-symbol" aria-hidden="true">✧</span><p class="note-title">Your celebration.<br>Your choices.</p><ul><li>Review services and package inclusions</li><li>Confirm your approved reward at the office</li><li>Receive a clear, written quotation</li><li>Book when you are ready</li></ul><a href="/#experiences" data-action="wedding_services">Explore wedding services ${icon('arrow')}</a></div></section>
<section class="offer-section shell" id="registration" aria-labelledby="registration-title"><div class="registration-panel" id="coupon-registration"><span class="eyebrow">Your Customer account. Your saved Coupon ID.</span><h2 id="registration-title">Begin your Lucky Coupon journey.</h2><p>Register here using STARVNT Customer login. This campaign is separate from Digital Invitations. Online registration creates a Coupon ID; staff verify and redeem eligible rewards at our office.</p><p id="coupon-message" role="status" aria-live="polite">Select Refresh to check your Customer session and coupon.</p><div id="coupon-login"><div class="hero-actions"><a class="offer-button" href="/login?as=customer&amp;next=%2Foffers%23registration">Customer login / register</a></div></div><form id="coupon-form" hidden><label class="coupon-check"><input id="coupon-accept" type="checkbox" required> I accept the <a href="#campaign-terms">campaign conditions</a>, including one Coupon ID per Customer account, office verification, eligibility and no guaranteed reward.</label><button type="submit" class="offer-button">Generate my Coupon ID</button></form><div id="coupon-receipt" class="coupon-receipt" hidden></div><button id="coupon-refresh" type="button" class="offer-button secondary">Refresh my coupon</button><noscript><p>JavaScript is required to securely register and view your saved Coupon ID. Sign in as a Customer and enable JavaScript, or contact the office for assistance.</p></noscript></div></section>
<section class="terms-section" id="campaign-terms" aria-labelledby="terms-title"><div class="shell terms-grid"><div><span class="eyebrow">Clarity is part of the experience</span><h2 id="terms-title">Good surprises.<br><em>Clear conditions.</em></h2><p>These are the existing STARVNT campaign principles. The approved campaign settings and your individual claim terms determine current availability and validity.</p><a class="text-link" href="${esc(content.termsUrl)}" data-action="campaign_terms">View current campaign terms ${icon('arrow')}</a></div><div class="conditions-panel"><h3>Before you register</h3><ul><li>One active claim per eligible registered account per campaign. Coupon references are non-transferable and cannot be exchanged for cash.</li><li>An office visit, identity and eligibility checks, and authorized staff confirmation are required before reward activation or redemption.</li><li>“Up to 100% OFF” is the maximum possible discount on selected services. It does not promise a free wedding or a guaranteed reward.</li><li>Package inclusions, exclusions, taxes, travel costs, cancellation and rescheduling conditions must be confirmed in your written quotation and booking terms.</li><li>Current campaign dates, inventory and claim conditions apply. Registration does not extend validity or activate an unavailable campaign.</li><li>Honeymoon and EMI benefits have separate eligibility and terms. No financing approval or free travel is guaranteed.</li></ul><p>Digital invitation creation remains free and separate from paid wedding bookings or coupon participation.</p></div></div></section>
<section class="offer-section shell faq-section" aria-labelledby="faq-title"><div><span class="eyebrow">A few helpful answers</span><h2 id="faq-title">Before your<br><em>beautiful beginning.</em></h2><p>Questions about wedding offers in Kolkata or an office visit? Speak with the STARVNT team before making a booking decision.</p><a class="text-link" href="tel:${esc(office.phone)}">Call ${esc(office.phoneDisplay)} ${icon('arrow')}</a></div><div class="offer-faq">${faqs}</div></section>
<section class="office-section" id="contact" aria-labelledby="office-title"><div class="shell office-grid"><div><span class="eyebrow">Come in. Let's make a plan.</span><h2 id="office-title">Your story starts<br><em>with a conversation.</em></h2><p>Bring your Coupon ID, your wedding ideas and your questions. Our team will guide you through eligibility, approved rewards and the next steps.</p><div class="hero-actions">${action(office.mapsUrl, 'Get office directions', 'office_directions')}${action('/?plan=true', 'Book your event', 'book_event', true)}</div></div><address><span class="office-pin">${icon('pin')}</span><strong>${esc(office.name)}</strong><span>${esc(office.street)},<br>${esc(office.locality)},<br>${esc(office.state)} – ${esc(office.postalCode)}, ${esc(office.country)}.</span><a href="tel:${esc(office.phone)}">${esc(office.phoneDisplay)} <small>Call only</small></a><a href="mailto:${esc(office.email)}">${esc(office.email)}</a></address></div></section>
</main>
<footer class="offer-footer"><div class="shell footer-top"><a class="offer-brand" href="/"><img src="/brand/favicon-64.png" width="36" height="36" alt=""><span>STARVNT<small>ENTERTAINMENT</small></span></a><p>${esc(content.tagline)}</p><nav aria-label="Footer navigation"><a href="/#experiences">Wedding services</a><a href="/invitation">Digital invitations</a><a href="https://partner.starvnt.com">For partners</a></nav></div><div class="shell footer-bottom"><span>© STARVNT ENTERTAINMENT · Kolkata, India.</span><nav aria-label="Legal navigation"><a href="/terms">Terms &amp; conditions</a><a href="/privacy">Privacy policy</a><button id="analytics-settings" class="settings" type="button">Analytics preferences</button></nav></div></footer>
<div class="mobile-register"><span>A little luck for your big day<small>Office verification required</small></span><a href="${esc(content.registrationUrl)}" data-action="mobile_coupon_registration">Register ${icon('arrow')}</a></div>
<aside class="consent" id="analytics-consent" aria-label="Optional analytics" hidden><p>Allow optional Google analytics to help us improve these pages? Our page and CTA events do not include guest details or form values.</p><div><button type="button" data-consent="accept">Allow analytics</button><button type="button" data-consent="reject">Reject optional</button></div><a href="/privacy">Privacy policy</a></aside>
</body>
</html>
`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  writeFileSync(path.join(root, 'public/offers/index.html'), renderOffersPage());
  console.log('Built crawlable /offers page from the approved campaign content.');
}
