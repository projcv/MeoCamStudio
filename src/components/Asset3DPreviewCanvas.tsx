import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AssetAnimationState,
  AssetFacing,
  GraphicStyle,
  StudioAsset,
} from '../studio/assetLibrary';
import { animateAssetMesh3D, buildAssetMesh3D, type BuiltAsset3D } from '../studio/assetMesh3D';

interface Asset3DPreviewCanvasProps {
  asset: StudioAsset;
  animationState: AssetAnimationState;
  facing: AssetFacing;
  variantId?: string;
  styleOverride?: GraphicStyle;
  className?: string;
}

function isSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function Asset3DPreviewCanvas({
  asset,
  animationState,
  facing,
  variantId,
  styleOverride,
  className = 'w-full h-48',
}: Asset3DPreviewCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({ animationState, facing });
  stateRef.current = { animationState, facing };

  const meshRef = useRef<BuiltAsset3D | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const pivotRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef({ yaw: 0.62, pitch: 0.25, dragging: false, lastX: 0, lastY: 0, autoSpin: true });
  const fitRadiusRef = useRef(0.95);
  const fitCenterYRef = useRef(0.45);

  // Mount isolated Three.js preview renderer once
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const soft = isSoftwareGl();
    const renderer = new THREE.WebGLRenderer({
      antialias: !soft,
      alpha: true,
      powerPreference: 'default',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, soft ? 1 : 2));
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const hemi = new THREE.HemisphereLight('#f8fafc', '#475569', 0.95);
    scene.add(hemi);
    const key = new THREE.DirectionalLight('#fff6e8', 1.45);
    key.position.set(2.4, 3.8, 2.6);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#bae6fd', 0.55);
    rim.position.set(-2.5, 2.0, -2.2);
    scene.add(rim);

    // Subtle studio turntable pedestal disc
    const discGeo = new THREE.CylinderGeometry(0.95, 1.02, 0.035, 36);
    const discMat = new THREE.MeshStandardMaterial({
      color: '#2a3346',
      roughness: 0.72,
      metalness: 0.18,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.018;
    scene.add(disc);

    const ringGeo = new THREE.RingGeometry(0.92, 0.96, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#f59e0b',
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.002;
    scene.add(ring);

    const pivot = new THREE.Group();
    scene.add(pivot);
    pivotRef.current = pivot;

    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.05, 50);
    cameraRef.current = camera;

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    // Interactive orbit drag
    const dom = renderer.domElement;
    const onDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.autoSpin = false;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      dom.setPointerCapture(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.yaw -= dx * 0.012;
      orbitRef.current.pitch = THREE.MathUtils.clamp(orbitRef.current.pitch + dy * 0.008, 0.05, 1.05);
    };
    const onUp = (e: PointerEvent) => {
      orbitRef.current.dragging = false;
      if (dom.hasPointerCapture(e.pointerId)) dom.releasePointerCapture(e.pointerId);
    };
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let frame = 0;

    const tick = () => {
      if (disposed) return;
      frame += 1;

      const built = meshRef.current;
      if (built) {
        animateAssetMesh3D(built, stateRef.current.animationState, frame, 24, 1);
      }

      if (orbitRef.current.autoSpin && !orbitRef.current.dragging) {
        orbitRef.current.yaw += 0.011;
      }

      const facingBase =
        stateRef.current.facing === 'left'
          ? -Math.PI * 0.5
          : stateRef.current.facing === 'right'
            ? Math.PI * 0.5
            : stateRef.current.facing === 'back'
              ? Math.PI
              : 0;
      const angle = orbitRef.current.yaw + facingBase * 0.15;
      const pitch = orbitRef.current.pitch;
      const dist = Math.max(1.05, fitRadiusRef.current * 2.45);
      const cy = fitCenterYRef.current;

      camera.position.set(
        Math.sin(angle) * Math.cos(pitch) * dist,
        cy + Math.sin(pitch) * dist,
        Math.cos(angle) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, cy, 0);
      renderer.render(scene, camera);

      if (soft) {
        timerId = window.setTimeout(tick, 90);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      ro.disconnect();
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      if (meshRef.current) {
        pivot.remove(meshRef.current.root);
        meshRef.current.dispose();
        meshRef.current = null;
      }
      discGeo.dispose();
      discMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  // Rebuild 3D model when asset / variant / graphic style changes
  useEffect(() => {
    const pivot = pivotRef.current;
    if (!pivot) return;
    if (meshRef.current) {
      pivot.remove(meshRef.current.root);
      meshRef.current.dispose();
      meshRef.current = null;
    }

    const built = buildAssetMesh3D(asset, {
      styleOverride,
      variantId,
    });
    built.selectionRing.visible = false;
    pivot.add(built.root);
    meshRef.current = built;

    // Auto-fit camera distance & target height tightly to 3D body bounds
    built.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(built.parts.bodyGroup);
    if (box.isEmpty()) {
      box.setFromObject(built.root);
    }
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    fitRadiusRef.current = Math.max(0.32, sphere.radius * 1.15);
    fitCenterYRef.current = Math.max(0.16, sphere.center.y);
    orbitRef.current.yaw = 0.62;
    orbitRef.current.pitch = 0.25;
    orbitRef.current.autoSpin = true;
  }, [asset, variantId, styleOverride]);

  return (
    <div
      ref={hostRef}
      title="Kéo chuột để xoay xem mô hình 3D 360°"
      className={`relative rounded-lg border border-[var(--ui-border-strong)] bg-[var(--ui-stage-backdrop)] overflow-hidden cursor-grab active:cursor-grabbing ${className}`}
    />
  );
}
