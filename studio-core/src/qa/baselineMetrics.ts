/**
 * GĐ0 — AUTOMATED REAL-PATH QA METRICS & ID-MASK OCCLUSION ANALYZER
 *
 * Pure geometric, pixel-mask, kinematic, and text-layout diagnostics designed
 * to catch real viewer-visible defects (R3, R4, R5, R7, R8, R9, R13, R14, R18, R19, R22–R24)
 * without hardcoding episode/scene/actor/line IDs.
 */

import * as THREE from 'three';
import type { SceneSpecV3 } from '../scene/SceneSpec';
import type { ExplainerDiagram } from '../schemas';
import { drawExplainerDiagramOnCanvas } from '../../../src/studio/explainerDiagram';
import { rasterizeScene, type RasterResult } from '../world/rasterizer';
import {
  extractPropAffordanceSlots,
  isRealBedMeshKind,
  isRealSeatMeshKind,
  isRealSurfaceMeshKind,
} from '../world/affordances';

export type MetricStatus = 'PASS' | 'FAIL';

export interface MetricResult {
  readonly code: string;
  readonly diagnosisRef: string;
  readonly status: MetricStatus;
  readonly value: number;
  readonly threshold: string;
  readonly details: string;
}

export interface PropSurfaceAABB {
  readonly id: string;
  readonly meshKind: string;
  readonly category: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly isSeat: boolean;
  readonly isBed: boolean;
  readonly isSupportSurface: boolean;
  /** Exact seat slot centers & cushion heights from geometry affordances */
  readonly seatSlots?: readonly { readonly x: number; readonly z: number; readonly surfaceY: number }[];
  /** Exact mattress top surface Y from geometry affordances */
  readonly bedSurfaceY?: number;
  /** Exact tabletop/counter support Y from geometry affordances */
  readonly supportSurfaceY?: number;
}

/**
 * Extracts real-meter world AABBs and geometry-derived affordance surfaces from a V3 scene specification.
 */
export function extractScenePropAABBs(spec: SceneSpecV3): PropSurfaceAABB[] {
  const out: PropSurfaceAABB[] = [];
  for (const p of spec.props) {
    const [w, h, d] = p.dimsM;
    const rad = THREE.MathUtils.degToRad(p.yawDeg);
    const cos = Math.abs(Math.cos(rad));
    const sin = Math.abs(Math.sin(rad));
    const halfX = (w * cos + d * sin) * 0.5;
    const halfZ = (w * sin + d * cos) * 0.5;
    const slots = extractPropAffordanceSlots(p);
    const isBed = isRealBedMeshKind(p.meshKind);
    const isSeat = isRealSeatMeshKind(p.meshKind);
    const isSupportSurface = isRealSurfaceMeshKind(p.meshKind);
    const seatSlots = slots
      .filter((s) => s.type === 'seat')
      .map((s) => ({ x: s.pos[0], z: s.pos[2], surfaceY: s.supportSurfaceY }));
    const bedSlot = slots.find((s) => s.type === 'bed');
    const surfSlot = slots.find((s) => s.type === 'surface');

    out.push({
      id: p.id,
      meshKind: p.meshKind,
      category: p.category,
      minX: p.posM[0] - halfX,
      maxX: p.posM[0] + halfX,
      minY: p.posM[1],
      maxY: p.posM[1] + h,
      minZ: p.posM[2] - halfZ,
      maxZ: p.posM[2] + halfZ,
      isSeat,
      isBed,
      isSupportSurface,
      seatSlots: seatSlots.length > 0 ? seatSlots : undefined,
      bedSurfaceY: bedSlot?.supportSurfaceY,
      supportSurfaceY: surfSlot?.supportSurfaceY,
    });
  }
  return out;
}

/**
 * Tags every mesh inside an actor hierarchy with deterministic ID-mask prefix so
 * `rasterizeScene`'s `meshIdBuffer` yields exact per-pixel actor/face/body classification.
 */
export function tagActorMeshesForIdMask(actorRoot: THREE.Object3D, actorId: string): void {
  actorRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData.isOutline || obj.userData.isLightShaft) return;
    const raw = (obj.userData.__origName as string | undefined) ?? obj.name ?? 'part';
    obj.userData.__origName = raw;

    // Classify head/face vs torso/limbs by hierarchy ancestry or mesh name
    let isFace = false;
    let isHead = false;
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== actorRoot) {
      const n = (cur.name || '').toLowerCase();
      if (n.includes('face') || n.includes('eye') || n.includes('mouth') || n.includes('brow') || n.includes('nose')) {
        isFace = true;
      }
      if (n.includes('head')) {
        isHead = true;
      }
      cur = cur.parent;
    }
    const lowerRaw = raw.toLowerCase();
    if (lowerRaw.includes('face') || lowerRaw.includes('eye') || lowerRaw.includes('mouth') || lowerRaw.includes('head')) {
      isHead = true;
    }
    const part = isFace ? 'face' : isHead ? 'head' : 'body';
    obj.name = `__ent::actor::${actorId}::${part}::${raw}`;
    obj.userData.isSubject = true;
  });
}

export function tagSceneMeshesForIdMask(sceneRoot: THREE.Object3D): void {
  sceneRoot.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name.startsWith('__ent::')) return;
    const raw = (obj.userData.__origName as string | undefined) ?? obj.name ?? 'mesh';
    obj.userData.__origName = raw;
    const lower = raw.toLowerCase();
    const kind =
      lower.includes('wall') || lower.includes('floor') || lower.includes('ceiling') || lower.includes('roof')
        ? 'shell'
        : 'env';
    obj.name = `__ent::${kind}::scene::bg::${raw}`;
  });
}

export interface ActorIdMaskStats {
  readonly actorId: string;
  readonly totalPx: number;
  readonly areaPct: number;
  readonly minXFrac: number;
  readonly maxXFrac: number;
  readonly minYFrac: number;
  readonly maxYFrac: number;
  readonly edgeIntrusionFrac: number;
  readonly meanDepthM: number;
}

export interface IdMaskOcclusionAnalysis {
  readonly width: number;
  readonly height: number;
  readonly primaryActorId: string;
  readonly subjectHeightFrac: number;
  readonly subjectVisibleAreaPct: number;
  readonly headFaceTotalPx: number;
  readonly headFaceVisiblePx: number;
  readonly faceOcclusionPct: number;
  readonly faceOccludedByActorPct: number;
  readonly bodyOcclusionPct: number;
  readonly actors: Record<string, ActorIdMaskStats>;
  readonly foregroundMaxAreaPct: number;
  readonly foregroundMaxEdgeIntrusionFrac: number;
  readonly foregroundCloserThanPrimary: boolean;
  readonly fullRaster: RasterResult;
  readonly idMaskRgba: Uint8Array;
}

function parseEntityMeshName(name: string): {
  kind: string;
  id: string;
  part: string;
} {
  if (!name.startsWith('__ent::')) {
    return { kind: 'other', id: 'scene', part: 'bg' };
  }
  const parts = name.split('::');
  return {
    kind: parts[1] ?? 'other',
    id: parts[2] ?? 'scene',
    part: parts[3] ?? 'bg',
  };
}

const ENTITY_PALETTE: readonly [number, number, number][] = [
  [250, 204, 21], // primary actor body - amber
  [56, 189, 248], // actor 2 - sky
  [244, 63, 94],  // actor 3 - rose
  [52, 211, 153], // actor 4 - emerald
  [168, 85, 247], // actor 5 - violet
];

/**
 * Renders TWO deterministic passes:
 * 1) Full scene RGBA + per-pixel mesh ID buffer
 * 2) Isolated primary actor ID buffer (unoccluded reference)
 * Computes true pixel-level occlusion for head/face & body, and true pixel area for foreground actors!
 */
export function analyzeIdMaskOcclusion(params: {
  sceneRoot: THREE.Object3D;
  primaryActorRoot: THREE.Object3D;
  primaryActorId: string;
  camera: THREE.PerspectiveCamera;
  width: number;
  height: number;
  clearColorHex?: string;
}): IdMaskOcclusionAnalysis {
  const { sceneRoot, primaryActorRoot, primaryActorId, camera, width, height } = params;
  const clearColorHex = params.clearColorHex ?? '#161412';

  // Pass 1: Full scene
  const fullRaster = rasterizeScene(sceneRoot, camera, {
    width,
    height,
    clearColorHex,
    fogColorHex: clearColorHex,
    fogNear: 18,
    fogFar: 120,
  });

  // Pass 2: Primary actor isolated in temporary wrapper with identical world transform
  const savedParent = primaryActorRoot.parent;
  const savedMatrix = primaryActorRoot.matrixWorld.clone();
  const isoGroup = new THREE.Group();
  const isoProxy = new THREE.Group();
  isoProxy.matrixAutoUpdate = false;
  isoProxy.matrix.copy(savedMatrix);
  isoProxy.matrixWorld.copy(savedMatrix);

  // Temporarily render primaryActorRoot alone by hiding siblings in sceneRoot
  const hiddenSiblings: THREE.Object3D[] = [];
  for (const child of sceneRoot.children) {
    if (child !== primaryActorRoot && child.visible) {
      let containsPrimary = false;
      child.traverse((o) => {
        if (o === primaryActorRoot) containsPrimary = true;
      });
      if (!containsPrimary) {
        child.visible = false;
        hiddenSiblings.push(child);
      } else {
        for (const sub of child.children) {
          if (sub !== primaryActorRoot && sub.visible) {
            sub.visible = false;
            hiddenSiblings.push(sub);
          }
        }
      }
    }
  }
  void savedParent;
  void isoGroup;
  void isoProxy;

  const refRaster = rasterizeScene(sceneRoot, camera, {
    width,
    height,
    clearColorHex: '#000000',
  });

  for (const h of hiddenSiblings) h.visible = true;

  const totalPx = width * height;
  const fullParsed = fullRaster.meshNames.map(parseEntityMeshName);
  const refParsed = refRaster.meshNames.map(parseEntityMeshName);

  // Per-actor pixel accumulation from Pass 1
  const acc = new Map<
    string,
    {
      px: number;
      minX: number;
      maxX: number;
      minY: number;
      maxY: number;
      depthSum: number;
    }
  >();

  let headFaceTotalPx = 0;
  let headFaceVisiblePx = 0;
  let faceOccludedByActorPx = 0;
  let bodyTotalPx = 0;
  let bodyVisiblePx = 0;
  let refMinY = height;
  let refMaxY = -1;

  // Color-coded ID mask RGBA output for visual inspection
  const idMaskRgba = new Uint8Array(totalPx * 4);
  const actorColorMap = new Map<string, [number, number, number]>();
  actorColorMap.set(primaryActorId, ENTITY_PALETTE[0]!);
  let nextPaletteIdx = 1;

  for (let i = 0; i < totalPx; i++) {
    const px = i % width;
    const py = Math.floor(i / width);

    const fIdx = fullRaster.meshIdBuffer[i]!;
    const fEnt = fIdx >= 0 ? fullParsed[fIdx]! : null;
    const fDepth = fullRaster.depthBuffer[i]!;

    const rIdx = refRaster.meshIdBuffer[i]!;
    const rEnt = rIdx >= 0 ? refParsed[rIdx]! : null;
    const rDepth = refRaster.depthBuffer[i]!;

    // Pass 1 actor area tracking
    if (fEnt && fEnt.kind === 'actor') {
      let st = acc.get(fEnt.id);
      if (!st) {
        st = { px: 0, minX: width, maxX: -1, minY: height, maxY: -1, depthSum: 0 };
        acc.set(fEnt.id, st);
      }
      st.px++;
      if (px < st.minX) st.minX = px;
      if (px > st.maxX) st.maxX = px;
      if (py < st.minY) st.minY = py;
      if (py > st.maxY) st.maxY = py;
      if (Number.isFinite(fDepth)) st.depthSum += fDepth;
    }

    // Pass 2 vs Pass 1 exact pixel occlusion for primary actor
    if (rEnt && rEnt.kind === 'actor' && rEnt.id === primaryActorId) {
      if (py < refMinY) refMinY = py;
      if (py > refMaxY) refMaxY = py;
      const isHeadOrFace = rEnt.part === 'face' || rEnt.part === 'head';
      const visibleInFull =
        fEnt !== null &&
        fEnt.kind === 'actor' &&
        fEnt.id === primaryActorId &&
        Math.abs(fDepth - rDepth) < 0.08;

      if (isHeadOrFace) {
        headFaceTotalPx++;
        if (visibleInFull) {
          headFaceVisiblePx++;
        } else if (fEnt && fEnt.kind === 'actor' && fEnt.id !== primaryActorId) {
          faceOccludedByActorPx++;
        }
      } else {
        bodyTotalPx++;
        if (visibleInFull) bodyVisiblePx++;
      }
    }

    // Encode ID-mask visualization pixel
    const o = i * 4;
    if (!fEnt) {
      idMaskRgba[o] = 16;
      idMaskRgba[o + 1] = 16;
      idMaskRgba[o + 2] = 20;
      idMaskRgba[o + 3] = 255;
    } else if (fEnt.kind === 'actor') {
      let col = actorColorMap.get(fEnt.id);
      if (!col) {
        col = ENTITY_PALETTE[nextPaletteIdx % ENTITY_PALETTE.length]!;
        actorColorMap.set(fEnt.id, col);
        nextPaletteIdx++;
      }
      const boost = fEnt.part === 'face' || fEnt.part === 'head' ? 1.0 : 0.72;
      idMaskRgba[o] = Math.min(255, Math.round(col[0] * boost));
      idMaskRgba[o + 1] = Math.min(255, Math.round(col[1] * boost));
      idMaskRgba[o + 2] = Math.min(255, Math.round(col[2] * boost));
      idMaskRgba[o + 3] = 255;
    } else if (fEnt.kind === 'shell') {
      idMaskRgba[o] = 44;
      idMaskRgba[o + 1] = 48;
      idMaskRgba[o + 2] = 56;
      idMaskRgba[o + 3] = 255;
    } else {
      idMaskRgba[o] = 74;
      idMaskRgba[o + 1] = 85;
      idMaskRgba[o + 2] = 98;
      idMaskRgba[o + 3] = 255;
    }
  }

  const actors: Record<string, ActorIdMaskStats> = {};
  const primaryStats = acc.get(primaryActorId);
  const primaryDepth =
    primaryStats && primaryStats.px > 0 ? primaryStats.depthSum / primaryStats.px : Infinity;

  let foregroundMaxAreaPct = 0;
  let foregroundMaxEdgeIntrusionFrac = 0;
  let foregroundCloserThanPrimary = false;

  for (const [id, st] of acc.entries()) {
    const areaPct = Number(((st.px / totalPx) * 100).toFixed(2));
    const minXFrac = st.maxX >= 0 ? Number((st.minX / width).toFixed(3)) : 0;
    const maxXFrac = st.maxX >= 0 ? Number(((st.maxX + 1) / width).toFixed(3)) : 0;
    const minYFrac = st.maxY >= 0 ? Number((st.minY / height).toFixed(3)) : 0;
    const maxYFrac = st.maxY >= 0 ? Number(((st.maxY + 1) / height).toFixed(3)) : 0;
    // Intrusion from whichever horizontal edge the actor leans toward
    const centerXFrac = (minXFrac + maxXFrac) * 0.5;
    const edgeIntrusionFrac =
      centerXFrac < 0.5 ? maxXFrac : Number((1 - minXFrac).toFixed(3));
    const meanDepthM = st.px > 0 ? Number((st.depthSum / st.px).toFixed(3)) : Infinity;

    actors[id] = {
      actorId: id,
      totalPx: st.px,
      areaPct,
      minXFrac,
      maxXFrac,
      minYFrac,
      maxYFrac,
      edgeIntrusionFrac: Number(edgeIntrusionFrac.toFixed(3)),
      meanDepthM,
    };

    if (id !== primaryActorId && st.px > 0) {
      if (meanDepthM < primaryDepth - 0.1) {
        foregroundCloserThanPrimary = true;
        if (areaPct > foregroundMaxAreaPct) foregroundMaxAreaPct = areaPct;
        if (edgeIntrusionFrac > foregroundMaxEdgeIntrusionFrac) {
          foregroundMaxEdgeIntrusionFrac = edgeIntrusionFrac;
        }
      }
    }
  }

  const subjectHeightFrac =
    refMaxY >= refMinY ? Number(((refMaxY - refMinY + 1) / height).toFixed(3)) : 0;
  const faceOcclusionPct =
    headFaceTotalPx > 0
      ? Number((((headFaceTotalPx - headFaceVisiblePx) / headFaceTotalPx) * 100).toFixed(2))
      : 100;
  const faceOccludedByActorPct =
    headFaceTotalPx > 0
      ? Number(((faceOccludedByActorPx / headFaceTotalPx) * 100).toFixed(2))
      : 0;
  const bodyOcclusionPct =
    bodyTotalPx > 0
      ? Number((((bodyTotalPx - bodyVisiblePx) / bodyTotalPx) * 100).toFixed(2))
      : 0;

  return {
    width,
    height,
    primaryActorId,
    subjectHeightFrac,
    subjectVisibleAreaPct: actors[primaryActorId]?.areaPct ?? 0,
    headFaceTotalPx,
    headFaceVisiblePx,
    faceOcclusionPct,
    faceOccludedByActorPct,
    bodyOcclusionPct,
    actors,
    foregroundMaxAreaPct,
    foregroundMaxEdgeIntrusionFrac,
    foregroundCloserThanPrimary,
    fullRaster,
    idMaskRgba,
  };
}

export interface ContactMetrics {
  readonly footFloorGapM: number;
  readonly buttSeatGapM: number | null;
  readonly sitInAir: boolean;
  readonly lieBedPenetrationM: number;
  readonly furniturePenetrationM: number;
  readonly collidingFurnitureId: string | null;
  readonly floatingProps: readonly { propId: string; posY: number; supportTopY: number | null; gapM: number }[];
}

/**
 * Evaluates physical contact & mesh penetration metrics from world-space actor & prop coordinates.
 */
export function measureFrameContacts(params: {
  actorWorldPos: readonly [number, number, number];
  actorRadiusM?: number;
  pelvisWorldY: number;
  footMinWorldY: number;
  sitBlend: number;
  lieBlend: number;
  propAABBs: readonly PropSurfaceAABB[];
  scenePropsWorld?: Record<string, readonly [number, number, number]>;
  heldPropId?: string | null;
}): ContactMetrics {
  const [ax, ay, az] = params.actorWorldPos;
  const actorR = params.actorRadiusM ?? 0.22;
  const footFloorGapM = Number(Math.abs(params.footMinWorldY - 0).toFixed(4));

  // 1) Seated contact check (R5): must be seated on a real seat surface within 0.45m horizontally
  let buttSeatGapM: number | null = null;
  let sitInAir = false;
  if (params.sitBlend >= 0.5) {
    let bestSeatSurfaceY: number | null = null;
    let bestDist = Infinity;
    for (const box of params.propAABBs) {
      if (!box.isSeat) continue;
      if (box.seatSlots && box.seatSlots.length > 0) {
        for (const s of box.seatSlots) {
          const d = Math.hypot(ax - s.x, az - s.z);
          if (d < bestDist) {
            bestDist = d;
            bestSeatSurfaceY = s.surfaceY;
          }
        }
      } else {
        const cx = (box.minX + box.maxX) * 0.5;
        const cz = (box.minZ + box.maxZ) * 0.5;
        const d = Math.hypot(ax - cx, az - cz);
        if (d < bestDist) {
          bestDist = d;
          bestSeatSurfaceY = Math.min(box.maxY, Math.max(0.36, box.minY + (box.maxY - box.minY) * 0.52));
        }
      }
    }
    if (bestSeatSurfaceY === null || bestDist > 0.55) {
      sitInAir = true;
      buttSeatGapM = Number(params.pelvisWorldY.toFixed(4));
    } else {
      buttSeatGapM = Number(Math.abs(params.pelvisWorldY - bestSeatSurfaceY).toFixed(4));
    }
  }

  // 2) Lie-down bed penetration check (R19)
  let lieBedPenetrationM = 0;
  if (params.lieBlend >= 0.5) {
    let bestBed: PropSurfaceAABB | null = null;
    let bestDist = Infinity;
    for (const box of params.propAABBs) {
      if (!box.isBed) continue;
      const cx = (box.minX + box.maxX) * 0.5;
      const cz = (box.minZ + box.maxZ) * 0.5;
      const d = Math.hypot(ax - cx, az - cz);
      if (d < bestDist) {
        bestDist = d;
        bestBed = box;
      }
    }
    if (bestBed && bestDist < 1.8) {
      const mattressTopY =
        bestBed.bedSurfaceY ?? Math.max(0.46, Math.min(bestBed.maxY * 0.65, 0.62));
      if (params.pelvisWorldY < mattressTopY - 0.04) {
        lieBedPenetrationM = Number((mattressTopY - params.pelvisWorldY).toFixed(4));
      }
    }
  }

  // 3) Solid furniture penetration check (R3/R5 — standing/sitting inside tables/desks/counters)
  let furniturePenetrationM = 0;
  let collidingFurnitureId: string | null = null;
  for (const box of params.propAABBs) {
    if (box.category !== 'furniture') continue;
    if (params.sitBlend >= 0.5 && box.isSeat) continue;
    if (params.lieBlend >= 0.5 && box.isBed) continue;
    if (box.maxY < 0.25 || box.minY > ay + 1.65) continue;

    // Closest point on AABB to actor XZ center
    const nearX = Math.max(box.minX, Math.min(ax, box.maxX));
    const nearZ = Math.max(box.minZ, Math.min(az, box.maxZ));
    const dist = Math.hypot(ax - nearX, az - nearZ);
    const inside = ax >= box.minX && ax <= box.maxX && az >= box.minZ && az <= box.maxZ;
    let pen = 0;
    if (inside) {
      const dxEdge = Math.min(ax - box.minX, box.maxX - ax);
      const dzEdge = Math.min(az - box.minZ, box.maxZ - az);
      pen = Math.min(dxEdge, dzEdge) + actorR;
    } else if (dist < actorR) {
      pen = actorR - dist;
    }
    if (pen > furniturePenetrationM) {
      furniturePenetrationM = Number(pen.toFixed(4));
      collidingFurnitureId = box.id;
    }
  }

  // 4) Floating unsupported tabletop/hand props check (R7)
  const floatingProps: { propId: string; posY: number; supportTopY: number | null; gapM: number }[] = [];
  if (params.scenePropsWorld) {
    for (const [propId, pos] of Object.entries(params.scenePropsWorld)) {
      if (propId === params.heldPropId) continue;
      const [px, py, pz] = pos;
      if (py <= 0.06) continue; // resting on floor
      let supported = false;
      let nearestTop: number | null = null;
      let bestGap = py;
      for (const box of params.propAABBs) {
        if (!box.isSupportSurface) continue;
        const margin = 0.14;
        if (
          px >= box.minX - margin &&
          px <= box.maxX + margin &&
          pz >= box.minZ - margin &&
          pz <= box.maxZ + margin
        ) {
          const topY = box.supportSurfaceY ?? box.maxY;
          const gap = Math.abs(py - topY);
          if (gap < bestGap) {
            bestGap = gap;
            nearestTop = topY;
          }
          if (gap <= 0.12) {
            supported = true;
            break;
          }
        }
      }
      if (!supported) {
        floatingProps.push({
          propId,
          posY: Number(py.toFixed(3)),
          supportTopY: nearestTop !== null ? Number(nearestTop.toFixed(3)) : null,
          gapM: Number(bestGap.toFixed(3)),
        });
      }
    }
  }

  return {
    footFloorGapM,
    buttSeatGapM,
    sitInAir,
    lieBedPenetrationM,
    furniturePenetrationM,
    collidingFurnitureId,
    floatingProps,
  };
}

export interface CameraFrameSample {
  readonly frame: number;
  readonly shotId: string;
  readonly env: string;
  readonly speaker: string;
  readonly intent: string;
  readonly pos: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fovDeg: number;
}

export interface CameraDynamicsReport {
  readonly maxVelocityMps: number;
  readonly maxAccelMps2: number;
  readonly stopStartBoundaryCount: number;
  readonly staticOrMicroDriftShots: number;
  readonly avgShotDisplacementM: number;
  readonly springVsDirectMaxDeltaM: number;
}

/**
 * Measures camera velocity, acceleration, stop-start boundary resets (R8), and micro-drift.
 */
export function analyzeCameraDynamics(
  samples: readonly CameraFrameSample[],
  fps: number,
  springVsDirectMaxDeltaM = 0
): CameraDynamicsReport {
  if (samples.length < 3) {
    return {
      maxVelocityMps: 0,
      maxAccelMps2: 0,
      stopStartBoundaryCount: 0,
      staticOrMicroDriftShots: 0,
      avgShotDisplacementM: 0,
      springVsDirectMaxDeltaM,
    };
  }

  let maxVel = 0;
  let maxAcc = 0;
  let prevVel = 0;
  let stopStartCount = 0;

  // Group by shot
  const byShot = new Map<string, CameraFrameSample[]>();
  for (const s of samples) {
    let arr = byShot.get(s.shotId);
    if (!arr) {
      arr = [];
      byShot.set(s.shotId, arr);
    }
    arr.push(s);
  }

  const shotList = [...byShot.values()];
  let microDriftShots = 0;
  let totalDisp = 0;

  for (let si = 0; si < shotList.length; si++) {
    const arr = shotList[si]!;
    if (arr.length < 2) continue;
    const first = arr[0]!;
    const last = arr[arr.length - 1]!;
    const disp = Math.hypot(
      last.pos[0] - first.pos[0],
      last.pos[1] - first.pos[1],
      last.pos[2] - first.pos[2]
    );
    totalDisp += disp;
    if (disp < 0.16) microDriftShots++;

    // Per-frame speed inside this shot (excluding hard cuts)
    const speeds: number[] = [];
    for (let i = 1; i < arr.length; i++) {
      const a = arr[i - 1]!;
      const b = arr[i]!;
      const dt = Math.max(1 / fps, (b.frame - a.frame) / fps);
      const d = Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]);
      const v = d / dt;
      speeds.push(v);
      if (v > maxVel) maxVel = v;
      if (i > 1) {
        const acc = Math.abs(v - prevVel) / dt;
        if (acc > maxAcc) maxAcc = acc;
      }
      prevVel = v;
    }

    // Stop-start ease-in/out cadence detection: speed drops near zero at end of shot and starts near zero in next shot of SAME scene
    if (si > 0) {
      const prevShot = shotList[si - 1]!;
      if (prevShot[0]!.env === first.env && prevShot.length >= 4 && arr.length >= 4) {
        const startSpeed = speeds[0] ?? 0;
        const midSpeed = speeds[Math.floor(speeds.length * 0.5)] ?? 0;
        const endSpeed = speeds[speeds.length - 1] ?? 0;
        // Either eases to near-zero at boundaries OR cuts between same-speaker monologue lines
        if (
          (midSpeed > 0.01 && (startSpeed < midSpeed * 0.45 || endSpeed < midSpeed * 0.45)) ||
          (prevShot[0]!.speaker === first.speaker && disp < 0.18)
        ) {
          stopStartCount++;
        }
      }
    }
  }

  return {
    maxVelocityMps: Number(maxVel.toFixed(3)),
    maxAccelMps2: Number(maxAcc.toFixed(3)),
    stopStartBoundaryCount: stopStartCount,
    staticOrMicroDriftShots: microDriftShots,
    avgShotDisplacementM: Number((totalDisp / Math.max(1, shotList.length)).toFixed(3)),
    springVsDirectMaxDeltaM: Number(springVsDirectMaxDeltaM.toFixed(4)),
  };
}

export interface TextDrawRecord {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly fontSizePx: number;
  readonly fontWeight: number;
  readonly hasMaxWidthArg: boolean;
  readonly truncated: boolean;
  readonly outsideCard: boolean;
  readonly outsideSafeArea: boolean;
}

export interface DiagramTextAuditResult {
  readonly diagramType: string;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly isPortrait: boolean;
  readonly cardRect: { x: number; y: number; w: number; h: number };
  readonly drawCalls: readonly TextDrawRecord[];
  readonly overflowCount: number;
  readonly truncatedCount: number;
  readonly overlapCount: number;
  readonly unloadedWeightCount: number;
  readonly unboundedFillTextCount: number;
}

/**
 * Executes the REAL `drawExplainerDiagramOnCanvas` against a headless deterministic
 * recording CanvasRenderingContext2D proxy to detect text overflow, silent `…` truncation,
 * label-to-label overlaps, unbounded `fillText`, and unloaded font weights (R13, R14).
 */
export function auditDiagramTextLayout(params: {
  diagram: ExplainerDiagram;
  width: number;
  height: number;
  isPortrait: boolean;
  elapsedSec?: number;
  loadedMaxFontWeight?: number;
}): DiagramTextAuditResult {
  const { diagram, width, height, isPortrait } = params;
  const elapsedSec = params.elapsedSec ?? 1.5;
  const loadedMaxWeight = params.loadedMaxFontWeight ?? 700;

  let currentFont = '600 14px "Plus Jakarta Sans", sans-serif';
  let currentAlign: CanvasTextAlign = 'left';
  let currentBaseline: CanvasTextBaseline = 'top';
  let cardRect = { x: 0, y: 0, w: width, h: height };
  let capturedCard = false;
  let pathMinX = Infinity;
  let pathMaxX = -Infinity;
  let pathMinY = Infinity;
  let pathMaxY = -Infinity;

  const parseFont = (fontStr: string): { weight: number; sizePx: number } => {
    const sizeMatch = fontStr.match(/(\d+(?:\.\d+)?)px/);
    const weightMatch = fontStr.match(/\b(100|200|300|400|500|600|700|800|900|bold)\b/i);
    const sizePx = sizeMatch ? Number(sizeMatch[1]) : 14;
    const weight = weightMatch
      ? weightMatch[1]!.toLowerCase() === 'bold'
        ? 700
        : Number(weightMatch[1])
      : 400;
    return { weight, sizePx };
  };

  // Approximate Plus Jakarta Sans proportional glyph advance (Vietnamese glyphs included)
  const estimateTextWidth = (text: string, fontStr: string): number => {
    const { sizePx, weight } = parseFont(fontStr);
    const weightFactor = weight >= 800 ? 1.08 : weight >= 700 ? 1.04 : 1.0;
    let total = 0;
    for (const ch of text) {
      if (ch === ' ') total += 0.28;
      else if ('ilI1|.,:;\'!'.includes(ch)) total += 0.30;
      else if ('mwMW@%'.includes(ch)) total += 0.84;
      else if (ch >= 'A' && ch <= 'Z') total += 0.66;
      else if (ch >= '0' && ch <= '9') total += 0.58;
      else total += 0.56;
    }
    return total * sizePx * weightFactor;
  };

  const draws: TextDrawRecord[] = [];
  const safePadX = isPortrait ? width * 0.05 : width * 0.04;
  const safePadY = isPortrait ? height * 0.05 : height * 0.04;

  const gradientStub = { addColorStop: () => {} };
  const noop = () => {};

  const ctxProxy: Record<string, unknown> = {
    get font() {
      return currentFont;
    },
    set font(v: string) {
      currentFont = v;
    },
    get textAlign() {
      return currentAlign;
    },
    set textAlign(v: CanvasTextAlign) {
      currentAlign = v;
    },
    get textBaseline() {
      return currentBaseline;
    },
    set textBaseline(v: CanvasTextBaseline) {
      currentBaseline = v;
    },
    fillStyle: '#fff',
    strokeStyle: '#fff',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    shadowColor: 'transparent',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save: noop,
    restore: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    clip: noop,
    setLineDash: noop,
    createLinearGradient: () => gradientStub,
    createRadialGradient: () => gradientStub,
    beginPath: () => {
      pathMinX = Infinity;
      pathMaxX = -Infinity;
      pathMinY = Infinity;
      pathMaxY = -Infinity;
    },
    closePath: noop,
    moveTo: (x: number, y: number) => {
      pathMinX = Math.min(pathMinX, x);
      pathMaxX = Math.max(pathMaxX, x);
      pathMinY = Math.min(pathMinY, y);
      pathMaxY = Math.max(pathMaxY, y);
    },
    lineTo: (x: number, y: number) => {
      pathMinX = Math.min(pathMinX, x);
      pathMaxX = Math.max(pathMaxX, x);
      pathMinY = Math.min(pathMinY, y);
      pathMaxY = Math.max(pathMaxY, y);
    },
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => {
      pathMinX = Math.min(pathMinX, x);
      pathMaxX = Math.max(pathMaxX, x);
      pathMinY = Math.min(pathMinY, y);
      pathMaxY = Math.max(pathMaxY, y);
    },
    bezierCurveTo: (_c1x: number, _c1y: number, _c2x: number, _c2y: number, x: number, y: number) => {
      pathMinX = Math.min(pathMinX, x);
      pathMaxX = Math.max(pathMaxX, x);
      pathMinY = Math.min(pathMinY, y);
      pathMaxY = Math.max(pathMaxY, y);
    },
    arc: noop,
    ellipse: noop,
    rect: (x: number, y: number, w: number, h: number) => {
      pathMinX = Math.min(pathMinX, x);
      pathMaxX = Math.max(pathMaxX, x + w);
      pathMinY = Math.min(pathMinY, y);
      pathMaxY = Math.max(pathMaxY, y + h);
    },
    fill: () => {
      if (!capturedCard && Number.isFinite(pathMinX) && pathMaxX - pathMinX > width * 0.25) {
        cardRect = {
          x: pathMinX,
          y: pathMinY,
          w: pathMaxX - pathMinX,
          h: pathMaxY - pathMinY,
        };
        capturedCard = true;
      }
    },
    stroke: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    measureText: (text: string) => ({
      width: estimateTextWidth(String(text), currentFont),
    }),
    fillText: (rawText: string, x: number, y: number, maxWidth?: number) => {
      const text = String(rawText);
      const { weight, sizePx } = parseFont(currentFont);
      const rawW = estimateTextWidth(text, currentFont);
      const effectiveW = maxWidth !== undefined ? Math.min(rawW, maxWidth) : rawW;
      let minX = x;
      let maxX = x + effectiveW;
      if (currentAlign === 'center') {
        minX = x - effectiveW * 0.5;
        maxX = x + effectiveW * 0.5;
      } else if (currentAlign === 'right' || currentAlign === 'end') {
        minX = x - effectiveW;
        maxX = x;
      }
      let minY = y;
      let maxY = y + sizePx * 1.15;
      if (currentBaseline === 'middle') {
        minY = y - sizePx * 0.575;
        maxY = y + sizePx * 0.575;
      } else if (currentBaseline === 'bottom' || currentBaseline === 'alphabetic') {
        minY = y - sizePx * 1.05;
        maxY = y + sizePx * 0.1;
      }

      const outsideCard =
        minX < cardRect.x + 2 ||
        maxX > cardRect.x + cardRect.w - 2 ||
        minY < cardRect.y + 1 ||
        maxY > cardRect.y + cardRect.h - 1;
      const outsideSafeArea =
        minX < safePadX ||
        maxX > width - safePadX ||
        minY < safePadY ||
        maxY > height - safePadY;
      const truncated = text.includes('…');

      draws.push({
        text,
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
        minX: Number(minX.toFixed(1)),
        maxX: Number(maxX.toFixed(1)),
        minY: Number(minY.toFixed(1)),
        maxY: Number(maxY.toFixed(1)),
        fontSizePx: sizePx,
        fontWeight: weight,
        hasMaxWidthArg: maxWidth !== undefined,
        truncated,
        outsideCard,
        outsideSafeArea,
      });
    },
    strokeText: noop,
  };

  drawExplainerDiagramOnCanvas(
    ctxProxy as unknown as CanvasRenderingContext2D,
    diagram,
    elapsedSec,
    width,
    height,
    isPortrait
  );

  // Pairwise overlap check between rendered text boxes
  let overlapCount = 0;
  for (let i = 0; i < draws.length; i++) {
    for (let j = i + 1; j < draws.length; j++) {
      const a = draws[i]!;
      const b = draws[j]!;
      const ox = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
      const oy = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
      if (ox > 3 && oy > 2) {
        overlapCount++;
      }
    }
  }

  // Also detect silent title truncation where wrapTextLines(maxLines=1)[0] dropped trailing words!
  const titleDraw = draws[0];
  let extraTruncated = 0;
  if (
    titleDraw &&
    diagram.title.trim().length > 0 &&
    !titleDraw.truncated &&
    titleDraw.text.trim() !== diagram.title.trim()
  ) {
    extraTruncated++;
  }

  return {
    diagramType: diagram.type,
    title: diagram.title,
    width,
    height,
    isPortrait,
    cardRect,
    drawCalls: draws,
    overflowCount: draws.filter((d) => d.outsideCard || d.outsideSafeArea).length,
    truncatedCount: draws.filter((d) => d.truncated).length + extraTruncated,
    overlapCount,
    unloadedWeightCount: draws.filter((d) => d.fontWeight > loadedMaxWeight).length,
    unboundedFillTextCount: draws.filter((d) => !d.hasMaxWidthArg).length,
  };
}
