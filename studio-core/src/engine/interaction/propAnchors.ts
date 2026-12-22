import * as THREE from 'three';

/**
 * Local-space semantic interaction anchor points stored on `asset.userData.anchors`.
 * Enables ANY character rig (`chibi_classic` or `capsule_noodle`) to attach hands, feet,
 * or seat cleanly onto ANY prop/vehicle/furniture without hardcoded coordinates.
 */
export interface PropAnchorSpec {
  readonly gripL?: readonly [number, number, number];
  readonly gripR?: readonly [number, number, number];
  readonly seat?: readonly [number, number, number];
  readonly footL?: readonly [number, number, number];
  readonly footR?: readonly [number, number, number];
  /** Optional backrest recline angle in radians (e.g. -0.32 for lawn/lounge chairs) */
  readonly seatLeanRad?: number;
  /** Optional ladder/climb metadata for procedural rung hand/foot anchor progression */
  readonly climbTopY?: number;
  readonly climbStepY?: number;
  readonly climbWidthX?: number;
  readonly climbFrontZ?: number;
}

export interface ResolvedPropWorldAnchors {
  gripL: THREE.Vector3 | null;
  gripR: THREE.Vector3 | null;
  seat: THREE.Vector3 | null;
  footL: THREE.Vector3 | null;
  footR: THREE.Vector3 | null;
  seatLeanRad: number;
}

/**
 * Reads `root.userData.anchors` (if present) and transforms each anchor from local asset space
 * into live world space using `root.matrixWorld`.
 * When `climbProgress01` is provided on a climbable prop (e.g. `prop_ladder`), computes
 * alternating rung grip/foot world coordinates automatically!
 */
export function resolveAssetWorldAnchors(
  root: THREE.Object3D | null | undefined,
  options?: { climbProgress01?: number }
): ResolvedPropWorldAnchors | null {
  if (!root) return null;
  const spec = root.userData?.anchors as PropAnchorSpec | undefined;
  if (!spec) return null;

  root.updateMatrixWorld(true);
  const worldMat = root.matrixWorld;
  const toWorld = (pt: readonly [number, number, number] | undefined): THREE.Vector3 | null => {
    if (!pt) return null;
    return new THREE.Vector3(pt[0], pt[1], pt[2]).applyMatrix4(worldMat);
  };

  if (
    typeof options?.climbProgress01 === 'number' &&
    typeof spec.climbTopY === 'number' &&
    spec.climbTopY > 0.2
  ) {
    const p = Math.max(0, Math.min(1, options.climbProgress01));
    const stepY = spec.climbStepY ?? 0.34;
    const halfW = (spec.climbWidthX ?? 0.44) * 0.5;
    const frontZ = spec.climbFrontZ ?? 0.08;
    const baseFootY = Math.max(0.18, p * Math.max(0.4, spec.climbTopY - 0.95));
    const cycle = p * 5.0;
    const stepLiftL = Math.max(0, Math.sin(cycle * Math.PI)) * stepY * 0.45;
    const stepLiftR = Math.max(0, -Math.sin(cycle * Math.PI)) * stepY * 0.45;

    return {
      gripL: new THREE.Vector3(-halfW, baseFootY + 0.92 + stepLiftR, frontZ).applyMatrix4(worldMat),
      gripR: new THREE.Vector3(halfW, baseFootY + 0.92 + stepLiftL, frontZ).applyMatrix4(worldMat),
      seat: toWorld(spec.seat),
      footL: new THREE.Vector3(-halfW * 0.65, baseFootY + stepLiftL, frontZ).applyMatrix4(worldMat),
      footR: new THREE.Vector3(halfW * 0.65, baseFootY + stepLiftR, frontZ).applyMatrix4(worldMat),
      seatLeanRad: spec.seatLeanRad ?? 0,
    };
  }

  return {
    gripL: toWorld(spec.gripL),
    gripR: toWorld(spec.gripR),
    seat: toWorld(spec.seat),
    footL: toWorld(spec.footL),
    footR: toWorld(spec.footR),
    seatLeanRad: spec.seatLeanRad ?? 0,
  };
}
