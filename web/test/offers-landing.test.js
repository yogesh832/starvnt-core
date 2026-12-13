import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { offersContent, renderOffersPage } from '../scripts/build-offers-page.mjs';

const publicRoot = new URL('../public/', import.meta.url);
const html = renderOffersPage();

test('offers HTML has one canonical, factual schema, conditions and the current office address', () => {
  const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.equal((html.match(/rel="canonical"/g) || []).length, 1);
  assert.match(html, /rel="canonical" href="https:\/\/starvnt.com\/offers"/);
  assert.match(html, /<h1[^>]*lang="bn"/);
  assert.equal(graph.find(node => node['@type'] === 'Organization').address.postalCode, '700133');
  assert.equal(graph.find(node => node['@type'] === 'ItemList').itemListElement.length, 6);
  assert.doesNotMatch(html, /700129|17044198505|aggregateRating|"price":|"@type":"Product"/);
  assert.match(html, /Online registration and actual reward redemption are separate steps/);
  assert.ok(offersContent.offers.every(offer => offer.terms.length >= 3));
});

test('generated page, assets, section links and final CTA destinations remain consistent', () => {
  assert.equal(readFileSync(new URL('offers/index.html', publicRoot), 'utf8').replace(/\r\n/g, '\n'), html.replace(/\r\n/g, '\n'), 'Run npm run build:offers after editing content');
  for (const match of html.matchAll(/(?:src|href)="(\/[^"?#]*)(?:\?[^"#]*)?"/g)) {
    if (/\.(avif|webp|jpg|png|css|js)$/.test(match[1])) assert.ok(existsSync(new URL(match[1].slice(1), publicRoot)), match[1]);
  }
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]));
  for (const match of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(match[1]), `Missing section ${match[1]}`);
  assert.match(html, /href="#registration"/);
  assert.match(html, /next=%2Foffers%23registration/);
  assert.doesNotMatch(html, /invitation\.starvnt\.com\/(?:welcome-rewards|rewards)/);
  assert.match(html, /href="\/invitation"/);
  assert.doesNotMatch(html, /href="\/invite(?:["/])/);
  assert.match(html, /offers\.css\?v=[a-f0-9]{12}/);
  assert.match(html, /consent\.js\?v=[a-f0-9]{12}/);
});

test('hero delivery is prioritized and bounded; other campaign images are responsive and lazy', () => {
  const images = JSON.parse(readFileSync(new URL('marketing/offers/image-sizes.json', publicRoot), 'utf8'));
  assert.ok(Object.values(images.hero).every(image => image.bytes < 130000));
  assert.ok(images.hero['wedding-coupon-consultation-800.avif'].bytes < 45000);
  const tags = [...html.matchAll(/<img\b[^>]*>/g)].map(match => match[0]);
  const hero = tags.find(tag => tag.includes('class="hero-image"'));
  assert.match(hero, /fetchpriority="high"/);
  assert.match(hero, /loading="eager"/);
  assert.match(hero, /srcset=/);
  for (const tag of tags) {
    assert.match(tag, /width="\d+"/); assert.match(tag, /height="\d+"/);
    if (tag.includes('/marketing/offers/') && tag !== hero) assert.match(tag, /loading="lazy"/);
  }
});

function consentHarness(stored) {
  const listeners = new Map(), scripts = [], window = {};
  const element = name => ({ dataset: { consent: name, action: name }, hidden: false,
    addEventListener: (event, callback) => listeners.set(`${name}:${event}`, callback),
    querySelector: () => ({ focus() {} }),
  });
  const accept = element('accept'), reject = element('reject'), cta = element('coupon_registration'), panel = element('panel');
  const document = {
    getElementById: id => id === 'analytics-consent' ? panel : element('settings'),
    querySelectorAll: selector => selector === '[data-consent]' ? [accept, reject] : selector === '[data-action]' ? [cta] : [],
    querySelector: () => null,
    createElement: () => ({}), head: { appendChild: script => scripts.push(script) },
  };
  runInNewContext(readFileSync(new URL('marketing/consent.js', publicRoot), 'utf8'), {
    document, window, location: { origin: 'https://starvnt.com', pathname: '/offers', search: '?email=private@example.invalid&token=private' },
    localStorage: { getItem: () => stored, setItem() {} },
  });
  return { window, scripts, click: name => listeners.get(`${name}:click`)(), panel };
}

test('analytics requires consent, loads once, excludes private query data and stops custom events after withdrawal', () => {
  const h = consentHarness(null);
  assert.equal(h.scripts.length, 0);
  h.click('reject'); assert.equal(h.scripts.length, 0);
  h.click('accept'); assert.equal(h.scripts.length, 1);
  h.click('accept'); assert.equal(h.scripts.length, 1);
  h.click('coupon_registration');
  assert.equal(h.window.dataLayer.filter(event => event.event === 'starvnt_marketing_cta').length, 1);
  assert.doesNotMatch(JSON.stringify(h.window.dataLayer), /private@example|token=|Purchase/);
  h.click('reject'); h.click('coupon_registration');
  assert.equal(h.window.dataLayer.filter(event => event.event === 'starvnt_marketing_cta').length, 1);
  const commands = h.window.dataLayer.filter(event => event[0] === 'consent');
  assert.equal(commands.filter(event => event[1] === 'default').length, 1);
  assert.equal(commands.at(-1)[2].analytics_storage, 'denied');
});
