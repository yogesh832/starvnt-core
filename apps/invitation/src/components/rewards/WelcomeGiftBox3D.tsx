import { useEffect, useRef, useState } from 'react';
import { Gift, Sparkles } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface WelcomeGiftBox3DProps {
  revealed: boolean;
  onReveal: (renderer: '3d' | '2d') => void;
  idleHeadline: string;
  tapLabel: string;
  revealedHeadline: string;
}

function createGoldenCouponTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 290;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Metallic champagne gold gradient base
  const grad = ctx.createLinearGradient(0, 0, 512, 290);
  grad.addColorStop(0, '#A9832C');
  grad.addColorStop(0.35, '#F3DFAA');
  grad.addColorStop(0.65, '#D4AF37');
  grad.addColorStop(1, '#8E6B1E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 290);

  // Inner dark velvet card inlay
  ctx.fillStyle = '#0D0B12';
  ctx.fillRect(18, 18, 476, 254);

  // Double gold hairline border
  ctx.strokeStyle = '#E7CA85';
  ctx.lineWidth = 3;
  ctx.strokeRect(26, 26, 460, 238);

  // Royal crimson ribbon strip
  ctx.fillStyle = '#8D101B';
  ctx.fillRect(26, 126, 460, 44);
  ctx.strokeStyle = '#E7CA85';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(26, 126);
  ctx.lineTo(486, 126);
  ctx.moveTo(26, 170);
  ctx.lineTo(486, 170);
  ctx.stroke();

  // Crisp gold typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#E7CA85';
  ctx.font = '600 18px system-ui, sans-serif';
  ctx.fillText('STARVNT EXCLUSIVE', 256, 72);

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 40px Georgia, serif';
  ctx.fillText('UP TO 100% OFF', 256, 114);

  ctx.fillStyle = '#FAF6EE';
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillText('LUCKY COUPON OFFER', 256, 155);

  ctx.fillStyle = '#D6CFC3';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillText('MADHYAMGRAM OFFICE VERIFICATION', 256, 212);

  ctx.fillStyle = '#C6A64F';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('TERMS & CONDITIONS APPLY', 256, 240);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererInfo = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    return (
      rendererInfo.includes('swiftshader') ||
      rendererInfo.includes('llvmpipe') ||
      rendererInfo.includes('software')
    );
  } catch {
    return false;
  }
}

/**
 * Screens 03–04 — Interactive Three.js Royal Velvet & Champagne-Gold Gift Box
 * - Multi-part composite 3D geometry: black marble pedestal, velvet box with recessed gold interior,
 *   beveled gold corner pilasters, royal red silk ribbons + sculpted bow, embossed STARVNT seal,
 *   and rising metallic gold foil Lucky Coupon with procedural canvas texture.
 * - RoomEnvironment PMREM for realistic champagne-gold specular reflections.
 * - Three.js 0.187 safe (`THREE.PCFShadowMap`, `ACESFilmicToneMapping`, `THREE.MathUtils.damp`).
 * - Software-GL pacing (`afterDraw`), reduced-motion support, instant reveal, and graceful 2D fallback.
 * - Purely visual presentation (never randomly assigns prizes in client code).
 */
export function WelcomeGiftBox3D({
  revealed,
  onReveal,
  idleHeadline,
  tapLabel,
  revealedHeadline,
}: WelcomeGiftBox3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const revealedRef = useRef(revealed);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [fallback2D, setFallback2D] = useState(false);

  useEffect(() => {
    revealedRef.current = revealed;
  }, [revealed]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setFallback2D(true);
      return;
    }

    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback2D(true);
      return;
    }

    const gl = renderer.getContext();
    const isSoftwareGl = gl ? detectSoftwareWebGL(gl) : false;

    const width = container.clientWidth || 420;
    const height = container.clientHeight || 360;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0, 2.25, 6.25);
    camera.lookAt(0, 0.35, 0);

    // Three-point luxury lighting + cool hemisphere fill + warm inner unboxing glow
    const hemi = new THREE.HemisphereLight('#E7CA85', '#171525', 0.55);
    scene.add(hemi);

    const keyLight = new THREE.SpotLight('#F3DFAA', 52, 24, Math.PI / 4, 0.58, 1.35);
    keyLight.position.set(3.4, 6.6, 4.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0002;
    }
    scene.add(keyLight);

    const auraRim = new THREE.PointLight('#7251B5', 10, 14);
    auraRim.position.set(-4.2, 2.6, -2.6);
    scene.add(auraRim);

    const innerGlow = new THREE.PointLight('#F5C86A', 0.5, 9);
    innerGlow.position.set(0, 0.55, 0);
    scene.add(innerGlow);

    // Root floating assembly
    const root = new THREE.Group();
    scene.add(root);

    // Materials (PBR with RoomEnvironment reflections)
    const marbleMat = new THREE.MeshStandardMaterial({
      color: '#0D0D14',
      metalness: 0.32,
      roughness: 0.2,
    });
    const velvetMat = new THREE.MeshStandardMaterial({
      color: '#0B0A10',
      metalness: 0.12,
      roughness: 0.86,
    });
    const innerGoldSilkMat = new THREE.MeshStandardMaterial({
      color: '#B68E35',
      metalness: 0.72,
      roughness: 0.34,
      emissive: '#3D2A07',
      emissiveIntensity: 0.3,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#DFBE6B',
      metalness: 0.92,
      roughness: 0.18,
      emissive: '#47340D',
      emissiveIntensity: 0.22,
    });
    const redRibbonMat = new THREE.MeshStandardMaterial({
      color: '#8D101B',
      metalness: 0.28,
      roughness: 0.36,
      emissive: '#2B0408',
      emissiveIntensity: 0.2,
    });

    const couponTexture = createGoldenCouponTexture();
    const couponFrontMat = new THREE.MeshStandardMaterial({
      color: '#F3DFAA',
      map: couponTexture ?? undefined,
      metalness: 0.55,
      roughness: 0.24,
      emissive: '#594112',
      emissiveIntensity: 0.28,
    });
    const couponEdgeMat = new THREE.MeshStandardMaterial({
      color: '#E7CA85',
      metalness: 0.9,
      roughness: 0.18,
    });

    // Black Marble Floating Pedestal + Brass Collar + Gold Rim
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.3, 0.26, 48), marbleMat);
    plinth.position.y = -0.96;
    plinth.receiveShadow = !isSoftwareGl;
    root.add(plinth);

    const plinthRing = new THREE.Mesh(new THREE.TorusGeometry(2.09, 0.032, 16, 64), goldMat);
    plinthRing.rotation.x = Math.PI / 2;
    plinthRing.position.y = -0.83;
    root.add(plinthRing);

    const plinthSubRing = new THREE.Mesh(new THREE.TorusGeometry(2.28, 0.022, 12, 64), goldMat);
    plinthSubRing.rotation.x = Math.PI / 2;
    plinthSubRing.position.y = -1.08;
    root.add(plinthSubRing);

    // Gift Box Base Body + Recessed Gold Interior Well
    const boxBody = new THREE.Mesh(new THREE.BoxGeometry(2.12, 1.34, 2.12), velvetMat);
    boxBody.position.y = -0.15;
    boxBody.castShadow = !isSoftwareGl;
    boxBody.receiveShadow = !isSoftwareGl;
    root.add(boxBody);

    const innerCavity = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.06, 1.88), innerGoldSilkMat);
    innerCavity.position.y = 0.5;
    root.add(innerCavity);

    // Metallic Gold Corner Pilasters + Top & Bottom Beveled Trim
    const trimGeo = new THREE.BoxGeometry(2.18, 0.075, 2.18);
    const trimBottom = new THREE.Mesh(trimGeo, goldMat);
    trimBottom.position.y = -0.78;
    root.add(trimBottom);

    const trimTop = new THREE.Mesh(trimGeo, goldMat);
    trimTop.position.y = 0.5;
    root.add(trimTop);

    const cornerGeo = new THREE.BoxGeometry(0.08, 1.36, 0.08);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(cornerGeo, goldMat);
        corner.position.set(sx * 1.05, -0.15, sz * 1.05);
        root.add(corner);
      }
    }

    // Royal Red Silk Ribbons wrapping base
    const ribX = new THREE.Mesh(new THREE.BoxGeometry(2.21, 1.37, 0.34), redRibbonMat);
    ribX.position.y = -0.15;
    root.add(ribX);

    const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.37, 2.21), redRibbonMat);
    ribZ.position.y = -0.15;
    root.add(ribZ);

    // Embossed Multi-Part Golden STARVNT Seal on front face
    const sealOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.07, 36), goldMat);
    sealOuter.rotation.x = Math.PI / 2;
    sealOuter.position.set(0, -0.05, 1.11);
    root.add(sealOuter);

    const sealRing = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 12, 32), redRibbonMat);
    sealRing.position.set(0, -0.05, 1.15);
    root.add(sealRing);

    const sealStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    sealStar.scale.set(1, 1, 0.35);
    sealStar.position.set(0, -0.05, 1.155);
    root.add(sealStar);

    // Hinged Lid Pivot (hinged cleanly at back edge z = -1.09, y = 0.55)
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.55, -1.09);
    root.add(lidPivot);

    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.36, 2.28), velvetMat);
    lid.position.set(0, 0.18, 1.09);
    lid.castShadow = !isSoftwareGl;
    lidPivot.add(lid);

    const lidGoldRim = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.06, 2.32), goldMat);
    lidGoldRim.position.set(0, 0.03, 1.09);
    lidPivot.add(lidGoldRim);

    const lidRibX = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.39, 0.34), redRibbonMat);
    lidRibX.position.set(0, 0.18, 1.09);
    lidPivot.add(lidRibX);

    const lidRibZ = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.39, 2.34), redRibbonMat);
    lidRibZ.position.set(0, 0.18, 1.09);
    lidPivot.add(lidRibZ);

    // Sculpted 4-Loop Luxury Silk Bow on top of lid
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.44, 1.09);
    const loopGeo = new THREE.TorusGeometry(0.27, 0.072, 14, 28);
    const loopConfigs: Array<[number, number, number, number, number, number]> = [
      [-0.22, 0.1, 0.04, 0.42, 0.32, 0.5],
      [0.22, 0.1, 0.04, 0.42, -0.32, -0.5],
      [-0.14, 0.08, -0.18, -0.35, 0.85, 0.35],
      [0.14, 0.08, -0.18, -0.35, -0.85, -0.35],
    ];
    for (const [px, py, pz, rx, ry, rz] of loopConfigs) {
      const loop = new THREE.Mesh(loopGeo, redRibbonMat);
      loop.position.set(px, py, pz);
      loop.rotation.set(rx, ry, rz);
      bowGroup.add(loop);
    }
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), goldMat);
    knot.position.y = 0.05;
    bowGroup.add(knot);
    lidPivot.add(bowGroup);

    // Rising Metallic Golden Lucky Coupon Ticket with Crisp Typography Texture
    const couponGroup = new THREE.Group();
    couponGroup.position.set(0, 0.04, 0);
    const couponMaterials = [
      couponEdgeMat,
      couponEdgeMat,
      couponEdgeMat,
      couponEdgeMat,
      couponFrontMat,
      couponFrontMat,
    ];
    const couponMesh = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.96, 0.055), couponMaterials);
    couponGroup.add(couponMesh);
    couponGroup.scale.set(0.7, 0.7, 0.7);
    root.add(couponGroup);

    // Subtle Atmospheric Golden Dust Motes
    const particleCount = isSoftwareGl ? 28 : 64;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 6.4;
      positions[i * 3 + 1] = Math.random() * 4.0 - 0.8;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 4.4;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: '#E7CA85',
      size: 0.052,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    let animProgress = revealedRef.current ? 1 : 0;
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    const scheduleNext = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        timerId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(animate);
        }, 50);
      } else {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      const target = revealedRef.current ? 1 : 0;
      animProgress = THREE.MathUtils.damp(animProgress, target, 4.2, dt);

      // Stately levitation + gentle pointer-responsive tilt
      root.position.y = Math.sin(elapsed * 1.35) * 0.07;
      const targetRotY = revealedRef.current
        ? Math.sin(elapsed * 0.6) * 0.22 + pointerRef.current.x * 0.22
        : elapsed * 0.32 + pointerRef.current.x * 0.25;
      root.rotation.y = revealedRef.current
        ? THREE.MathUtils.damp(root.rotation.y, targetRotY, 4.0, dt)
        : targetRotY;
      root.rotation.x = THREE.MathUtils.damp(root.rotation.x, pointerRef.current.y * 0.1, 4.0, dt);

      // Lid tilts smoothly back (~108 degrees) revealing glowing interior
      lidPivot.rotation.x = -animProgress * 1.88;
      bowGroup.scale.setScalar(1 - animProgress * 0.14);

      // Warm golden light intensifies smoothly during reveal
      innerGlow.intensity = 0.6 + animProgress * 18;

      // Golden Lucky Coupon rises gracefully above the velvet box
      couponGroup.position.y =
        0.04 + animProgress * 1.44 + Math.sin(elapsed * 2.0) * 0.035 * animProgress;
      couponGroup.rotation.y = animProgress * Math.sin(elapsed * 1.1) * 0.24;
      const cScale = 0.7 + animProgress * 0.46;
      couponGroup.scale.set(cScale, cScale, cScale);

      // Subtle cinematic camera dolly-in on open
      camera.position.z = THREE.MathUtils.damp(camera.position.z, 6.25 - animProgress * 0.72, 3.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, 2.25 + animProgress * 0.32, 3.8, dt);
      camera.lookAt(0, 0.35 + animProgress * 0.55, 0);

      particles.rotation.y = elapsed * 0.07;
      renderer!.render(scene, camera);
      scheduleNext();
    };

    animate();

    const handleResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 420;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('resize', handleResize);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });
      couponTexture?.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      renderer?.dispose();
      if (container) container.innerHTML = '';
    };
  }, []);

  return (
    <div className="relative rounded-2xl border border-[#C6A64F]/35 bg-gradient-to-b from-[#0E0D15] via-[#09080E] to-[#050507] p-5 sm:p-7 overflow-hidden">
      {/* Subtle golden volumetric spotlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,rgba(231,202,133,0.22),transparent_70%)]"
      />

      <div className="relative z-10 flex flex-col items-center text-center">
        <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#E7CA85]">
          {revealed ? revealedHeadline : idleHeadline}
        </p>

        {!fallback2D ? (
          <div
            ref={mountRef}
            onClick={() => onReveal('3d')}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
              const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
              pointerRef.current = { x: nx, y: ny };
            }}
            onPointerLeave={() => {
              pointerRef.current = { x: 0, y: 0 };
            }}
            role="button"
            tabIndex={0}
            aria-label={revealed ? revealedHeadline : tapLabel}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onReveal('3d');
              }
            }}
            className="mt-2 h-[300px] sm:h-[360px] w-full max-w-[540px] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C6A64F]/70 rounded-xl"
          />
        ) : (
          /* Reduced-motion / 2D Luxury Fallback */
          <div className="my-6 flex flex-col items-center justify-center w-full max-w-md rounded-2xl border border-[#C6A64F]/45 bg-[#0C0B12] p-8 shadow-2xl">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#C6A64F]/60 bg-gradient-to-br from-[#4E1122] to-[#120A10] text-[#E7CA85] shadow-lg">
              {revealed ? <Sparkles className="h-9 w-9" /> : <Gift className="h-9 w-9" />}
            </div>
            <div className="mt-4 font-display text-2xl font-semibold text-[#FAF6EE]">
              {revealed ? 'STARVNT EXCLUSIVE LUCKY COUPON' : 'STARVNT Royal Velvet Gift Box'}
            </div>
            <p className="mt-1.5 text-xs text-[#CFC7B9]">
              {revealed
                ? 'Explore your eligible offers below and choose or apply your Lucky Coupon for Madhyamgram office verification.'
                : 'Tap below to open your Welcome Rewards presentation.'}
            </p>
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
          {!revealed ? (
            <button
              type="button"
              onClick={() => onReveal(fallback2D ? '2d' : '3d')}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#C6A64F] via-[#E7CA85] to-[#C6A64F] px-7 py-3 text-sm font-semibold tracking-wide text-[#050507] hover:brightness-110 transition cursor-pointer shadow-lg shadow-[#C6A64F]/20"
            >
              <Gift className="h-4 w-4" />
              <span>{tapLabel}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs font-medium text-[#E7CA85]">
              <Sparkles className="h-4 w-4" />
              <span>Royal Reveal Complete · Choose or Apply Your Lucky Coupon Below</span>
            </span>
          )}
        </div>

        <p className="mt-3 text-[11px] text-[#9A9286] max-w-lg">
          Opening the gift box reveals the STARVNT Welcome Rewards showcase. Official coupon issuance and Madhyamgram office scratch-card reward activation occur exclusively through verified backend &amp; staff approval.
        </p>
      </div>
    </div>
  );
}
