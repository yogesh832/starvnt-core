import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Delivery optimization only: preserve source artwork and its aspect ratio.
const require = createRequire(import.meta.url);
const sharp = require('sharp');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [heroSource, rewardsDirectory] = process.argv.slice(2);
if (!heroSource || !rewardsDirectory) throw new Error('Usage: node optimize-offer-assets.mjs HERO_SOURCE REWARDS_DIRECTORY');
const output = path.join(root, 'public/marketing/offers');
await mkdir(output, { recursive: true });
const metadata = { hero: {}, cards: {} };
for (const width of [480, 800, 1200]) {
  for (const format of ['avif', 'webp']) {
    const file = `wedding-coupon-consultation-${width}.${format}`;
    const result = await sharp(heroSource).rotate().resize({ width, withoutEnlargement: true })[format]({ quality: format === 'avif' ? 48 : 78 }).toFile(path.join(output, file));
    metadata.hero[file] = { bytes: result.size, width: result.width, height: result.height };
  }
}
await sharp(heroSource).rotate().resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 82, mozjpeg: true }).toFile(path.join(output, 'starvnt-wedding-offers-social.jpg'));
for (const [name, source] of Object.entries({ 'wedding-photography': 'reward-wedding-shoot.jpg', 'wedding-celebration': 'reward-wedding-package.jpg', 'wedding-stage-decor': 'reward-stage-decor.jpg' })) {
  for (const width of [480, 800]) {
    const result = await sharp(path.join(rewardsDirectory, source)).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 75 }).toFile(path.join(output, `${name}-${width}.webp`));
    metadata.cards[`${name}-${width}.webp`] = { bytes: result.size, width: result.width, height: result.height };
  }
}
await writeFile(path.join(output, 'image-sizes.json'), JSON.stringify(metadata, null, 2) + '\n');
console.log(JSON.stringify(metadata));
