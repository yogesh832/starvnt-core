// scripts/build-offer-marketing.ts
//
// Builds the full STARVNT Welcome Rewards marketing visual set at 1080×1350 (4:5):
//   • 00 umbrella hero    (UP TO 100% OFF · LUCKY COUPON OFFER)
//   • 01 photography      (FREE Pre + Post Wedding Shoot)
//   • 02 wedding packages (30%–50% OFF)
//   • 03 stage décor      (FREE Grand Entrance & Stage Decor)
//   • 04 honeymoon        (Digha · Puri · Darjeeling)
//   • 05 office visit     (VISIT STARVNT — address + call-only CTA)
//
// Also writes public/campaign/offer-marketing-manifest.json containing the
// ready-to-post captions, WhatsApp text, hashtags, and SEO metadata for each
// visual — imported from src/marketing/rewards.ts (single source of truth).

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  CAMPAIGN_MARKETING,
  OFFER_MARKETING,
  type OfferMarketing,
} from '../src/marketing/rewards.ts';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'campaign');
const TMP_DIR = path.join(ROOT, '.tmp-offer-marketing');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

const FONTS = {
  serifBold: '/usr/share/fonts/truetype/noto/NotoSerifDisplay-Bold.ttf',
  serifReg: '/usr/share/fonts/truetype/noto/NotoSerifDisplay-Regular.ttf',
  sansDisplayBold: '/usr/share/fonts/truetype/noto/NotoSansDisplay-Bold.ttf',
  sansBold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  sansReg: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
  bengaliBold: '/usr/share/fonts/truetype/noto/NotoSansBengali-Bold.ttf',
  devanagariBold: '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf',
};

const W = 1080;
const H = 1350;

function runConvert(args: string[]) {
  execFileSync('convert', args, { stdio: 'pipe' });
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared primitives (same visual language as the main campaign builder)
// ─────────────────────────────────────────────────────────────────────────────
function createGoldTextImage(
  text: string,
  font: string,
  pointsize: number,
  outFile: string,
  kerning = 2
) {
  const maskFile = outFile.replace(/\.png$/, '_mask.png');
  const goldFile = outFile.replace(/\.png$/, '_gold.png');

  runConvert([
    '-background', 'none',
    '-fill', 'white',
    '-font', font,
    '-pointsize', String(pointsize),
    '-kerning', String(kerning),
    '-gravity', 'center',
    `label:${text}`,
    '-trim', '+repage',
    '-bordercolor', 'none',
    '-border', '16x12',
    maskFile,
  ]);

  const dims = execFileSync('identify', ['-format', '%wx%h', maskFile])
    .toString()
    .trim();

  runConvert([
    '-size', dims,
    'gradient:#FFF3C4-#D8B75C',
    '-sigmoidal-contrast', '4,55%',
    '(', maskFile, '-alpha', 'extract', ')',
    '-alpha', 'off',
    '-compose', 'CopyOpacity',
    '-composite',
    goldFile,
  ]);

  runConvert([
    goldFile,
    '(', '+clone', '-background', '#050508', '-shadow', '75x8+0+6', ')',
    '+swap',
    '-background', 'none',
    '-layers', 'merge',
    '+repage',
    outFile,
  ]);

  fs.rmSync(maskFile, { force: true });
  fs.rmSync(goldFile, { force: true });
}

type CtaStyle = 'gold' | 'obsidian';

function createCtaPill(label: string, outFile: string, style: CtaStyle = 'gold') {
  const pillW = Math.min(820, Math.max(520, label.length * 24 + 130));
  const pillH = 74;
  const radius = 37;

  const gradFile = outFile.replace(/\.png$/, '_grad.png');
  const maskFile = outFile.replace(/\.png$/, '_mask.png');

  const gradStops =
    style === 'gold' ? 'gradient:#F1D682-#B48D32' : 'gradient:#1A1A24-#0A0A0F';
  const strokeColor = style === 'gold' ? '#FFF4C8' : '#C6A64F';
  const labelColor = style === 'gold' ? '#0A0A0F' : '#F2D888';

  runConvert(['-size', `${pillW}x${pillH}`, gradStops, gradFile]);
  runConvert([
    '-size', `${pillW}x${pillH}`,
    'xc:black',
    '-fill', 'white',
    '-draw', `roundrectangle 0,0 ${pillW - 1},${pillH - 1} ${radius},${radius}`,
    maskFile,
  ]);

  runConvert([
    gradFile, maskFile,
    '-alpha', 'off',
    '-compose', 'CopyOpacity',
    '-composite',
    '-stroke', strokeColor,
    '-strokewidth', '1.5',
    '-fill', 'none',
    '-draw', `roundrectangle 1,1 ${pillW - 2},${pillH - 2} ${radius - 1},${radius - 1}`,
    '-stroke', 'none',
    '-fill', labelColor,
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '25',
    '-kerning', '2.5',
    '-gravity', 'center',
    '-annotate', '+0+1', label,
    outFile,
  ]);

  fs.rmSync(gradFile, { force: true });
  fs.rmSync(maskFile, { force: true });
}

function getScrims() {
  const top = path.join(TMP_DIR, 'scrim_top.png');
  const bot = path.join(TMP_DIR, 'scrim_bot.png');
  if (!fs.existsSync(top)) {
    runConvert(['-size', '1080x440', 'gradient:#0A0A0FFF-#0A0A0F00', top]);
  }
  if (!fs.existsSync(bot)) {
    runConvert(['-size', '1080x480', 'gradient:#0A0A0F00-#0A0A0FFF', bot]);
  }
  return { top, bot };
}

// ─────────────────────────────────────────────────────────────────────────────
// Bespoke backdrops (pure vector — zero external assets required)
// ─────────────────────────────────────────────────────────────────────────────
function backdropCampaignHero(file: string) {
  const glow = path.join(TMP_DIR, 'mk_hero_glow.png');
  runConvert(['-size', '1080x780', 'radial-gradient:#4E1122AA-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+40', '-compose', 'over', '-composite',

    // Luxury coupon ticket silhouette (centrepiece)
    '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '3',
    '-draw', 'roundrectangle 150,540 930,900 34,34',
    // Side notches — punch out the ticket silhouette
    '-fill', '#0A0A0F', '-stroke', 'none',
    '-draw', 'circle 150,720 150,672',
    '-draw', 'circle 930,720 930,672',
    // Inner border
    '-fill', 'none', '-stroke', '#C6A64F88', '-strokewidth', '1.5',
    '-draw', 'roundrectangle 172,562 908,878 22,22',
    // Tear line (dashes)
    '-stroke', '#C6A64FAA', '-strokewidth', '2',
    '-draw', 'line 705,572 705,590',
    '-draw', 'line 705,610 705,628',
    '-draw', 'line 705,648 705,666',
    '-draw', 'line 705,686 705,704',
    '-draw', 'line 705,724 705,742',
    '-draw', 'line 705,762 705,780',
    '-draw', 'line 705,800 705,818',
    '-draw', 'line 705,838 705,856',
    // Star seal on the right stub
    '-stroke', '#E8CB78', '-strokewidth', '2', '-fill', '#4E1122',
    '-draw', 'circle 818,720 818,640',
    '-fill', '#E8CB78', '-stroke', 'none',
    '-font', FONTS.serifBold, '-pointsize', '68', '-gravity', 'northwest',
    '-annotate', '+786+688', '★',
    // "LUCKY COUPON" micro-label under seal
    '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '14', '-kerning', '3',
    '-gravity', 'north', '-annotate', '+0+822', 'LUCKY COUPON',

    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);
  fs.rmSync(glow, { force: true });
}

function backdropPhotography(file: string) {
  const glow = path.join(TMP_DIR, 'mk_photo_glow.png');
  runConvert(['-size', '1080x760', 'radial-gradient:#4E112266-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  // Two floating polaroid frames (rotated) in TMP_DIR
  const f1 = path.join(TMP_DIR, 'mk_photo_f1.png');
  const f2 = path.join(TMP_DIR, 'mk_photo_f2.png');
  runConvert([
    '-size', '260x300', 'xc:#FAF6EE',
    '-fill', '#4E1122', '-draw', 'rectangle 16,16 244,244',
    '-fill', '#E8CB78', '-stroke', 'none', '-draw', 'circle 130,130 130,90',
    '-fill', '#4E1122', '-draw', 'circle 130,130 130,110',
    '-bordercolor', '#C6A64F', '-border', '2x2',
    '-background', 'none', '-rotate', '-10', f1,
  ]);
  runConvert([
    '-size', '260x300', 'xc:#FAF6EE',
    '-fill', '#4E1122', '-draw', 'rectangle 16,16 244,244',
    '-fill', '#E8CB78', '-stroke', 'none', '-draw', 'circle 130,130 130,90',
    '-fill', '#4E1122', '-draw', 'circle 130,130 130,110',
    '-bordercolor', '#C6A64F', '-border', '2x2',
    '-background', 'none', '-rotate', '8', f2,
  ]);

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+50', '-compose', 'over', '-composite',
    // Frames peeking behind the camera
    f1, '-gravity', 'northwest', '-geometry', '+120+540', '-compose', 'over', '-composite',
    f2, '-gravity', 'northwest', '-geometry', '+710+555', '-compose', 'over', '-composite',
    // Camera body
    '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'roundrectangle 240,660 840,960 44,44',
    // Top hump (viewfinder)
    '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'roundrectangle 400,614 560,690 22,22',
    // Flash
    '-fill', '#2B161B', '-stroke', '#C6A64F', '-strokewidth', '2',
    '-draw', 'roundrectangle 276,700 356,760 14,14',
    // Lens outer
    '-fill', '#0A0A0F', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'circle 620,810 620,690',
    // Lens inner
    '-fill', '#1F1E2B', '-stroke', '#C6A64F', '-strokewidth', '2',
    '-draw', 'circle 620,810 620,720',
    // Lens highlight
    '-fill', '#E6C978', '-stroke', 'none',
    '-draw', 'circle 594,786 594,768',
    // Body micro-label
    '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '20', '-kerning', '6',
    '-gravity', 'northwest', '-annotate', '+284+880', 'STARVNT  ·  STUDIO',
    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);

  fs.rmSync(glow, { force: true });
  fs.rmSync(f1, { force: true });
  fs.rmSync(f2, { force: true });
}

function backdropWeddingPackages(file: string) {
  const glow = path.join(TMP_DIR, 'mk_wed_glow.png');
  runConvert(['-size', '1080x760', 'radial-gradient:#4E112277-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  // Three tiered savings cards — 30% / 40% / 50% — staircase layout
  const cards = [
    { x: 120, y: 760, pct: '30%', label: 'TIER 01' },
    { x: 400, y: 700, pct: '40%', label: 'TIER 02' },
    { x: 680, y: 640, pct: '50%', label: 'TIER 03' },
  ];

  const draws: string[] = [];
  for (const c of cards) {
    const w = 280;
    const h = 260;
    draws.push(
      '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '3',
      '-draw', `roundrectangle ${c.x},${c.y} ${c.x + w},${c.y + h} 26,26`,
      '-fill', 'none', '-stroke', '#C6A64F66', '-strokewidth', '1',
      '-draw', `roundrectangle ${c.x + 14},${c.y + 14} ${c.x + w - 14},${c.y + h - 14} 18,18`,
      '-stroke', 'none', '-fill', '#F2D888',
      '-font', FONTS.serifBold, '-pointsize', '76', '-gravity', 'northwest',
      '-annotate', `+${c.x + 40}+${c.y + 90}`, c.pct,
      '-fill', '#BDB6AC', '-font', FONTS.sansBold, '-pointsize', '16', '-kerning', '4',
      '-annotate', `+${c.x + 40}+${c.y + 200}`, c.label,
      '-fill', '#8E6F2B', '-font', FONTS.sansBold, '-pointsize', '14', '-kerning', '2',
      '-annotate', `+${c.x + 40}+${c.y + 226}`, 'OFF'
    );
  }

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+30', '-compose', 'over', '-composite',
    ...draws,
    // Floor line reflection
    '-stroke', '#C6A64F44', '-strokewidth', '1.5',
    '-draw', 'line 120,1040 980,1040',
    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);
  fs.rmSync(glow, { force: true });
}

function backdropStageDecor(file: string) {
  const glow = path.join(TMP_DIR, 'mk_decor_glow.png');
  runConvert(['-size', '1080x760', 'radial-gradient:#4E112288-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  const draws: string[] = [];
  // Archway (pillars + curved top drawn as a filled rectangle + semicircle)
  draws.push(
    '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'rectangle 280,620 350,960',
    '-draw', 'rectangle 730,620 800,960',
    '-draw', 'circle 540,620 540,360',
    // Inner arch cutout (background colour)
    '-fill', '#0A0A0F', '-stroke', 'none',
    '-draw', 'rectangle 350,640 730,960',
    '-draw', 'circle 540,640 540,440',
    // Dais (trapezoid)
    '-fill', '#1B1B27', '-stroke', '#C6A64F', '-strokewidth', '2',
    '-draw', 'polygon 200,960 880,960 820,1010 260,1010',
    // Floral dots around the arch crown
    '-fill', '#E8CB78', '-stroke', '#4E1122', '-strokewidth', '2'
  );
  const floral = [
    [420, 400], [480, 355], [540, 340], [600, 355], [660, 400],
    [380, 470], [700, 470], [340, 545], [740, 545],
  ];
  for (const [x, y] of floral) {
    draws.push('-draw', `circle ${x},${y} ${x},${y - 10}`);
  }
  // Center medallion
  draws.push(
    '-fill', '#4E1122', '-stroke', '#E8CB78', '-strokewidth', '3',
    '-draw', 'circle 540,800 540,740',
    '-fill', '#E8CB78', '-stroke', 'none',
    '-font', FONTS.serifBold, '-pointsize', '44', '-gravity', 'north',
    '-annotate', '+0+766', '✦'
  );

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+50', '-compose', 'over', '-composite',
    ...draws,
    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);
  fs.rmSync(glow, { force: true });
}

function backdropHoneymoon(file: string) {
  const glow = path.join(TMP_DIR, 'mk_hm_glow.png');
  runConvert(['-size', '1080x780', 'radial-gradient:#7251B555-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  // Dashed flight path
  const draws: string[] = [];
  draws.push(
    '-fill', 'none', '-stroke', '#C6A64F77', '-strokewidth', '2'
  );
  // Draw 3 gentle dashed arcs, one per destination
  const arcs = [
    'bezier 220,900 340,760 460,780 540,780',
    'bezier 540,780 660,780 720,760 860,900',
    'bezier 260,1040 420,940 660,940 820,1040',
  ];
  for (const a of arcs) draws.push('-draw', a);

  // Three destination chips
  const chips = [
    { x: 210, y: 560, name: 'DIGHA', sub: 'BEACH' },
    { x: 690, y: 560, name: 'PURI', sub: 'COASTAL' },
    { x: 450, y: 470, name: 'DARJEELING', sub: 'HILLS' },
  ];

  for (const c of chips) {
    draws.push(
      '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '3',
      '-draw', `circle ${c.x + 90},${c.y + 90} ${c.x + 90},${c.y}`,
      '-fill', 'none', '-stroke', '#C6A64F66', '-strokewidth', '1',
      '-draw', `circle ${c.x + 90},${c.y + 90} ${c.x + 90},${c.y + 18}`,
      '-fill', '#F2D888', '-stroke', 'none',
      '-font', FONTS.sansBold, '-pointsize', '16', '-kerning', '3',
      '-gravity', 'north', '-annotate', `+0+${c.y + 210}`, c.name,
      '-fill', '#BDB6AC', '-font', FONTS.sansBold, '-pointsize', '12', '-kerning', '3',
      '-annotate', `+0+${c.y + 234}`, c.sub
    );
  }

  // Centerpiece plane (drawn over the middle chip)
  draws.push(
    '-fill', '#4E1122', '-stroke', '#E8CB78', '-strokewidth', '3',
    '-draw', 'circle 540,560 540,470',
    '-fill', '#E8CB78', '-stroke', 'none',
    '-font', FONTS.sansBold, '-pointsize', '56', '-gravity', 'north',
    '-annotate', '+0+512', '✈'
  );

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+30', '-compose', 'over', '-composite',
    ...draws,
    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);
  fs.rmSync(glow, { force: true });
}

function backdropOfficeVisit(file: string) {
  const glow = path.join(TMP_DIR, 'mk_office_glow.png');
  runConvert(['-size', '1080x780', 'radial-gradient:#4E112288-#0A0A0F00', glow]);
  const { top, bot } = getScrims();

  runConvert([
    '-size', `${W}x${H}`, 'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+40', '-compose', 'over', '-composite',

    // Grand pill plaque with address block
    '-fill', '#14141E', '-stroke', '#E8CB78', '-strokewidth', '3',
    '-draw', 'roundrectangle 110,540 970,900 32,32',
    '-fill', 'none', '-stroke', '#C6A64F66', '-strokewidth', '1',
    '-draw', 'roundrectangle 130,560 950,880 22,22',

    // Pin marker on the left
    '-fill', '#4E1122', '-stroke', '#E8CB78', '-strokewidth', '3',
    '-draw', 'circle 240,660 240,600',
    '-fill', '#E8CB78', '-stroke', 'none',
    '-draw', 'circle 240,660 240,640',
    '-draw', 'polygon 220,680 260,680 240,730',

    // Right side — placeholder text baselines (overlay draws actual copy)
    '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '18', '-kerning', '4',
    '-gravity', 'northwest', '-annotate', '+320+620', 'OFFICIAL OFFICE',
    '-fill', '#BDB6AC', '-font', FONTS.sansReg, '-pointsize', '16', '-kerning', '1',
    '-annotate', '+320+660', '448, Michael Nagar',
    '-annotate', '+320+686', 'Madhyamgram, Kolkata – 700133',
    '-annotate', '+320+712', 'Near Kali Mandir',
    '-fill', '#8E6F2B', '-font', FONTS.sansBold, '-pointsize', '14', '-kerning', '3',
    '-annotate', '+320+760', 'CALL ONLY',

    top, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    bot, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    file,
  ]);
  fs.rmSync(glow, { force: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// Overlay assembly
// ─────────────────────────────────────────────────────────────────────────────
interface OverlayArgs {
  backdrop: string;
  out: string;
  kicker: string;         // small top eyebrow, e.g. "STARVNT WELCOME REWARDS"
  badge: string;          // badge chip text, e.g. "LUCKY COUPON 01"
  headline: string;       // sans-display small-cap line
  heroGoldLines: string[];
  heroFontSize: number;
  tagline: string;
  cta: string;
  footerLine1: string;
  footerLine2: string;
  footerLine3: string;
  ctaStyle?: CtaStyle;
}

function buildOverlay(o: OverlayArgs) {
  const args: string[] = [
    o.backdrop,
    // Hairline luxury outer frame
    '-fill', 'none',
    '-stroke', '#C6A64F55',
    '-strokewidth', '1.5',
    '-draw', 'roundrectangle 28,28 1052,1322 14,14',

    // Top eyebrow
    '-stroke', 'none',
    '-fill', '#E8CE82',
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '20',
    '-kerning', '6',
    '-gravity', 'north',
    '-annotate', '+0+58', o.kicker,
    '-stroke', '#C6A64F66',
    '-strokewidth', '1',
    '-draw', 'line 420,96 660,96',
    '-stroke', 'none',

    // Badge chip
    '-fill', '#4E1122', '-stroke', '#E8CB78', '-strokewidth', '2',
    '-draw', 'roundrectangle 350,118 730,178 30,30',
    '-stroke', 'none',
    '-fill', '#F2D888',
    '-font', FONTS.sansBold,
    '-pointsize', '20',
    '-kerning', '4',
    '-gravity', 'north',
    '-annotate', '+0+133', o.badge,

    // Headline (sans display, small caps feel)
    '-fill', '#FAF6EE',
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '34',
    '-kerning', '3',
    '-gravity', 'north',
    '-annotate', '+0+212', o.headline,
  ];

  // Metallic gold hero text (may be multiple lines)
  const heroBaseY = 268;
  const heroImgs: string[] = [];
  o.heroGoldLines.forEach((line, idx) => {
    const gf = path.join(TMP_DIR, `overlay_gold_${Date.now()}_${idx}.png`);
    createGoldTextImage(line, FONTS.serifBold, o.heroFontSize, gf, 3);
    heroImgs.push(gf);
    const lineStep = o.heroFontSize + 10;
    args.push(
      gf,
      '-gravity', 'north',
      '-geometry', `+0+${heroBaseY + idx * lineStep}`,
      '-compose', 'over',
      '-composite'
    );
  });

  // Tagline (supporting) just above CTA
  args.push(
    '-fill', '#FAF6EE',
    '-font', FONTS.sansReg,
    '-pointsize', '26',
    '-kerning', '1',
    '-gravity', 'north',
    '-annotate', '+0+1014', o.tagline
  );

  // CTA pill
  const ctaFile = path.join(TMP_DIR, `overlay_cta_${Date.now()}.png`);
  createCtaPill(o.cta, ctaFile, o.ctaStyle ?? 'gold');
  args.push(
    ctaFile,
    '-gravity', 'north',
    '-geometry', '+0+1074',
    '-compose', 'over',
    '-composite'
  );

  // Footer divider + three lines
  args.push(
    '-stroke', '#C6A64F44',
    '-strokewidth', '1',
    '-draw', 'line 190,1180 890,1180',
    '-stroke', 'none',
    '-fill', '#E8CE82',
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '18',
    '-kerning', '3',
    '-gravity', 'north',
    '-annotate', '+0+1198', o.footerLine1,
    '-fill', '#CFC7BC',
    '-font', FONTS.sansReg,
    '-pointsize', '16',
    '-kerning', '1.2',
    '-annotate', '+0+1228', o.footerLine2,
    '-fill', '#9F968A',
    '-font', FONTS.sansBold,
    '-pointsize', '15',
    '-kerning', '1',
    '-annotate', '+0+1260', o.footerLine3
  );

  args.push('-strip', 'PNG24:' + o.out);
  runConvert(args);

  heroImgs.forEach((f) => fs.rmSync(f, { force: true }));
  fs.rmSync(ctaFile, { force: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// Build
// ─────────────────────────────────────────────────────────────────────────────
type ManifestEntry = {
  num: string;
  outName: string;
  path: string;
  offerKey?: string;
  dimensions: string;
  bytes: number;
  social: {
    caption: string;
    whatsapp: string;
    hashtags: string[];
    seoTitle: string;
    seoDescription: string;
  };
};

const manifest: ManifestEntry[] = [];

function recordEntry(
  num: string,
  outName: string,
  social: ManifestEntry['social'],
  offerKey?: string
) {
  const abs = path.join(OUT_DIR, outName);
  const info = execFileSync('identify', ['-format', '%wx%h', abs]).toString().trim();
  const bytes = fs.statSync(abs).size;
  manifest.push({
    num,
    outName,
    path: `/campaign/${outName}`,
    offerKey,
    dimensions: info,
    bytes,
    social,
  });
  console.log(`Built ${num}: ${outName} -> ${info} (${Math.round(bytes / 1024)} KB)`);
}

// ── 00 — Umbrella campaign hero ──────────────────────────────────────────────
{
  const backdrop = path.join(TMP_DIR, 'bg_00.png');
  backdropCampaignHero(backdrop);
  const outName = 'starvnt-reward-00-lucky-coupon.png';
  buildOverlay({
    backdrop,
    out: path.join(OUT_DIR, outName),
    kicker: 'STARVNT WELCOME REWARDS',
    badge: 'LUCKY COUPON OFFER',
    headline: CAMPAIGN_MARKETING.signature.toUpperCase(),
    heroGoldLines: ['UP TO 100% OFF'],
    heroFontSize: 122,
    tagline: 'Choose Your Lucky Coupon In Person.',
    cta: 'PLAN YOUR OFFICE VISIT',
    footerLine1: 'STARVNT ENTERTAINMENT   ·   Powered by Aura+ AI',
    footerLine2: '448, Michael Nagar, Madhyamgram, Kolkata – 700133',
    footerLine3: 'CALL ONLY: +91 94038 91095',
  });
  recordEntry('00', outName, CAMPAIGN_MARKETING.social);
  fs.rmSync(backdrop, { force: true });
}

// ── 01–04 — Offer visuals ────────────────────────────────────────────────────
const backdrops: Record<string, (file: string) => void> = {
  'free-pre-post-wedding-shoot': backdropPhotography,
  'wedding-packages-30-50-off': backdropWeddingPackages,
  'free-grand-entrance-stage-decor': backdropStageDecor,
  'special-couple-honeymoon-package': backdropHoneymoon,
};

for (const offer of OFFER_MARKETING) {
  const drawBackdrop = backdrops[offer.offerKey];
  if (!drawBackdrop) {
    console.warn(`No backdrop registered for ${offer.offerKey} — skipping.`);
    continue;
  }
  const backdrop = path.join(TMP_DIR, `bg_${offer.num}.png`);
  drawBackdrop(backdrop);
  buildOverlay({
    backdrop,
    out: path.join(OUT_DIR, offer.outName),
    kicker: 'STARVNT WELCOME REWARDS',
    badge: offer.badge,
    headline: offer.headline,
    heroGoldLines: offer.heroGoldLines,
    heroFontSize: offer.heroFontSize,
    tagline: offer.tagline,
    cta: offer.cta,
    footerLine1: 'STARVNT ENTERTAINMENT   ·   Lucky Coupon Campaign',
    footerLine2: '448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
    footerLine3: 'CALL ONLY: +91 94038 91095   ·   starvnt.com',
  });
  recordEntry(offer.num, offer.outName, offer.social, offer.offerKey);
  fs.rmSync(backdrop, { force: true });
}

// ── 05 — Office visit card ──────────────────────────────────────────────────
{
  const backdrop = path.join(TMP_DIR, 'bg_05.png');
  backdropOfficeVisit(backdrop);
  const outName = 'starvnt-reward-05-office-visit.png';
  const officeSocial: ManifestEntry['social'] = {
    caption: [
      '📍 Visit STARVNT Entertainment — Madhyamgram Office',
      '',
      'Choose your Lucky Coupon in person. Full address below.',
      '',
      '448, Michael Nagar, Madhyamgram, Kolkata – 700133',
      'Near Kali Mandir',
      '',
      '📞 Call Only: +91 94038 91095',
      '🌐 starvnt.com',
      '',
      'One Lucky Coupon claim per registered customer. Staff verification required.',
      'Free digital invitations stay 100% free.',
    ].join('\n'),
    whatsapp: [
      '📍 STARVNT Entertainment — Office Visit',
      '',
      '448, Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir)',
      '📞 Call Only: +91 94038 91095',
      '🌐 https://www.starvnt.com',
    ].join('\n'),
    hashtags: [
      '#STARVNTEntertainment',
      '#Madhyamgram',
      '#LuckyCoupon',
      '#VisitSTARVNT',
      '#KolkataEvents',
    ],
    seoTitle: 'Visit STARVNT Entertainment — Madhyamgram, Kolkata',
    seoDescription:
      'STARVNT Entertainment office at 448 Michael Nagar, Madhyamgram, Kolkata – 700133 (Near Kali Mandir). Call Only: +91 94038 91095.',
  };
  buildOverlay({
    backdrop,
    out: path.join(OUT_DIR, outName),
    kicker: 'STARVNT WELCOME REWARDS',
    badge: 'OFFICIAL OFFICE',
    headline: 'VISIT STARVNT · CHOOSE YOUR LUCK',
    heroGoldLines: ['CLAIM IN PERSON'],
    heroFontSize: 106,
    tagline: '448, Michael Nagar · Near Kali Mandir',
    cta: 'CALL +91 94038 91095',
    footerLine1: 'STARVNT ENTERTAINMENT   ·   Madhyamgram, Kolkata',
    footerLine2: 'One active claim per registered customer · Staff verification required',
    footerLine3: 'Free digital invitations stay 100% free — always.',
    ctaStyle: 'obsidian',
  });
  recordEntry('05', outName, officeSocial);
  fs.rmSync(backdrop, { force: true });
}

// ── Manifest ────────────────────────────────────────────────────────────────
const manifestPath = path.join(OUT_DIR, 'offer-marketing-manifest.json');
fs.writeFileSync(
  manifestPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      campaign: {
        campaignKey: CAMPAIGN_MARKETING.campaignKey,
        officeName: CAMPAIGN_MARKETING.officeName,
        officeAddress: CAMPAIGN_MARKETING.officeAddress,
        landmark: CAMPAIGN_MARKETING.landmark,
        phone: CAMPAIGN_MARKETING.phone,
        phoneLabel: CAMPAIGN_MARKETING.phoneLabel,
        website: CAMPAIGN_MARKETING.website,
      },
      visuals: manifest,
    },
    null,
    2
  )
);
console.log(`\nManifest written: ${manifestPath}`);
console.log(`Total visuals: ${manifest.length}  ·  1080×1350 (4:5)`);

fs.rmSync(TMP_DIR, { recursive: true, force: true });