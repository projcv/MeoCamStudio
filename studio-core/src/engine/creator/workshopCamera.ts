import * as THREE from 'three';
import {
  WORKSHOP,
  WORKSHOP_CAMERA_PRESETS,
  type WorkshopPresetId,
} from '../../tokens/workshop';
import type { ObstacleAABB } from '../interaction/nav';

export interface WorkshopCameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
  fovDeg: number;
  fitDistance: number;
  yawDeg: number;
  pitchDeg: number;
  fullBbox: THREE.Box3;
  targetBbox: THREE.Box3;
}

export interface WorkshopCameraInput {
  actorRoot: THREE.Object3D;
  /** Optional body root excluding ground blob shadow for exact character bbox */
  boundsRoot?: THREE.Object3D;
  presetId: WorkshopPresetId;
  aspect: number;
  orbitYawOffsetDeg?: number;
  orbitPitchOffsetDeg?: number;
  dollyMultiplier?: number;
  /** Optional room inner bounds + furniture obstacles in context mode */
  contextBounds?: {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    minZ: number;
    maxZ: number;
    obstacles: readonly ObstacleAABB[];
  };
}

export interface ProjectedBoundsMetrics {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  widthFrac: number;
  heightFrac: number;
  minMarginFrac: number;
  withinMargin: boolean;
}

/**
 * Computes exact world-space bounding box of a character rig (excluding flat ground blob shadow).
 */
export function computeCharacterWorldBox(
  actorRoot: THREE.Object3D,
  boundsRoot?: THREE.Object3D
): THREE.Box3 {
  actorRoot.updateMatrixWorld(true);
  const target = boundsRoot ?? actorRoot;
  const box = new THREE.Box3();
  const meshBox = new THREE.Box3();

  target.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.visible) {
      if (
        obj.name.includes('blob_shadow') ||
        obj.name.includes('ground_shadow') ||
        obj.name.endsWith('_hull') ||
        obj.name.endsWith('_outline')
      ) {
        return;
      }
      // Exclude props set down on the floor beside the character so put-down actions don't jitter camera auto-fit
      let ancestor = obj.parent;
      while (ancestor && ancestor !== target) {
        if (ancestor.name === 'ground_placed_props_group') return;
        ancestor = ancestor.parent;
      }
      meshBox.setFromObject(obj);
      if (!meshBox.isEmpty()) {
        box.union(meshBox);
      }
    }
  });

  if (box.isEmpty()) {
    box.set(new THREE.Vector3(-0.4, 0, -0.35), new THREE.Vector3(0.4, 2.04, 0.35));
  }
  return box;
}

/**
 * Computes exact auto-fit camera framing for a character and workshop preset (Section B2).
 */
export function computeWorkshopCameraPose(input: WorkshopCameraInput): WorkshopCameraPose {
  const preset = WORKSHOP_CAMERA_PRESETS[input.presetId];
  const fullBbox = computeCharacterWorldBox(input.actorRoot, input.boundsRoot);

  const fullSize = fullBbox.getSize(new THREE.Vector3());
  const fullCenter = fullBbox.getCenter(new THREE.Vector3());

  const [yMinFrac, yMaxFrac] = preset.verticalSlice;
  const subMinY = fullBbox.min.y + fullSize.y * yMinFrac;
  const subMaxY = fullBbox.min.y + fullSize.y * yMaxFrac;

  const widthScale = input.presetId === 'face' ? 0.68 : input.presetId === 'hands' ? 0.85 : 1.0;
  const halfW = Math.max(0.22, fullSize.x * 0.5 * widthScale);
  const halfD = Math.max(0.22, fullSize.z * 0.5 * widthScale);

  const targetBbox = new THREE.Box3(
    new THREE.Vector3(
      fullCenter.x - halfW + fullSize.x * preset.focusBias[0],
      subMinY,
      fullCenter.z - halfD + fullSize.z * preset.focusBias[1]
    ),
    new THREE.Vector3(
      fullCenter.x + halfW + fullSize.x * preset.focusBias[0],
      subMaxY,
      fullCenter.z + halfD + fullSize.z * preset.focusBias[1]
    )
  );

  const target = targetBbox.getCenter(new THREE.Vector3());
  const subSize = targetBbox.getSize(new THREE.Vector3());

  const yawDeg = preset.yawDeg + (input.orbitYawOffsetDeg ?? 0);
  const rawPitchDeg = preset.pitchDeg + (input.orbitPitchOffsetDeg ?? 0);
  const pitchDeg = THREE.MathUtils.clamp(
    rawPitchDeg,
    WORKSHOP.camera.pitchClampDeg[0],
    WORKSHOP.camera.pitchClampDeg[1]
  );

  const yawRad = THREE.MathUtils.degToRad(yawDeg);
  const pitchRad = THREE.MathUtils.degToRad(pitchDeg);

  const fovDeg = WORKSHOP.camera.fovDeg;
  const fovVRad = THREE.MathUtils.degToRad(fovDeg);
  const safeAspect = Math.max(0.45, Math.min(3.0, input.aspect));
  const tanHalfV = Math.tan(fovVRad / 2);
  const tanHalfH = tanHalfV * safeAspect;

  const margin = WORKSHOP.fit.margin;
  const maxSafeFill = 1 - margin * 2 - 0.008; // slight guard against floating-point edge
  const fillV = Math.min(maxSafeFill, preset.targetFillFrac);

  // Camera view basis (viewDir points from target -> camera)
  const viewDir = new THREE.Vector3(
    Math.sin(yawRad) * Math.cos(pitchRad),
    Math.sin(pitchRad),
    Math.cos(yawRad) * Math.cos(pitchRad)
  ).normalize();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const camRight = new THREE.Vector3().crossVectors(worldUp, viewDir).normalize();
  const camUp = new THREE.Vector3().crossVectors(viewDir, camRight).normalize();

  // Exact analytical perspective fit across all 8 corners of targetBbox
  const corners = [
    new THREE.Vector3(targetBbox.min.x, targetBbox.min.y, targetBbox.min.z),
    new THREE.Vector3(targetBbox.min.x, targetBbox.min.y, targetBbox.max.z),
    new THREE.Vector3(targetBbox.min.x, targetBbox.max.y, targetBbox.min.z),
    new THREE.Vector3(targetBbox.min.x, targetBbox.max.y, targetBbox.max.z),
    new THREE.Vector3(targetBbox.max.x, targetBbox.min.y, targetBbox.min.z),
    new THREE.Vector3(targetBbox.max.x, targetBbox.min.y, targetBbox.max.z),
    new THREE.Vector3(targetBbox.max.x, targetBbox.max.y, targetBbox.min.z),
    new THREE.Vector3(targetBbox.max.x, targetBbox.max.y, targetBbox.max.z),
  ];

  let fitDistance = 0.85;
  const rel = new THREE.Vector3();
  for (const corner of corners) {
    rel.subVectors(corner, target);
    const cx = Math.abs(rel.dot(camRight));
    const cy = Math.abs(rel.dot(camUp));
    const cz = rel.dot(viewDir); // positive when corner is closer to camera
    const reqV = cz + cy / (tanHalfV * fillV);
    const reqH = cz + cx / (tanHalfH * maxSafeFill);
    fitDistance = Math.max(fitDistance, reqV, reqH);
  }

  const dolly = THREE.MathUtils.clamp(
    input.dollyMultiplier ?? 1.0,
    WORKSHOP.camera.dollyScaleRange[0],
    WORKSHOP.camera.dollyScaleRange[1]
  );
  const finalDist = fitDistance * dolly;

  const position = target.clone().addScaledVector(viewDir, finalDist);
  let effectiveFovDeg: number = fovDeg;

  if (input.contextBounds) {
    clampCameraInsideContext(position, target, input.contextBounds);
    const clampedDist = position.distanceTo(target);
    if (clampedDist < finalDist - 0.02 && clampedDist > 0.35) {
      // Exact 8-corner FOV compensation so character stays within >= 8% margin from clamped wall position
      const actualViewDir = position.clone().sub(target).normalize();
      const actualRight = new THREE.Vector3().crossVectors(worldUp, actualViewDir).normalize();
      const actualUp = new THREE.Vector3().crossVectors(actualViewDir, actualRight).normalize();
      let reqTanHalfV = tanHalfV;
      for (const corner of corners) {
        rel.subVectors(corner, target);
        const cx = Math.abs(rel.dot(actualRight));
        const cy = Math.abs(rel.dot(actualUp));
        const cz = rel.dot(actualViewDir);
        const depth = Math.max(0.25, clampedDist - cz);
        reqTanHalfV = Math.max(
          reqTanHalfV,
          cy / (depth * fillV * 0.94),
          cx / (depth * safeAspect * maxSafeFill)
        );
      }
      const compensatedFov = THREE.MathUtils.radToDeg(2 * Math.atan(reqTanHalfV));
      effectiveFovDeg = THREE.MathUtils.clamp(compensatedFov, fovDeg, 82);
    }
  }

  return {
    position,
    target,
    fovDeg: effectiveFovDeg,
    fitDistance,
    yawDeg,
    pitchDeg,
    fullBbox,
    targetBbox,
  };
}

/**
 * Keeps camera cleanly inside solid context room walls (left, right, back, floor, ceiling)
 * while allowing pullback through the hidden 4th wall (+Z) and lifting above furniture obstacles.
 */
export function clampCameraInsideContext(
  camPos: THREE.Vector3,
  target: THREE.Vector3,
  bounds: NonNullable<WorkshopCameraInput['contextBounds']>
): void {
  const pad = WORKSHOP.camera.minClearanceFromObstacle;

  // 1. Clamp inside solid walls (left, right, floor, ceiling, back). +Z is wall_4th (hidden in context mode).
  camPos.x = THREE.MathUtils.clamp(camPos.x, bounds.minX + pad, bounds.maxX - pad);
  camPos.y = THREE.MathUtils.clamp(camPos.y, bounds.minY + pad, bounds.maxY - pad);
  camPos.z = Math.max(camPos.z, bounds.minZ + pad);

  // 2. Push outside furniture obstacles if camera landed inside one
  for (const ob of bounds.obstacles) {
    if (
      camPos.x >= ob.minX - pad &&
      camPos.x <= ob.maxX + pad &&
      camPos.z >= ob.minZ - pad &&
      camPos.z <= ob.maxZ + pad &&
      camPos.y <= 1.65
    ) {
      const dir = camPos.clone().sub(target);
      const len = dir.length();
      if (len > 0.6) {
        camPos.y = Math.min(bounds.maxY - pad, Math.max(camPos.y, 1.55));
      }
    }
  }
}

/**
 * Deterministic fixed-frame interpolation between two workshop camera poses (zero wall-clock time).
 */
export function interpolateWorkshopCameraPose(
  from: WorkshopCameraPose,
  to: WorkshopCameraPose,
  frameStep: number,
  totalFrames: number = WORKSHOP.camera.transitionFrames
): { position: THREE.Vector3; target: THREE.Vector3; fovDeg: number } {
  const tRaw = totalFrames <= 0 ? 1 : THREE.MathUtils.clamp(frameStep / totalFrames, 0, 1);
  const t = tRaw < 0.5 ? 4 * tRaw * tRaw * tRaw : 1 - Math.pow(-2 * tRaw + 2, 3) / 2;
  return {
    position: from.position.clone().lerp(to.position, t),
    target: from.target.clone().lerp(to.target, t),
    fovDeg: THREE.MathUtils.lerp(from.fovDeg, to.fovDeg, t),
  };
}

/**
 * Applies a WorkshopCameraPose directly to a PerspectiveCamera.
 */
export function applyWorkshopCamera(
  camera: THREE.PerspectiveCamera,
  pose: { position: THREE.Vector3; target: THREE.Vector3; fovDeg: number }
): void {
  camera.fov = pose.fovDeg;
  camera.position.copy(pose.position);
  camera.lookAt(pose.target);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld(true);
}

/**
 * Projects all 8 corners of a Box3 into viewport NDC [-1..1] to verify Gate G22 margins & fill ratios.
 */
export function projectBoxMetrics(
  box: THREE.Box3,
  camera: THREE.PerspectiveCamera,
  requiredMargin: number = WORKSHOP.fit.margin
): ProjectedBoundsMetrics {
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();

  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const c of corners) {
    c.project(camera);
    // Convert NDC [-1..1] to [0..1] viewport fraction
    const u = (c.x + 1) * 0.5;
    const v = (c.y + 1) * 0.5;
    minX = Math.min(minX, u);
    maxX = Math.max(maxX, u);
    minY = Math.min(minY, v);
    maxY = Math.max(maxY, v);
  }

  const widthFrac = Math.max(0, maxX - minX);
  const heightFrac = Math.max(0, maxY - minY);
  const minMarginFrac = Math.min(minX, 1 - maxX, minY, 1 - maxY);

  return {
    minX,
    maxX,
    minY,
    maxY,
    widthFrac,
    heightFrac,
    minMarginFrac,
    withinMargin: minMarginFrac >= requiredMargin - 0.005,
  };
}

/**
 * Checks whether a character bbox changed by more than `threshold` (default 5%) to trigger auto-Fit.
 */
export function hasCharacterBoundsShifted(
  prevBox: THREE.Box3 | null,
  nextBox: THREE.Box3,
  threshold: number = WORKSHOP.fit.autoFitDeltaThreshold
): boolean {
  if (!prevBox) return true;
  const pSize = prevBox.getSize(new THREE.Vector3());
  const nSize = nextBox.getSize(new THREE.Vector3());
  const dy = Math.abs(nSize.y - pSize.y) / Math.max(0.01, pSize.y);
  const dx = Math.abs(nSize.x - pSize.x) / Math.max(0.01, pSize.x);
  const dz = Math.abs(nSize.z - pSize.z) / Math.max(0.01, pSize.z);
  return Math.max(dx, dy, dz) > threshold;
}
