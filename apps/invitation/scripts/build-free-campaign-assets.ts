import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'campaign');
const TMP_DIR = path.join(ROOT, '.tmp-campaign-build');
const ASSETS_DIR = path.join(ROOT, 'src', 'assets', 'images');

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

function createGoldTextImage(text: string, font: string, pointsize: number, outFile: string, kerning = 2) {
  // Render mask, then apply metallic gold gradient + subtle bevel highlight & dark drop shadow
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

  // Measure mask dimensions
  const dims = execFileSync('identify', ['-format', '%wx%h', maskFile]).toString().trim();

  // Create brushed luxury metallic gold gradient matching mask dimensions
  runConvert([
    '-size', dims,
    'gradient:#FFF3C4-#D8B75C',
    '-sigmoidal-contrast', '4,55%',
    '(',
    maskFile,
    '-alpha', 'extract',
    ')',
    '-alpha', 'off',
    '-compose', 'CopyOpacity',
    '-composite',
    goldFile,
  ]);

  // Add subtle rich dark shadow underneath for crisp 3D foil legibility
  runConvert([
    goldFile,
    '(',
    '+clone',
    '-background', '#050508',
    '-shadow', '75x8+0+6',
    ')',
    '+swap',
    '-background', 'none',
    '-layers', 'merge',
    '+repage',
    outFile,
  ]);

  fs.rmSync(maskFile, { force: true });
  fs.rmSync(goldFile, { force: true });
}

function createCtaPill(label: string, outFile: string) {
  const pillW = Math.min(820, Math.max(520, label.length * 24 + 130));
  const pillH = 74;
  const radius = 37;

  const gradFile = outFile.replace(/\.png$/, '_grad.png');
  const maskFile = outFile.replace(/\.png$/, '_mask.png');

  runConvert([
    '-size', `${pillW}x${pillH}`,
    'gradient:#F1D682-#B48D32',
    gradFile,
  ]);

  runConvert([
    '-size', `${pillW}x${pillH}`,
    'xc:black',
    '-fill', 'white',
    '-draw', `roundrectangle 0,0 ${pillW - 1},${pillH - 1} ${radius},${radius}`,
    maskFile,
  ]);

  runConvert([
    gradFile,
    maskFile,
    '-alpha', 'off',
    '-compose', 'CopyOpacity',
    '-composite',
    '-stroke', '#FFF4C8',
    '-strokewidth', '1.5',
    '-fill', 'none',
    '-draw', `roundrectangle 1,1 ${pillW - 2},${pillH - 2} ${radius - 1},${radius - 1}`,
    '-stroke', 'none',
    '-fill', '#0A0A0F',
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

function createPhotoBackdrop(sourcePath: string, outFile: string, options?: { scale?: string; offsetY?: number }) {
  const scale = options?.scale || '1080x880^';
  const offsetY = options?.offsetY ?? 150;
  const cropped = outFile.replace(/\.png$/, '_crop.png');

  runConvert([
    sourcePath,
    '-resize', scale,
    '-gravity', 'center',
    '-extent', '1080x880',
    cropped,
  ]);

  // Composite onto 1080x1350 Midnight Black #0A0A0F canvas with smooth top & bottom dark scrims
  const topScrim = path.join(TMP_DIR, 'scrim_top.png');
  const botScrim = path.join(TMP_DIR, 'scrim_bot.png');
  if (!fs.existsSync(topScrim)) {
    runConvert(['-size', '1080x440', 'gradient:#0A0A0FFF-#0A0A0F00', topScrim]);
  }
  if (!fs.existsSync(botScrim)) {
    runConvert(['-size', '1080x480', 'gradient:#0A0A0F00-#0A0A0FFF', botScrim]);
  }

  runConvert([
    '-size', `${W}x${H}`,
    'xc:#0A0A0F',
    cropped, '-gravity', 'north', '-geometry', `+0+${offsetY}`, '-compose', 'over', '-composite',
    topScrim, '-gravity', 'north', '-geometry', '+0+0', '-compose', 'over', '-composite',
    botScrim, '-gravity', 'south', '-geometry', '+0+0', '-compose', 'over', '-composite',
    outFile,
  ]);

  fs.rmSync(cropped, { force: true });
}

// Bespoke studio scene for Visual 04: 3 Luxury Smartphones illustrating the 3-step creation journey
function createVisual04Backdrop(outFile: string) {
  const glow = path.join(TMP_DIR, 'v04_glow.png');
  runConvert([
    '-size', '1080x760',
    'radial-gradient:#4E112299-#0A0A0F00',
    glow,
  ]);

  runConvert([
    '-size', `${W}x${H}`,
    'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+25', '-compose', 'over', '-composite',
    // Subtle architectural floor reflection line
    '-stroke', '#C6A64F38', '-strokewidth', '1', '-draw', 'line 90,945 990,945',

    // Phone 1 (Left): Step 01 - Enter Details
    '-fill', '#14141D', '-stroke', '#C6A64F', '-strokewidth', '3',
    '-draw', 'roundrectangle 84,475 344,915 32,32',
    '-fill', '#FAF6EE', '-stroke', 'none',
    '-draw', 'roundrectangle 96,492 332,898 22,22',
    // Phone 1 top notch & luxury UI elements
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 178,500 250,514 7,7',
    '-fill', '#4E1122', '-draw', 'rectangle 116,544 312,547',
    '-fill', '#8E6F2B', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+122+562', 'STEP 01',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '25',
    '-annotate', '+120+588', 'Enter Details',
    // Form field bars
    '-fill', '#EDE5D5', '-stroke', '#D5C6A8', '-strokewidth', '1',
    '-draw', 'roundrectangle 118,642 310,680 8,8',
    '-draw', 'roundrectangle 118,694 310,732 8,8',
    '-draw', 'roundrectangle 118,746 310,784 8,8',
    '-stroke', 'none', '-fill', '#5A5045', '-font', FONTS.sansReg, '-pointsize', '14',
    '-annotate', '+130+654', 'Event Name',
    '-annotate', '+130+706', 'Date & Time',
    '-annotate', '+130+758', 'Venue & City',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 118,814 310,858 10,10',
    '-fill', '#E6C978', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+172+829', 'CONTINUE',

    // Connecting golden arrow 1->2
    '-fill', '#C6A64F', '-font', FONTS.sansBold, '-pointsize', '34', '-gravity', 'northwest',
    '-annotate', '+362+676', '›',

    // Phone 2 (Center, elevated): Step 02 - Choose Design
    '-fill', '#14141D', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'roundrectangle 402,440 678,925 34,34',
    '-fill', '#4E1122', '-stroke', 'none',
    '-draw', 'roundrectangle 414,458 666,908 24,24',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 504,466 576,480 7,7',
    '-stroke', '#C6A64F', '-strokewidth', '1.5', '-fill', 'none',
    '-draw', 'roundrectangle 432,504 648,886 14,14',
    '-stroke', 'none', '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'north',
    '-annotate', '+0+526', 'STEP 02',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '28',
    '-annotate', '+0+552', 'Choose Design',
    // Mini curated theme swatches
    '-fill', '#FAF6EE', '-stroke', '#C6A64F', '-strokewidth', '2',
    '-draw', 'roundrectangle 454,610 532,718 10,10',
    '-fill', '#161623', '-stroke', '#C6A64F', '-strokewidth', '2',
    '-draw', 'roundrectangle 548,610 626,718 10,10',
    '-fill', '#7251B5', '-stroke', '#E6C978', '-strokewidth', '2',
    '-draw', 'roundrectangle 454,734 532,812 10,10',
    '-fill', '#2B161B', '-stroke', '#E6C978', '-strokewidth', '2',
    '-draw', 'roundrectangle 548,734 626,812 10,10',
    '-stroke', 'none', '-fill', '#F0D582', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+0+844', '31 LUXURY THEMES',

    // Connecting golden arrow 2->3
    '-fill', '#C6A64F', '-font', FONTS.sansBold, '-pointsize', '34', '-gravity', 'northwest',
    '-annotate', '+696+676', '›',

    // Phone 3 (Right): Step 03 - Publish & Share
    '-fill', '#14141D', '-stroke', '#C6A64F', '-strokewidth', '3',
    '-draw', 'roundrectangle 736,475 996,915 32,32',
    '-fill', '#13131D', '-stroke', 'none',
    '-draw', 'roundrectangle 748,492 984,898 22,22',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 830,500 902,514 7,7',
    '-fill', '#C6A64F', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+774+556', 'STEP 03',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '21',
    '-annotate', '+770+584', 'Publish & Share',
    // Live link card + QR block
    '-fill', '#1E1D2A', '-stroke', '#C6A64F66', '-strokewidth', '1',
    '-draw', 'roundrectangle 770,636 962,744 12,12',
    '-stroke', 'none', '-fill', '#FAF6EE',
    '-draw', 'roundrectangle 828,652 904,728 6,6',
    '-fill', '#0A0A0F',
    '-draw', 'rectangle 838,662 858,682',
    '-draw', 'rectangle 874,662 894,682',
    '-draw', 'rectangle 838,698 858,718',
    '-draw', 'rectangle 864,686 882,704',
    '-fill', '#E6C978', '-font', FONTS.sansBold, '-pointsize', '13',
    '-annotate', '+788+766', 'WhatsApp  ·  QR  ·  RSVP',
    '-fill', '#C6A64F', '-draw', 'roundrectangle 770,814 962,858 10,10',
    '-fill', '#0A0A0F', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+808+829', 'SHARE LIVE LINK',
    outFile,
  ]);
  fs.rmSync(glow, { force: true });
}

// Bespoke gallery exhibition for Visual 07: Royal, Floral, Minimal, Cinematic Collection
function createVisual07Backdrop(outFile: string) {
  const glow = path.join(TMP_DIR, 'v07_glow.png');
  runConvert([
    '-size', '1080x780',
    'radial-gradient:#7251B544-#0A0A0F00',
    glow,
  ]);

  runConvert([
    '-size', `${W}x${H}`,
    'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+20', '-compose', 'over', '-composite',

    // Gallery Card 1: ROYAL (Top Left — Royal Maroon & Metallic Gold)
    '-fill', '#4E1122', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 96,425 516,668 18,18',
    '-fill', 'none', '-stroke', '#E5C67266', '-strokewidth', '1',
    '-draw', 'roundrectangle 112,441 500,652 10,10',
    '-stroke', 'none', '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+134+468', '01 · ROYAL HERITAGE',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '38',
    '-annotate', '+134+506', 'Royal',
    '-fill', '#E8D7C0', '-font', FONTS.sansReg, '-pointsize', '18',
    '-annotate', '+134+568', 'Maroon velvet, gold filigree',
    '-annotate', '+134+594', '& ceremonial typography',

    // Gallery Card 2: FLORAL (Top Right — Warm Ivory & Botanical Gold)
    '-fill', '#FAF6EE', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 564,425 984,668 18,18',
    '-fill', 'none', '-stroke', '#C6A64F88', '-strokewidth', '1',
    '-draw', 'roundrectangle 580,441 968,652 10,10',
    '-stroke', 'none', '-fill', '#8E6F2B', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+602+468', '02 · BOTANICAL IVORY',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '38',
    '-annotate', '+602+506', 'Floral',
    '-fill', '#5A5045', '-font', FONTS.sansReg, '-pointsize', '18',
    '-annotate', '+602+568', 'Warm parchment, soft blooms',
    '-annotate', '+602+594', '& graceful celebration framing',

    // Gallery Card 3: MINIMAL (Bottom Left — Architectural Obsidian & Gold)
    '-fill', '#161620', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 96,700 516,943 18,18',
    '-fill', 'none', '-stroke', '#FAF6EE33', '-strokewidth', '1',
    '-draw', 'roundrectangle 112,716 500,927 10,10',
    '-stroke', 'none', '-fill', '#C6A64F', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+134+743', '03 · MODERN EDITORIAL',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '38',
    '-annotate', '+134+781', 'Minimal',
    '-fill', '#BDB6AC', '-font', FONTS.sansReg, '-pointsize', '18',
    '-annotate', '+134+843', 'Clean luxury grids for galas,',
    '-annotate', '+134+869', 'summits & private dinners',

    // Gallery Card 4: CINEMATIC (Bottom Right — Cosmic Violet & Gold Aura)
    '-fill', '#221738', '-stroke', '#D8B75C', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 564,700 984,943 18,18',
    '-fill', 'none', '-stroke', '#7251B5CC', '-strokewidth', '1.5',
    '-draw', 'roundrectangle 580,716 968,927 10,10',
    '-stroke', 'none', '-fill', '#D9C8FF', '-font', FONTS.sansBold, '-pointsize', '15', '-gravity', 'northwest',
    '-annotate', '+602+743', '04 · EVENING CELEBRATION',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '38',
    '-annotate', '+602+781', 'Cinematic',
    '-fill', '#DDD4EC', '-font', FONTS.sansReg, '-pointsize', '18',
    '-annotate', '+602+843', 'Deep twilight palettes with',
    '-annotate', '+602+869', 'luminous gold-foil accents',
    outFile,
  ]);
  fs.rmSync(glow, { force: true });
}

// Bespoke personalized memories visual for Visual 08: Personal framed photos flowing into a cinematic smartphone invitation
function createVisual08Backdrop(outFile: string) {
  // Reuse cropped luxury texture segments from generated studio art as warm photo-frame previews + centerpiece smartphone
  const launchArt = path.join(ASSETS_DIR, 'campaign_free_launch_1796650085830.jpg');
  const finaleArt = path.join(ASSETS_DIR, 'campaign_finale_halo_1796650093050.jpg');
  const frame1 = path.join(TMP_DIR, 'v08_f1.png');
  const frame2 = path.join(TMP_DIR, 'v08_f2.png');
  const glow = path.join(TMP_DIR, 'v08_glow.png');

  runConvert([
    launchArt, '-gravity', 'center', '-crop', '520x520+0+60', '+repage', '-resize', '210x250^', '-gravity', 'center', '-extent', '210x250',
    '-bordercolor', '#FAF6EE', '-border', '10x10',
    '-bordercolor', '#C6A64F', '-border', '2x2',
    '-background', 'none', '-rotate', '-8',
    frame1,
  ]);

  runConvert([
    finaleArt, '-gravity', 'center', '-crop', '520x520+0+40', '+repage', '-resize', '210x250^', '-gravity', 'center', '-extent', '210x250',
    '-bordercolor', '#FAF6EE', '-border', '10x10',
    '-bordercolor', '#C6A64F', '-border', '2x2',
    '-background', 'none', '-rotate', '7',
    frame2,
  ]);

  runConvert([
    '-size', '1080x720',
    'radial-gradient:#4E1122AA-#0A0A0F00',
    glow,
  ]);

  runConvert([
    '-size', `${W}x${H}`,
    'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+45', '-compose', 'over', '-composite',
    // Golden flow arcs connecting photo frames into center smartphone
    '-fill', 'none', '-stroke', '#C6A64F88', '-strokewidth', '2',
    '-draw', 'bezier 240,570 360,520 420,620 460,660',
    '-draw', 'bezier 840,590 720,530 660,630 620,670',
    '-draw', 'bezier 230,770 350,800 410,760 450,730',
    '-draw', 'bezier 850,780 730,810 670,760 630,730',
    // Left & Right floating memory frames
    frame1, '-gravity', 'northwest', '-geometry', '+92+515', '-compose', 'over', '-composite',
    frame2, '-gravity', 'northwest', '-geometry', '+735+525', '-compose', 'over', '-composite',
    // Centerpiece Luxury Smartphone showcasing personalized gallery + story
    '-fill', '#11111A', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'roundrectangle 386,462 694,938 38,38',
    '-fill', '#FAF6EE', '-stroke', 'none',
    '-draw', 'roundrectangle 400,480 680,920 26,26',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 502,488 578,502 7,7',
    // Header photo gallery window inside phone
    '-fill', '#4E1122', '-draw', 'roundrectangle 420,520 660,700 14,14',
    '-fill', 'none', '-stroke', '#C6A64F', '-strokewidth', '1.5',
    '-draw', 'roundrectangle 430,530 650,690 10,10',
    '-stroke', 'none', '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '13', '-gravity', 'north',
    '-annotate', '+0+580', 'REAL PHOTOS & VIDEOS',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '21',
    '-annotate', '+0+614', 'Celebration Gallery',
    // Story typography inside phone
    '-fill', '#8E6F2B', '-font', FONTS.sansBold, '-pointsize', '12',
    '-annotate', '+0+724', 'PERSONALIZED DIGITAL STORY',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '22',
    '-annotate', '+0+750', 'Our Story Together',
    '-fill', '#5E564D', '-font', FONTS.sansReg, '-pointsize', '15',
    '-annotate', '+0+790', 'Real photos, venue directions,',
    '-annotate', '+0+812', 'schedule & instant guest RSVP.',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 454,848 626,892 10,10',
    '-fill', '#E8CB78', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+0+862', 'RSVP NOW',
    outFile,
  ]);

  fs.rmSync(frame1, { force: true });
  fs.rmSync(frame2, { force: true });
  fs.rmSync(glow, { force: true });
}

// Bespoke connected network for Visual 09: Guest smartphones surrounding a central invitation
function createVisual09Backdrop(outFile: string) {
  const glow = path.join(TMP_DIR, 'v09_glow.png');
  runConvert([
    '-size', '1080x760',
    'radial-gradient:#7251B555-#0A0A0F00',
    glow,
  ]);

  runConvert([
    '-size', `${W}x${H}`,
    'xc:#0A0A0F',
    glow, '-gravity', 'center', '-geometry', '+0+25', '-compose', 'over', '-composite',

    // Orbital golden rings connecting central invitation to guest network
    '-fill', 'none', '-stroke', '#C6A64F44', '-strokewidth', '1.5',
    '-draw', 'circle 540,685 540,475',
    '-stroke', '#C6A64F28', '-strokewidth', '1',
    '-draw', 'circle 540,685 540,395',

    // Connecting lines from center to 4 satellite guest phones
    '-stroke', '#C6A64F99', '-strokewidth', '2',
    '-draw', 'line 425,610 265,535',
    '-draw', 'line 655,610 815,535',
    '-draw', 'line 425,765 265,830',
    '-draw', 'line 655,765 815,830',

    // Satellite Guest Phone 1 (Top-Left: WhatsApp)
    '-fill', '#14141E', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 96,455 282,605 22,22',
    '-fill', '#FAF6EE', '-stroke', 'none', '-draw', 'roundrectangle 106,466 272,594 14,14',
    '-fill', '#4E1122', '-font', FONTS.sansBold, '-pointsize', '14', '-gravity', 'northwest',
    '-annotate', '+126+494', 'ONE-TAP SHARE',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '24',
    '-annotate', '+126+518', 'WhatsApp',
    '-fill', '#6B6258', '-font', FONTS.sansReg, '-pointsize', '13',
    '-annotate', '+126+554', 'Instant link preview',

    // Satellite Guest Phone 2 (Top-Right: QR Code)
    '-fill', '#14141E', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 798,455 984,605 22,22',
    '-fill', '#FAF6EE', '-stroke', 'none', '-draw', 'roundrectangle 808,466 974,594 14,14',
    '-fill', '#4E1122', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+828+494', 'SCAN & PRINT',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '24',
    '-annotate', '+828+518', 'QR Code',
    '-fill', '#6B6258', '-font', FONTS.sansReg, '-pointsize', '13',
    '-annotate', '+828+554', 'Printable card ready',

    // Satellite Guest Phone 3 (Bottom-Left: Live RSVP)
    '-fill', '#14141E', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 96,760 282,910 22,22',
    '-fill', '#FAF6EE', '-stroke', 'none', '-draw', 'roundrectangle 106,771 272,899 14,14',
    '-fill', '#4E1122', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+126+799', 'REAL GUEST LIST',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '24',
    '-annotate', '+126+823', 'Live RSVP',
    '-fill', '#6B6258', '-font', FONTS.sansReg, '-pointsize', '13',
    '-annotate', '+126+859', 'Track headcount live',

    // Satellite Guest Phone 4 (Bottom-Right: Directions)
    '-fill', '#14141E', '-stroke', '#C6A64F', '-strokewidth', '2.5',
    '-draw', 'roundrectangle 798,760 984,910 22,22',
    '-fill', '#FAF6EE', '-stroke', 'none', '-draw', 'roundrectangle 808,771 974,899 14,14',
    '-fill', '#4E1122', '-font', FONTS.sansBold, '-pointsize', '14',
    '-annotate', '+828+799', 'MAPS & CALENDAR',
    '-fill', '#181512', '-font', FONTS.serifBold, '-pointsize', '24',
    '-annotate', '+828+823', 'Directions',
    '-fill', '#6B6258', '-font', FONTS.sansReg, '-pointsize', '13',
    '-annotate', '+828+859', 'One-tap Google Maps',

    // Central Flagship Invitation Phone
    '-fill', '#12121B', '-stroke', '#E8CB78', '-strokewidth', '4',
    '-draw', 'roundrectangle 398,468 682,905 36,36',
    '-fill', '#4E1122', '-stroke', 'none',
    '-draw', 'roundrectangle 412,486 668,887 24,24',
    '-fill', '#0A0A0F', '-draw', 'roundrectangle 504,494 576,508 7,7',
    '-fill', 'none', '-stroke', '#C6A64F', '-strokewidth', '1.5',
    '-draw', 'roundrectangle 428,524 652,866 14,14',
    '-stroke', 'none', '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '14', '-gravity', 'north',
    '-annotate', '+0+564', 'LIVE INVITATION LINK',
    '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '24',
    '-annotate', '+0+606', 'You Are',
    '-annotate', '+0+642', 'Cordially Invited',
    '-fill', '#E8D7C0', '-font', FONTS.sansReg, '-pointsize', '15',
    '-annotate', '+0+706', 'No app required for guests',
    '-annotate', '+0+730', 'Opens instantly on any phone',
    '-fill', '#C6A64F', '-draw', 'roundrectangle 458,786 622,832 10,10',
    '-fill', '#0A0A0F', '-font', FONTS.sansBold, '-pointsize', '15',
    '-annotate', '+0+801', 'starvnt.com/i/...',
    outFile,
  ]);
  fs.rmSync(glow, { force: true });
}

interface AdSpec {
  num: string;
  outName: string;
  backdropType: 'photo' | 'v04' | 'v07' | 'v08' | 'v09';
  photoFile?: string;
  photoOffsetY?: number;
  headlineLines: string[];
  heroGoldLines: string[];
  heroFontSize: number;
  supportingText: string;
  supportingIsMultilingual?: boolean;
  ctaText: string;
  overlayMultilingualBadges?: boolean;
  footerExtra?: string;
}

const ADS: AdSpec[] = [
  {
    num: '01',
    outName: 'starvnt-invite-free-01.png',
    backdropType: 'photo',
    photoFile: 'campaign_free_launch_1796650085830.jpg',
    photoOffsetY: 225,
    headlineLines: ['CREATE YOUR DIGITAL INVITATION'],
    heroGoldLines: ['100% FREE'],
    heroFontSize: 122,
    supportingText: 'Zero Cost. Premium Experience.',
    ctaText: 'SIGN UP & CREATE FREE',
  },
  {
    num: '02',
    outName: 'starvnt-invite-free-02.png',
    backdropType: 'photo',
    photoFile: 'campaign_cost_saving_1796650083547.jpg',
    photoOffsetY: 230,
    headlineLines: ['WHY PAY FOR INVITATIONS?'],
    heroGoldLines: ['CREATE YOURS FREE.'],
    heroFontSize: 76,
    supportingText: 'Go Digital. Celebrate Smarter.',
    ctaText: 'CREATE YOUR FREE ACCOUNT',
  },
  {
    num: '03',
    outName: 'starvnt-invite-free-03.png',
    backdropType: 'photo',
    photoFile: 'campaign_universal_events_1796650087610.jpg',
    photoOffsetY: 220,
    headlineLines: ['EVERY EVENT.'],
    heroGoldLines: ['ONE FREE PLATFORM.'],
    heroFontSize: 78,
    supportingText: 'Wedding  •  Birthday  •  Anniversary  •  Corporate  •  More',
    ctaText: 'REGISTER FREE',
  },
  {
    num: '04',
    outName: 'starvnt-invite-free-04.png',
    backdropType: 'v04',
    headlineLines: ['NO CODING. NO DESIGNING.'],
    heroGoldLines: ['NO COST.'],
    heroFontSize: 112,
    supportingText: 'Enter Details. Choose Design. Publish & Share.',
    ctaText: 'START CREATING FREE',
  },
  {
    num: '05',
    outName: 'starvnt-invite-free-05.png',
    backdropType: 'photo',
    photoFile: 'campaign_aura_voice_1796650090695.jpg',
    photoOffsetY: 230,
    headlineLines: ['JUST SPEAK. AURA+ CREATES.'],
    heroGoldLines: ['FREE AI-POWERED', 'INVITATIONS'],
    heroFontSize: 66,
    supportingText: 'Your Voice. Your Celebration.',
    ctaText: 'SIGN UP & TRY AURA+',
  },
  {
    num: '06',
    outName: 'starvnt-invite-free-06.png',
    backdropType: 'photo',
    photoFile: 'campaign_multilingual_phones_1796650094028.jpg',
    photoOffsetY: 230,
    headlineLines: ['YOUR LANGUAGE. YOUR INVITATION.'],
    heroGoldLines: ['ABSOLUTELY FREE'],
    heroFontSize: 84,
    supportingText: 'English  •  বাংলা  •  हिन्दी  •  More',
    supportingIsMultilingual: true,
    ctaText: 'CREATE IN YOUR LANGUAGE',
    overlayMultilingualBadges: true,
  },
  {
    num: '07',
    outName: 'starvnt-invite-free-07.png',
    backdropType: 'v07',
    headlineLines: ['PREMIUM DESIGNS.'],
    heroGoldLines: ['ZERO COST.'],
    heroFontSize: 112,
    supportingText: 'The STARVNT Signature Collection.',
    ctaText: 'EXPLORE FREE DESIGNS',
  },
  {
    num: '08',
    outName: 'starvnt-invite-free-08.png',
    backdropType: 'v08',
    headlineLines: ['YOUR PHOTOS. YOUR STORY.'],
    heroGoldLines: ['YOUR FREE INVITATION'],
    heroFontSize: 70,
    supportingText: 'Turn Your Memories Into an Experience.',
    ctaText: 'CREATE YOUR FREE INVITATION',
  },
  {
    num: '09',
    outName: 'starvnt-invite-free-09.png',
    backdropType: 'v09',
    headlineLines: ['CREATE FREE.'],
    heroGoldLines: ['SHARE EVERYWHERE.'],
    heroFontSize: 70,
    supportingText: 'WhatsApp  •  QR Code  •  RSVP  •  Directions',
    ctaText: 'REGISTER & START CREATING',
  },
  {
    num: '10',
    outName: 'starvnt-invite-free-10.png',
    backdropType: 'photo',
    photoFile: 'campaign_finale_halo_1796650093050.jpg',
    photoOffsetY: 225,
    headlineLines: ['LET YOUR CELEBRATION BEGIN.'],
    heroGoldLines: ['100% FREE'],
    heroFontSize: 124,
    supportingText: 'Your Event. Your Language. Your Style.',
    ctaText: 'SIGN UP FREE NOW',
  },
];

for (const ad of ADS) {
  const backdropFile = path.join(TMP_DIR, `bg_${ad.num}.png`);
  if (ad.backdropType === 'photo' && ad.photoFile) {
    createPhotoBackdrop(path.join(ASSETS_DIR, ad.photoFile), backdropFile, {
      offsetY: ad.photoOffsetY ?? 220,
    });
  } else if (ad.backdropType === 'v04') {
    createVisual04Backdrop(backdropFile);
  } else if (ad.backdropType === 'v07') {
    createVisual07Backdrop(backdropFile);
  } else if (ad.backdropType === 'v08') {
    createVisual08Backdrop(backdropFile);
  } else if (ad.backdropType === 'v09') {
    createVisual09Backdrop(backdropFile);
  }

  // Generate metallic gold hero typography image(s)
  const goldImages: string[] = [];
  ad.heroGoldLines.forEach((line, idx) => {
    const gf = path.join(TMP_DIR, `gold_${ad.num}_${idx}.png`);
    createGoldTextImage(line, FONTS.serifBold, ad.heroFontSize, gf, 3);
    goldImages.push(gf);
  });

  // Generate CTA pill
  const ctaFile = path.join(TMP_DIR, `cta_${ad.num}.png`);
  createCtaPill(ad.ctaText, ctaFile);

  const outFile = path.join(OUT_DIR, ad.outName);
  const args: string[] = [
    backdropFile,
    // Architectural hairline luxury gold outer border
    '-fill', 'none',
    '-stroke', '#C6A64F55',
    '-strokewidth', '1.5',
    '-draw', 'roundrectangle 28,28 1052,1322 14,14',

    // Top Brand Header Eyebrow
    '-stroke', 'none',
    '-fill', '#E8CE82',
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '20',
    '-kerning', '6',
    '-gravity', 'north',
    '-annotate', '+0+58', 'STARVNT INVITE',
    '-stroke', '#C6A64F66',
    '-strokewidth', '1',
    '-draw', 'line 420,96 660,96',
    '-stroke', 'none',
  ];

  // Headline lines
  ad.headlineLines.forEach((hl, i) => {
    args.push(
      '-fill', '#FAF6EE',
      '-font', FONTS.sansDisplayBold,
      '-pointsize', '34',
      '-kerning', '3',
      '-gravity', 'north',
      '-annotate', `+0+${118 + i * 44}`, hl
    );
  });

  // Composite metallic gold hero display text
  const heroBaseY = ad.headlineLines.length > 1 ? 210 : 172;
  goldImages.forEach((gf, idx) => {
    const lineStep = ad.heroFontSize + 10;
    args.push(
      gf,
      '-gravity', 'north',
      '-geometry', `+0+${heroBaseY + idx * lineStep}`,
      '-compose', 'over',
      '-composite'
    );
  });

  // Optional multilingual overlays on the 3 smartphones for Visual 06
  if (ad.overlayMultilingualBadges) {
    args.push(
      // Subtle frosted obsidian labels cleanly positioned on the 3 phone screens
      '-fill', '#0A0A0FD8', '-stroke', '#C6A64F', '-strokewidth', '1.5',
      '-draw', 'roundrectangle 112,640 282,704 12,12',
      '-draw', 'roundrectangle 442,640 638,704 12,12',
      '-draw', 'roundrectangle 798,640 968,704 12,12',
      '-stroke', 'none',
      '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '24', '-kerning', '1', '-gravity', 'northwest',
      '-annotate', '+146+658', 'English',
      '-fill', '#F2D888', '-font', FONTS.bengaliBold, '-pointsize', '30', '-kerning', '0', '-gravity', 'north',
      '-annotate', '+0+652', 'বাংলা',
      '-fill', '#FAF6EE', '-font', FONTS.serifBold, '-pointsize', '24', '-kerning', '1', '-gravity', 'northwest',
      '-annotate', '+848+658', 'Hindi'
    );
  }

  // Supporting text (just above CTA in lower third)
  if (ad.supportingIsMultilingual) {
    // Render crisp multi-script line: English • বাংলা • हिन्दी • More
    args.push(
      '-fill', '#FAF6EE', '-font', FONTS.sansBold, '-pointsize', '27', '-kerning', '1', '-gravity', 'northwest',
      '-annotate', '+248+1016', 'English   •',
      '-fill', '#F2D888', '-font', FONTS.bengaliBold, '-pointsize', '29', '-kerning', '0',
      '-annotate', '+422+1011', 'বাংলা',
      '-fill', '#FAF6EE', '-font', FONTS.sansBold, '-pointsize', '27',
      '-annotate', '+526+1016', '•',
      '-fill', '#F2D888', '-font', FONTS.sansBold, '-pointsize', '27',
      '-annotate', '+564+1016', 'Hindi',
      '-fill', '#FAF6EE', '-font', FONTS.sansBold, '-pointsize', '27',
      '-annotate', '+662+1016', '•   More'
    );
  } else {
    args.push(
      '-fill', '#FAF6EE',
      '-font', FONTS.sansReg,
      '-pointsize', '27',
      '-kerning', '1',
      '-gravity', 'north',
      '-annotate', '+0+1014', ad.supportingText
    );
  }

  // Primary CTA Metallic Gold Button
  args.push(
    ctaFile,
    '-gravity', 'north',
    '-geometry', '+0+1074',
    '-compose', 'over',
    '-composite'
  );

  // Subtle horizontal divider above Mandatory Footer
  args.push(
    '-stroke', '#C6A64F44',
    '-strokewidth', '1',
    '-draw', 'line 190,1180 890,1180',
    '-stroke', 'none',
    // Mandatory Brand Footer
    '-fill', '#E8CE82',
    '-font', FONTS.sansDisplayBold,
    '-pointsize', '18',
    '-kerning', '3',
    '-gravity', 'north',
    '-annotate', '+0+1198', 'STARVNT INVITE   ·   Powered by Aura+ AI',
    '-fill', '#CFC7BC',
    '-font', FONTS.sansReg,
    '-pointsize', '16',
    '-kerning', '1.2',
    '-annotate', '+0+1228', 'An Experience by STARVNT Entertainment',
    '-fill', '#9F968A',
    '-font', FONTS.sansBold,
    '-pointsize', '15',
    '-kerning', '1',
    '-annotate', '+0+1260', ad.footerExtra ? 'Free Account Required. Free account required to create invitations.' : 'Free account required to create invitations.'
  );

  args.push('-strip', 'PNG24:' + outFile);
  runConvert(args);

  // Cleanup temp files for this ad
  fs.rmSync(backdropFile, { force: true });
  goldImages.forEach((f) => fs.rmSync(f, { force: true }));
  fs.rmSync(ctaFile, { force: true });

  const info = execFileSync('identify', ['-format', '%wx%h (%b)', outFile]).toString().trim();
  console.log(`Built Visual ${ad.num}: ${ad.outName} -> ${info}`);
}

fs.rmSync(TMP_DIR, { recursive: true, force: true });
console.log('All 10 STARVNT INVITE 100% FREE campaign images built successfully at 1080x1350 (4:5).');
