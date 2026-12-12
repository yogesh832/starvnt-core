import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { REFERENCE_MEDIA } from '../../data/cinematicExperienceData';

export interface SharedCinematicCanvasProps {
  /** Normalized scroll progress for Screen 02 (0 = Screen 01 resting state, 1 = Screen 02 finale / Screen 03 handoff) */
  revealProgressRef: React.MutableRefObject<number>;
  /** Current highlighted event category key for subtle phone screen tint */
  activeCategoryKey: string;
  /** Whether the visitor has prefers-reduced-motion enabled */
  reducedMotion: boolean;
  /** Compact mobile viewport adaptation */
  isMobile: boolean;
}

/** Detect software WebGL renderer strings without sniffing user agent */
function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Procedural brushed champagne-gold paper/foil texture with filigree border */
function createEnvelopeGoldTexture(maxAniso: number): { colorMap: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const w = 1024;
  const h = 768;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#f3df9e');
  grad.addColorStop(0.35, '#dfc074');
  grad.addColorStop(0.68, '#c8a552');
  grad.addColorStop(1, '#e6cb86');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal brushed metallic grain
  ctx.strokeStyle = 'rgba(255, 250, 230, 0.09)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + ((y % 6) - 3) * 0.4);
    ctx.stroke();
  }

  // Subtle ornamental corner filigree frame
  ctx.strokeStyle = 'rgba(138, 102, 28, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, w - 56, h - 56);
  ctx.strokeStyle = 'rgba(255, 246, 210, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, w - 72, h - 72);

  // Corner floral diamond accents
  const corners = [
    [48, 48],
    [w - 48, 48],
    [48, h - 48],
    [w - 48, h - 48],
  ];
  ctx.strokeStyle = 'rgba(130, 94, 24, 0.6)';
  ctx.lineWidth = 2;
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16);
    ctx.lineTo(cx + 16, cy);
    ctx.lineTo(cx, cy + 16);
    ctx.lineTo(cx - 16, cy);
    ctx.closePath();
    ctx.stroke();
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, w, h);
  bctx.strokeStyle = '#b4b4b4';
  bctx.lineWidth = 1;
  for (let y = 0; y < h; y += 4) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(w, y);
    bctx.stroke();
  }
  bctx.strokeStyle = '#e5e5e5';
  bctx.lineWidth = 5;
  bctx.strokeRect(28, 28, w - 56, h - 56);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = maxAniso;

  return { colorMap, bumpMap };
}

/** Procedural STARVNT embossed octagonal wax seal monogram texture */
function createWaxSealTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const cx = size / 2;
  const cy = size / 2;

  const rad = ctx.createRadialGradient(cx - 35, cy - 35, 25, cx, cy, 240);
  rad.addColorStop(0, '#f7df99');
  rad.addColorStop(0.55, '#c69e42');
  rad.addColorStop(0.88, '#8d651d');
  rad.addColorStop(1, '#6c4911');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, size, size);

  // Outer recessed wax ridge
  ctx.strokeStyle = 'rgba(255, 245, 206, 0.65)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, 195, 0, Math.PI * 2);
  ctx.stroke();

  // Double rotated square (8-point luxury crest)
  const drawSquare = (angle: number, r: number, stroke: string, lw: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.strokeRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  };
  drawSquare(0, 112, '#694711', 9);
  drawSquare(Math.PI / 4, 112, '#694711', 9);
  drawSquare(0, 108, '#f8e3a4', 4);
  drawSquare(Math.PI / 4, 108, '#f8e3a4', 4);

  // Embossed SV monogram
  ctx.fillStyle = '#5c3c0d';
  ctx.font = '600 116px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SV', cx + 3, cy + 7);
  ctx.fillStyle = '#fff0be';
  ctx.fillText('SV', cx, cy + 4);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Procedural high-resolution smartphone Royal Bengal invitation screen texture */
function createPhoneInvitationTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Royal maroon silk base
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#360916');
  bg.addColorStop(0.5, '#541226');
  bg.addColorStop(1, '#2B0712');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle top golden arch glow
  const glow = ctx.createRadialGradient(w / 2, 220, 20, w / 2, 220, 260);
  glow.addColorStop(0, 'rgba(231, 202, 133, 0.28)');
  glow.addColorStop(1, 'rgba(231, 202, 133, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Ornate double gold frame
  ctx.strokeStyle = '#C9A24B';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 34, w - 48, h - 68);
  ctx.strokeStyle = 'rgba(231, 202, 133, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 46, w - 72, h - 92);

  // Top crest
  ctx.strokeStyle = '#E7CA85';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(w / 2, 146, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#E7CA85';
  ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('A & I', w / 2, 148);

  // Bengali Shubho Bibaho eyebrow
  ctx.fillStyle = '#E7CA85';
  ctx.font = '600 24px "Noto Serif Bengali", Georgia, serif';
  ctx.fillText('শুভ বিবাহ · ROYAL BENGAL', w / 2, 232);

  // Couple Names
  ctx.fillStyle = '#FAF6EE';
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('ARJUN', w / 2, 336);
  ctx.fillStyle = '#E7CA85';
  ctx.font = 'italic 46px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('&', w / 2, 396);
  ctx.fillStyle = '#FAF6EE';
  ctx.font = '600 66px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('ISHITA', w / 2, 462);

  // Gold filigree divider
  ctx.strokeStyle = 'rgba(231, 202, 133, 0.72)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(116, 520);
  ctx.lineTo(w - 116, 520);
  ctx.stroke();

  // Event date & location
  ctx.fillStyle = '#F3DFA2';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Sunday, 21 February 2027', w / 2, 574);

  ctx.fillStyle = '#E4D4BE';
  ctx.font = '400 21px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('6:30 PM IST · Asia/Kolkata', w / 2, 616);
  ctx.fillText('Rajbari Heritage Courtyard', w / 2, 650);
  ctx.fillText('Kolkata, West Bengal', w / 2, 682);

  // Sample Invitation CTA Button
  ctx.fillStyle = '#E7CA85';
  ctx.beginPath();
  ctx.roundRect(92, 742, w - 184, 58, 12);
  ctx.fill();
  ctx.fillStyle = '#2B0712';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('View Invitation', w / 2, 772);

  // RSVP outline button
  ctx.strokeStyle = '#E7CA85';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(124, 818, w - 248, 52, 12);
  ctx.stroke();
  ctx.fillStyle = '#FAF6EE';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('RSVP · Sample Demo', w / 2, 845);

  ctx.fillStyle = 'rgba(231, 202, 133, 0.72)';
  ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('STARVNT INVITE · INTERACTIVE SAMPLE', w / 2, 938);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Procedural supporting event card textures (Wedding, Birthday, Anniversary, Corporate) */
function createSupportingCardTexture(
  config: {
    title: string;
    subtitle: string;
    bgTop: string;
    bgBottom: string;
    border: string;
    ink: string;
    accent: string;
  },
  maxAniso: number,
): THREE.CanvasTexture {
  const w = 384;
  const h = 540;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, config.bgTop);
  g.addColorStop(1, config.bgBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = config.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(28, 28, w - 56, h - 56);

  // Top emblem diamond
  ctx.strokeStyle = config.accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(w / 2, 74);
  ctx.lineTo(w / 2 + 24, 98);
  ctx.lineTo(w / 2, 122);
  ctx.lineTo(w / 2 - 24, 98);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = config.ink;
  ctx.font = '600 36px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = config.title.split('\n');
  lines.forEach((line, idx) => {
    ctx.fillText(line, w / 2, 210 + idx * 44);
  });

  ctx.strokeStyle = config.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(96, 315);
  ctx.lineTo(w - 96, 315);
  ctx.stroke();

  ctx.fillStyle = config.accent;
  ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(config.subtitle, w / 2, 360);

  // Bottom RSVP pill line
  ctx.strokeStyle = config.border;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(96, 424, w - 192, 46, 10);
  ctx.stroke();
  ctx.fillStyle = config.ink;
  ctx.font = '600 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('100% FREE', w / 2, 448);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/** Procedural soft radial glow texture for spotlight aura and dust particles */
function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 244, 206, 1)');
  g.addColorStop(0.35, 'rgba(231, 202, 133, 0.55)');
  g.addColorStop(0.7, 'rgba(198, 166, 79, 0.14)');
  g.addColorStop(1, 'rgba(198, 166, 79, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const SharedCinematicCanvas: React.FC<SharedCinematicCanvasProps> = ({
  revealProgressRef,
  activeCategoryKey,
  reducedMotion,
  isMobile,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const reducedMotionRef = useRef(reducedMotion);
  const isMobileRef = useRef(isMobile);
  const categoryRef = useRef(activeCategoryKey);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion;
  }, [reducedMotion]);

  useEffect(() => {
    isMobileRef.current = isMobile;
  }, [isMobile]);

  useEffect(() => {
    categoryRef.current = activeCategoryKey;
  }, [activeCategoryKey]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareWebGL();
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.setAttribute('aria-hidden', 'true');
    mount.appendChild(canvas);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050507, 0.042);

    const camera = new THREE.PerspectiveCamera(
      38,
      Math.max(mount.clientWidth, 1) / Math.max(mount.clientHeight, 1),
      0.1,
      60,
    );
    camera.position.set(0, 0.35, 8.8);

    // Mandatory studio environment reflection (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

    // 3-Point Luxury Studio Lighting + Internal Envelope Glow + Cosmic Violet Aura+ Rim
    const hemiLight = new THREE.HemisphereLight(0x28243a, 0x050507, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffe6b0, 2.35);
    keyLight.position.set(2.8, 5.6, 4.4);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const warmRimLight = new THREE.PointLight(0xe7ca85, 3.2, 16, 1.5);
    warmRimLight.position.set(-2.5, 2.4, -2.6);
    scene.add(warmRimLight);

    const auraVioletLight = new THREE.PointLight(0x7251b5, 0.6, 14, 1.6);
    auraVioletLight.position.set(0.6, -0.4, -2.9);
    scene.add(auraVioletLight);

    // Master stage anchor (shifts right on desktop, centers on mobile)
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    // =========================================================================
    // 1. COMPOSITE 9-PART CHAMPAGNE-GOLD ENVELOPE WITH HINGED FLAP & WAX SEAL
    // =========================================================================
    const { colorMap: goldColorMap, bumpMap: goldBumpMap } = createEnvelopeGoldTexture(maxAniso);
    const waxSealTex = createWaxSealTexture(maxAniso);
    const softGlowTex = createSoftGlowTexture();

    const goldOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xe5c87c,
      map: goldColorMap,
      bumpMap: goldBumpMap,
      bumpScale: 0.015,
      metalness: 0.88,
      roughness: 0.26,
      anisotropy: 0.65,
      clearcoat: 0.25,
      clearcoatRoughness: 0.3,
    });

    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4dc98,
      metalness: 0.94,
      roughness: 0.16,
      anisotropy: 0.75,
    });

    const maroonLiningMat = new THREE.MeshStandardMaterial({
      color: 0x4e1122,
      roughness: 0.68,
      metalness: 0.18,
    });

    const envelopeGroup = new THREE.Group();
    stageGroup.add(envelopeGroup);

    const envW = 3.2;
    const envH = 2.15;
    const envD = 0.12;

    // Part 1: Rear metallic gold body panel
    const backGeo = new THREE.BoxGeometry(envW, envH, 0.05);
    const backMesh = new THREE.Mesh(backGeo, goldOuterMat);
    backMesh.position.z = -envD / 2;
    envelopeGroup.add(backMesh);

    // Part 2: Royal maroon interior velvet lining
    const liningGeo = new THREE.PlaneGeometry(envW - 0.12, envH - 0.12);
    const liningMesh = new THREE.Mesh(liningGeo, maroonLiningMat);
    liningMesh.position.z = -envD / 2 + 0.028;
    envelopeGroup.add(liningMesh);

    // Part 3: Bottom & side pocket surround (front pocket wall leaving top open for phone)
    const frontPocketShape = new THREE.Shape();
    frontPocketShape.moveTo(-envW / 2, -envH / 2);
    frontPocketShape.lineTo(envW / 2, -envH / 2);
    frontPocketShape.lineTo(envW / 2, envH / 2);
    frontPocketShape.lineTo(0, -0.05);
    frontPocketShape.lineTo(-envW / 2, envH / 2);
    frontPocketShape.closePath();

    const frontPocketGeo = new THREE.ExtrudeGeometry(frontPocketShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    const frontPocketMesh = new THREE.Mesh(frontPocketGeo, goldOuterMat);
    frontPocketMesh.position.z = envD / 2 - 0.018;
    envelopeGroup.add(frontPocketMesh);

    // Part 4 & 5: Envelope side walls + bottom rail (solid physical thickness)
    const sideWallGeo = new THREE.BoxGeometry(0.045, envH, envD + 0.02);
    const leftWall = new THREE.Mesh(sideWallGeo, goldTrimMat);
    leftWall.position.set(-envW / 2 + 0.01, 0, 0);
    const rightWall = new THREE.Mesh(sideWallGeo, goldTrimMat);
    rightWall.position.set(envW / 2 - 0.01, 0, 0);
    const bottomWallGeo = new THREE.BoxGeometry(envW, 0.045, envD + 0.02);
    const bottomWall = new THREE.Mesh(bottomWallGeo, goldTrimMat);
    bottomWall.position.set(0, -envH / 2 + 0.01, 0);
    envelopeGroup.add(leftWall, rightWall, bottomWall);

    // Part 6: Top Hinged Flap (pivoted strictly along the top edge y = +envH / 2)
    const flapPivot = new THREE.Group();
    flapPivot.position.set(0, envH / 2, -envD / 2 + 0.022);
    envelopeGroup.add(flapPivot);

    const flapShape = new THREE.Shape();
    flapShape.moveTo(-envW / 2, 0);
    flapShape.lineTo(envW / 2, 0);
    flapShape.lineTo(0.12, -envH * 0.56);
    flapShape.quadraticCurveTo(0, -envH * 0.61, -0.12, -envH * 0.56);
    flapShape.closePath();

    const flapGeo = new THREE.ExtrudeGeometry(flapShape, {
      depth: 0.024,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    const flapMesh = new THREE.Mesh(flapGeo, goldOuterMat);
    flapMesh.position.z = 0.085;
    flapPivot.add(flapMesh);

    // Part 7 & 8: Sculpted 3D STARVNT Wax Seal mounted to the front apex of the envelope
    const waxSealGroup = new THREE.Group();
    waxSealGroup.position.set(0, -envH * 0.54, 0.135);
    flapPivot.add(waxSealGroup);

    const sealOuterRingGeo = new THREE.TorusGeometry(0.28, 0.045, 16, 36);
    const sealOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0xc89a38,
      metalness: 0.72,
      roughness: 0.28,
      clearcoat: 0.65,
      clearcoatRoughness: 0.2,
      emissive: 0x7c5310,
      emissiveIntensity: 0.08,
    });
    const sealRingMesh = new THREE.Mesh(sealOuterRingGeo, sealOuterMat);
    waxSealGroup.add(sealRingMesh);

    const sealDiskGeo = new THREE.CylinderGeometry(0.26, 0.28, 0.06, 32);
    sealDiskGeo.rotateX(Math.PI / 2);
    const sealDiskMat = new THREE.MeshPhysicalMaterial({
      map: waxSealTex,
      metalness: 0.65,
      roughness: 0.28,
      clearcoat: 0.6,
      emissive: 0xc69634,
      emissiveIntensity: 0.1,
    });
    const sealDiskMesh = new THREE.Mesh(sealDiskGeo, sealDiskMat);
    waxSealGroup.add(sealDiskMesh);

    // Part 9: Internal warm champagne-gold volumetric light glow inside envelope
    const interiorPointLight = new THREE.PointLight(0xffdf8c, 0.1, 7, 1.8);
    interiorPointLight.position.set(0, 0.25, 0.04);
    envelopeGroup.add(interiorPointLight);

    const interiorBeamGeo = new THREE.PlaneGeometry(3.4, 3.2);
    const interiorBeamMat = new THREE.MeshBasicMaterial({
      map: softGlowTex,
      color: 0xf7d883,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const interiorBeamMesh = new THREE.Mesh(interiorBeamGeo, interiorBeamMat);
    interiorBeamMesh.position.set(0, 1.05, 0.02);
    envelopeGroup.add(interiorBeamMesh);

    // Subtle back golden + violet halo behind the envelope
    const backHaloGeo = new THREE.PlaneGeometry(5.6, 4.4);
    const backHaloMat = new THREE.MeshBasicMaterial({
      map: softGlowTex,
      color: 0xe7ca85,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const backHaloMesh = new THREE.Mesh(backHaloGeo, backHaloMat);
    backHaloMesh.position.set(0, 0.1, -0.75);
    envelopeGroup.add(backHaloMesh);

    const auraHaloMat = new THREE.MeshBasicMaterial({
      map: softGlowTex,
      color: 0x7251b5,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraHaloMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.8), auraHaloMat);
    auraHaloMesh.position.set(0.2, -0.1, -0.85);
    envelopeGroup.add(auraHaloMesh);

    // =========================================================================
    // 2. COMPOSITE 6-PART PREMIUM SMARTPHONE EMERGING FROM ENVELOPE
    // =========================================================================
    const phoneGroup = new THREE.Group();
    phoneGroup.visible = false;
    stageGroup.add(phoneGroup);

    const phoneW = 1.48;
    const phoneH = 2.94;
    const phoneD = 0.09;

    const phoneShape = new THREE.Shape();
    const r = 0.18;
    phoneShape.moveTo(-phoneW / 2 + r, -phoneH / 2);
    phoneShape.lineTo(phoneW / 2 - r, -phoneH / 2);
    phoneShape.quadraticCurveTo(phoneW / 2, -phoneH / 2, phoneW / 2, -phoneH / 2 + r);
    phoneShape.lineTo(phoneW / 2, phoneH / 2 - r);
    phoneShape.quadraticCurveTo(phoneW / 2, phoneH / 2, phoneW / 2 - r, phoneH / 2);
    phoneShape.lineTo(-phoneW / 2 + r, phoneH / 2);
    phoneShape.quadraticCurveTo(-phoneW / 2, phoneH / 2, -phoneW / 2, phoneH / 2 - r);
    phoneShape.lineTo(-phoneW / 2, -phoneH / 2 + r);
    phoneShape.quadraticCurveTo(-phoneW / 2, -phoneH / 2, -phoneW / 2 + r, -phoneH / 2);

    const phoneFrameGeo = new THREE.ExtrudeGeometry(phoneShape, {
      depth: phoneD,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.018,
      bevelSegments: 3,
    });
    phoneFrameGeo.center();

    const phoneChassisMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8b96a,
      metalness: 0.94,
      roughness: 0.18,
      clearcoat: 0.5,
      anisotropy: 0.6,
    });
    const phoneChassis = new THREE.Mesh(phoneFrameGeo, phoneChassisMat);
    phoneGroup.add(phoneChassis);

    // Obsidian glass front face
    const bezelGeo = new THREE.PlaneGeometry(phoneW - 0.07, phoneH - 0.07);
    const bezelMat = new THREE.MeshPhysicalMaterial({
      color: 0x07070c,
      metalness: 0.25,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
    });
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.z = phoneD / 2 + 0.019;
    phoneGroup.add(bezelMesh);

    // Illuminated Invitation Display
    const phoneScreenTex = createPhoneInvitationTexture(maxAniso);
    const screenGeo = new THREE.PlaneGeometry(phoneW - 0.13, phoneH - 0.14);
    const screenMat = new THREE.MeshStandardMaterial({
      map: phoneScreenTex,
      emissiveMap: phoneScreenTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.1,
      roughness: 0.12,
      metalness: 0.08,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.z = phoneD / 2 + 0.022;
    phoneGroup.add(screenMesh);

    // Dynamic Island camera pill
    const islandGeo = new THREE.CapsuleGeometry(0.022, 0.16, 4, 8);
    islandGeo.rotateZ(Math.PI / 2);
    const islandMesh = new THREE.Mesh(
      islandGeo,
      new THREE.MeshBasicMaterial({ color: 0x050507 }),
    );
    islandMesh.position.set(0, phoneH / 2 - 0.15, phoneD / 2 + 0.026);
    phoneGroup.add(islandMesh);

    // Golden edge aura halo around phone
    const phoneEdgeHaloMat = new THREE.MeshBasicMaterial({
      map: softGlowTex,
      color: 0xe7ca85,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const phoneEdgeHalo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.8), phoneEdgeHaloMat);
    phoneEdgeHalo.position.z = -0.14;
    phoneGroup.add(phoneEdgeHalo);

    // =========================================================================
    // 3. FOUR SUPPORTING 3D EVENT INVITATION CARDS (Scene 05 & 06)
    // =========================================================================
    const cardSpecs = [
      {
        title: 'ROYAL\nWEDDING',
        subtitle: 'Maroon & Gold',
        bgTop: '#4E1122',
        bgBottom: '#2B0712',
        border: '#C9A24B',
        ink: '#FAF6EE',
        accent: '#E7CA85',
        targetPos: new THREE.Vector3(-2.15, 0.65, -0.55),
        targetRot: new THREE.Euler(0.04, 0.28, 0.12),
      },
      {
        title: 'BIRTHDAY\nCELEBRATION',
        subtitle: 'Festive Champagne',
        bgTop: '#3E2438',
        bgBottom: '#221220',
        border: '#E7CA85',
        ink: '#FAF6EE',
        accent: '#F4C6D7',
        targetPos: new THREE.Vector3(-1.35, 0.95, -0.35),
        targetRot: new THREE.Euler(0.02, 0.16, 0.06),
      },
      {
        title: 'GOLDEN\nANNIVERSARY',
        subtitle: 'Ivory & Gold',
        bgTop: '#FAF4E6',
        bgBottom: '#E7D8BA',
        border: '#C6A64F',
        ink: '#2A1D12',
        accent: '#8E6B24',
        targetPos: new THREE.Vector3(1.38, 0.92, -0.35),
        targetRot: new THREE.Euler(0.02, -0.16, -0.06),
      },
      {
        title: 'CORPORATE\nGALA',
        subtitle: 'Executive Black',
        bgTop: '#161822',
        bgBottom: '#07080D',
        border: '#C6A64F',
        ink: '#FAF6EE',
        accent: '#E7CA85',
        targetPos: new THREE.Vector3(2.18, 0.56, -0.55),
        targetRot: new THREE.Euler(0.04, -0.28, -0.12),
      },
    ];

    const cardGeo = new THREE.BoxGeometry(1.06, 1.5, 0.025);
    const cardEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xc6a64f,
      metalness: 0.86,
      roughness: 0.25,
    });

    const cardMeshes: Array<{
      mesh: THREE.Mesh;
      frontMat: THREE.MeshStandardMaterial;
      tex: THREE.CanvasTexture;
      targetPos: THREE.Vector3;
      targetRot: THREE.Euler;
    }> = [];

    for (const spec of cardSpecs) {
      const tex = createSupportingCardTexture(spec, maxAniso);
      const frontMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.34,
        metalness: 0.18,
        transparent: true,
        opacity: 0,
      });
      const mats = [cardEdgeMat, cardEdgeMat, cardEdgeMat, cardEdgeMat, frontMat, cardEdgeMat];
      const mesh = new THREE.Mesh(cardGeo, mats);
      mesh.visible = false;
      stageGroup.add(mesh);
      cardMeshes.push({
        mesh,
        frontMat,
        tex,
        targetPos: spec.targetPos,
        targetRot: spec.targetRot,
      });
    }

    // =========================================================================
    // 4. THIN GOLDEN + COSMIC VIOLET AURA+ ENERGY RIBBONS & GOLD DUST
    // =========================================================================
    const ribbonCurve1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.4, -0.9, -0.5),
      new THREE.Vector3(-1.1, 0.65, 0.45),
      new THREE.Vector3(0.4, 1.35, -0.2),
      new THREE.Vector3(2.2, 0.35, -0.5),
    ]);
    const ribbonGeo1 = new THREE.TubeGeometry(ribbonCurve1, 64, 0.012, 8, false);
    const ribbonMatGold = new THREE.MeshBasicMaterial({
      color: 0xf4d88c,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ribbonMeshGold = new THREE.Mesh(ribbonGeo1, ribbonMatGold);
    stageGroup.add(ribbonMeshGold);

    const ribbonCurve2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(2.3, -1.0, -0.6),
      new THREE.Vector3(0.9, -0.25, -0.85),
      new THREE.Vector3(-0.7, 0.8, -0.7),
      new THREE.Vector3(-2.3, 0.2, -0.5),
    ]);
    const ribbonGeo2 = new THREE.TubeGeometry(ribbonCurve2, 64, 0.014, 8, false);
    const ribbonMatViolet = new THREE.MeshBasicMaterial({
      color: 0x7251b5,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ribbonMeshViolet = new THREE.Mesh(ribbonGeo2, ribbonMatViolet);
    stageGroup.add(ribbonMeshViolet);

    // Atmospheric champagne-gold particles (restrained count, lighter on mobile)
    const particleCount = isMobileRef.current ? 55 : 130;
    const pPositions = new Float32Array(particleCount * 3);
    const pPhases = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 9.5;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 4.5 - 0.5;
      pPhases[i] = Math.random() * Math.PI * 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      map: softGlowTex,
      color: 0xf0d68c,
      size: isMobileRef.current ? 0.08 : 0.11,
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Pre-warm shaders once on real GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // =========================================================================
    // 5. POINTER INTERACTION (DESKTOP ONLY), VISIBILITY PAUSE, CONTEXT LOSS
    // =========================================================================
    let pointerX = 0;
    let pointerY = 0;
    let smoothPointerX = 0;
    let smoothPointerY = 0;
    let smoothReveal = 0;
    let inViewport = true;
    let contextLost = false;

    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const onPointerMove = (e: PointerEvent) => {
      if (isTouchDevice || reducedMotionRef.current) return;
      pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
      pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
      setWebglFailed(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      setWebglFailed(false);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    const resize = () => {
      if (!mount) return;
      const w = Math.max(mount.clientWidth, 1);
      const h = Math.max(mount.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const resizeObs = new ResizeObserver(resize);
    resizeObs.observe(mount);

    const visObs = new IntersectionObserver(
      (entries) => {
        inViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.01 },
    );
    visObs.observe(mount);

    // =========================================================================
    // 6. EIGHT-SECOND SCREEN 01 INTRO + CONTINUOUS TWELVE-SECOND SCREEN 02 LOOP
    // =========================================================================
    const startTime = performance.now();
    let prevTime = startTime;
    let frameId = 0;
    let disposed = false;

    const smoothstep = THREE.MathUtils.smoothstep;
    const lerp = THREE.MathUtils.lerp;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 6);
    }

    const renderFrame = () => {
      if (disposed || contextLost) return;

      const now = performance.now();
      const dt = Math.min((now - prevTime) / 1000, 0.05);
      prevTime = now;

      if (inViewport) {
        const elapsedSec = reducedMotionRef.current ? 8.0 : (now - startTime) / 1000;
        const targetReveal = THREE.MathUtils.clamp(revealProgressRef.current, 0, 1);
        smoothReveal = reducedMotionRef.current
          ? targetReveal
          : THREE.MathUtils.damp(smoothReveal, targetReveal, 6.5, dt);

        smoothPointerX = THREE.MathUtils.damp(smoothPointerX, pointerX, 4.0, dt);
        smoothPointerY = THREE.MathUtils.damp(smoothPointerY, pointerY, 4.0, dt);

        const mobile = isMobileRef.current;

        // --- Screen 01 8-second intro timeline ---
        // 0-2s: Awakening (spotlight reveals envelope, slow dolly-in)
        const s1Awaken = smoothstep(elapsedSec, 0.0, 2.0);
        // 2-4s: Golden Moment (~8deg rotation, golden trails, Aura+ violet pulse)
        const s1Moment = smoothstep(elapsedSec, 2.0, 4.0);
        // 4-6s: Invitation Awakens (seal glows, flap cracks slightly open)
        const s1FlapCrack = smoothstep(elapsedSec, 4.0, 6.0);
        // 6-8s: Signature Moment (settles into calm floating halo state)
        const s1Settle = smoothstep(elapsedSec, 6.0, 8.0);

        const idleBob = reducedMotionRef.current ? 0 : Math.sin(elapsedSec * 1.15) * 0.075;
        const idleSway = reducedMotionRef.current ? 0 : Math.cos(elapsedSec * 0.72) * 0.032;

        // --- Screen 02 12-second normalized scroll timeline (smoothReveal 0..1) ---
        // Scene 01 (0.00 - 0.167): Continuation & internal glow rise
        const s2Cont = smoothstep(smoothReveal, 0.0, 0.167);
        // Scene 02 (0.167 - 0.333): Flap hinges fully open & wax seal releases
        const s2Open = smoothstep(smoothReveal, 0.167, 0.333);
        // Scene 03 (0.333 - 0.500): Smartphone emerges vertically from envelope
        const s2PhoneRise = smoothstep(smoothReveal, 0.333, 0.50);
        // Scene 04 (0.500 - 0.667): Smartphone rotates forward & invitation illuminates
        const s2PhoneAlive = smoothstep(smoothReveal, 0.50, 0.667);
        // Scene 05 (0.667 - 0.833): Four supporting event cards fan out
        const s2CardsOut = smoothstep(smoothReveal, 0.667, 0.833);
        // Scene 06 (0.833 - 1.000): Camera pulls back into FREE grand composition
        const s2Pullback = smoothstep(smoothReveal, 0.833, 1.0);

        // Stage positioning: right side on desktop, centered upper on mobile
        const stageX = mobile ? 0 : lerp(1.55, 1.35, s2Pullback);
        const stageY = mobile ? 0.15 : lerp(-0.08, -0.35, s2PhoneRise);
        stageGroup.position.set(stageX, stageY, 0);
        const baseScale = mobile ? 0.66 : 0.96;
        stageGroup.scale.setScalar(baseScale);

        // Camera choreography (Screen 01 dolly-in -> Screen 02 approach -> tilt -> orbit -> pullback)
        const camZBase = lerp(8.8, 7.35, s1Awaken);
        const camZ =
          camZBase -
          s1FlapCrack * 0.25 +
          s1Settle * 0.25 -
          s2Cont * 0.6 +
          s2PhoneRise * 0.45 +
          s2Pullback * 1.35;
        const camX =
          (s1Moment * (1 - s1Settle) * 0.35) +
          Math.sin(s2PhoneAlive * Math.PI) * 0.28 +
          smoothPointerX * 0.22;
        const camY =
          lerp(0.25, 0.12, s1Awaken) +
          s2Open * 0.32 +
          s2PhoneRise * 0.22 -
          smoothPointerY * 0.14;
        camera.position.set(camX, camY, mobile ? camZ + 1.3 : camZ);
        camera.lookAt(stageX * 0.52, stageY + s2PhoneRise * 0.35, 0);

        // Envelope transforms (drops slightly to cradle smartphone beneath it)
        envelopeGroup.position.set(0, idleBob - s2PhoneRise * 0.95, 0);
        envelopeGroup.rotation.set(
          -0.16 + s2Open * 0.18 + smoothPointerY * 0.06,
          -0.22 + (s1Moment * 0.14) - (s1Settle * 0.05) + idleSway + smoothPointerX * 0.1,
          -0.14 + s2Open * 0.08,
        );

        // Flap hinge rotation (0 closed -> -0.34 slightly ajar in Screen 01 -> -2.58 wide open in Screen 02)
        const crackAngle = -0.34 * s1FlapCrack;
        const openAngle = -2.55 * s2Open;
        flapPivot.rotation.x = lerp(crackAngle, openAngle, s2Open);

        // Wax seal soft glow in Screen 01 (4-6s) & gentle detach when opening
        sealDiskMat.emissiveIntensity = 0.08 + s1FlapCrack * 0.32 + s2Cont * 0.25;
        sealOuterMat.emissiveIntensity = 0.06 + s1FlapCrack * 0.24;
        waxSealGroup.position.y = -envH * 0.54 - s2Open * 0.18;
        waxSealGroup.position.z = 0.135 + s2Open * 0.06;

        // Interior champagne-gold volumetric light beam
        interiorPointLight.intensity = 0.2 + s1FlapCrack * 1.4 + s2Cont * 1.8 + s2Open * 2.6;
        interiorBeamMat.opacity = Math.min(0.72, s1FlapCrack * 0.18 + s2Cont * 0.22 + s2Open * 0.45);
        interiorBeamMesh.scale.set(1 + s2Open * 0.35, 0.8 + s2Open * 0.55, 1);

        // Key spotlight & Aura+ violet pulse
        keyLight.intensity = lerp(0.55, 2.55, s1Awaken);
        backHaloMat.opacity = 0.08 + s1Settle * 0.22 + s2Pullback * 0.14;
        auraHaloMat.opacity = 0.12 * s1Moment + 0.16 * s2PhoneRise;
        auraVioletLight.intensity = 0.35 + 1.15 * s1Moment + 0.8 * s2CardsOut;

        // Golden & violet energy ribbons
        ribbonMatGold.opacity = 0.28 * s1Moment + 0.32 * s2Open;
        ribbonMatViolet.opacity = 0.18 * s1Moment + 0.24 * s2CardsOut;
        ribbonMeshGold.rotation.z = idleSway * 1.8;
        ribbonMeshViolet.rotation.y = -idleSway * 2.1;

        // Smartphone vertical emergence (hidden until Screen 02 Scene 03!)
        if (s2PhoneRise > 0.01) {
          phoneGroup.visible = true;
          phoneGroup.position.set(
            0,
            lerp(-0.92, 0.56, s2PhoneRise) + idleBob * 0.75,
            lerp(-0.04, 0.26, s2PhoneRise),
          );
          phoneGroup.rotation.set(
            lerp(0.18, -0.04, s2PhoneAlive) + smoothPointerY * 0.05,
            lerp(-0.32, -0.08, s2PhoneAlive) + smoothPointerX * 0.08,
            lerp(-0.08, 0.02, s2PhoneAlive),
          );
          const phoneScale = lerp(0.76, 1.0, s2PhoneRise);
          phoneGroup.scale.setScalar(phoneScale);
          screenMat.emissiveIntensity = lerp(0.08, 0.92, s2PhoneAlive);
          phoneEdgeHaloMat.opacity = 0.36 * s2PhoneRise * (0.7 + 0.3 * s2PhoneAlive);
        } else {
          phoneGroup.visible = false;
        }

        // Four supporting event cards fan out around central smartphone
        for (let i = 0; i < cardMeshes.length; i++) {
          const item = cardMeshes[i];
          const staggered = smoothstep(s2CardsOut, i * 0.12, Math.min(1, 0.55 + i * 0.12));
          if (staggered > 0.01) {
            item.mesh.visible = true;
            item.mesh.position.set(
              lerp(0, item.targetPos.x, staggered),
              lerp(0.35, item.targetPos.y, staggered) +
                (reducedMotionRef.current ? 0 : Math.sin(elapsedSec * 1.1 + i * 1.3) * 0.06),
              lerp(-0.4, item.targetPos.z, staggered),
            );
            item.mesh.rotation.set(
              item.targetRot.x * staggered,
              item.targetRot.y * staggered + idleSway * 0.6,
              item.targetRot.z * staggered,
            );
            item.mesh.scale.setScalar(lerp(0.55, 1.0, staggered));
            item.frontMat.opacity = staggered * 0.96;
          } else {
            item.mesh.visible = false;
          }
        }

        // Gentle atmospheric gold dust drift
        if (!reducedMotionRef.current) {
          const posAttr = particleGeo.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < particleCount; i++) {
            const y = posAttr.getY(i) + dt * 0.09;
            posAttr.setY(i, y > 3.25 ? -3.25 : y);
            const x = posAttr.getX(i) + Math.sin(elapsedSec * 0.4 + pPhases[i]) * dt * 0.03;
            posAttr.setX(i, x);
          }
          posAttr.needsUpdate = true;
        }

        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(renderFrame);
      } else {
        frameId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
      resizeObs.disconnect();
      visObs.disconnect();

      // Dispose all Three.js geometries, materials, textures, and environment
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material.dispose();
          }
        }
      });
      particleGeo.dispose();
      particleMat.dispose();
      goldColorMap.dispose();
      goldBumpMap.dispose();
      waxSealTex.dispose();
      softGlowTex.dispose();
      phoneScreenTex.dispose();
      cardMeshes.forEach((c) => c.tex.dispose());
      envTarget.dispose();
      renderer.dispose();
      if (canvas.parentElement === mount) {
        mount.removeChild(canvas);
      }
    };
  }, []);

  if (webglFailed) {
    // Graceful luxury static fallback if WebGL is unavailable or context is lost
    return (
      <div className="relative h-full w-full overflow-hidden bg-[#050507]">
        <img
          src={REFERENCE_MEDIA.screen01Hero}
          alt="STARVNT INVITE metallic champagne-gold invitation envelope with wax seal"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-right opacity-90"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#050507] via-[#050507]/70 to-transparent" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden"
      data-active-category={activeCategoryKey}
    />
  );
};
