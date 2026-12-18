/**
 * K1 — CAMERA COORDINATE & OPTICS UNIT TESTS (1e-6 accuracy)
 */

import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  WORLD_UNITS,
  hToMeters,
  metersToH,
  posFromOrbit,
  orbitFromPos,
  relativeAzimuthDeg,
  basis,
  fovToFocal,
  focalToFov,
  hfovFromV,
  frameSize,
  axisSide,
  angleBetween,
  distanceForScale,
  solveTargetForScreenPoint,
} from '../../src/camera/coords';
import { CAMERA_TOKENS } from '../../src/camera/camera.tokens';
import { projectWorldToScreen } from '../../src/scene/renderTestkit';

describe('K1 Camera Coordinate & Optics Math', () => {
  it('converts H <-> meters round-trip within 1e-6', () => {
    expect(WORLD_UNITS.CH_METERS).toBeCloseTo(1.70, 6);
    const m = hToMeters(WORLD_UNITS.STANDARD_HEIGHT_IN_H);
    expect(m).toBeCloseTo(1.70, 6);
    expect(metersToH(m)).toBeCloseTo(WORLD_UNITS.STANDARD_HEIGHT_IN_H, 6);
  });

  it('round-trips posFromOrbit <-> orbitFromPos within 1e-6 across 360° yaw & pitch', () => {
    const pivot = new THREE.Vector3(1.25, 1.4, -0.8);
    const cases: [number, number, number][] = [
      [2.5, 0, 0],
      [3.2, 45, 15],
      [4.1, -135, -12],
      [1.8, 179.5, 24],
      [5.0, -90, 5],
    ];
    for (const [d, yaw, pitch] of cases) {
      const pos = posFromOrbit(pivot, d, yaw, pitch);
      const back = orbitFromPos(pos, pivot);
      expect(back.d).toBeCloseTo(d, 6);
      expect(back.azimuthDeg).toBeCloseTo(yaw, 5);
      expect(back.elevationDeg).toBeCloseTo(pitch, 5);
    }
  });

  it('round-trips fovToFocal <-> focalToFov and hfovFromV/frameSize within 1e-6', () => {
    for (const fov of [24, 35, 42, 55]) {
      const f = fovToFocal(fov, CAMERA_TOKENS.sensorHeightMm);
      const back = focalToFov(f, CAMERA_TOKENS.sensorHeightMm);
      expect(back).toBeCloseTo(fov, 6);
    }
    const aspect = 16 / 9;
    const hfov = hfovFromV(40, aspect);
    const fs = frameSize(3.0, 40, aspect);
    expect(fs.Fw / fs.Fh).toBeCloseTo(aspect, 6);
    expect(2 * 3.0 * Math.tan(((hfov * 0.5) * Math.PI) / 180)).toBeCloseTo(fs.Fw, 6);
  });

  it('computes orthonormal basis, axisSide (180° rule), angleBetween, and relativeAzimuthDeg', () => {
    const C = new THREE.Vector3(2, 1.5, 3);
    const T = new THREE.Vector3(0, 1.2, -1);
    const b = basis(C, T);
    expect(b.forward.length()).toBeCloseTo(1, 6);
    expect(b.right.length()).toBeCloseTo(1, 6);
    expect(b.up.length()).toBeCloseTo(1, 6);
    expect(b.forward.dot(b.right)).toBeCloseTo(0, 6);
    expect(b.forward.dot(b.up)).toBeCloseTo(0, 6);
    expect(b.right.dot(b.up)).toBeCloseTo(0, 6);

    const A = new THREE.Vector3(-1, 0, 0);
    const B = new THREE.Vector3(1, 0, 0);
    expect(axisSide(A, B, new THREE.Vector3(0, 1.5, 2))).toBe(1);
    expect(axisSide(A, B, new THREE.Vector3(0, 1.5, -2))).toBe(-1);

    expect(
      angleBetween(new THREE.Vector3(0, 0, 2), new THREE.Vector3(2, 0, 0), new THREE.Vector3(0, 0, 0))
    ).toBeCloseTo(90, 6);
    expect(relativeAzimuthDeg(40, 10)).toBeCloseTo(30, 6);
    expect(relativeAzimuthDeg(-170, 170)).toBeCloseTo(20, 6);
  });

  it('distanceForScale and solveTargetForScreenPoint place focus point at exact (screenX, screenY)', () => {
    const C = new THREE.Vector3(1.2, 1.55, 2.8);
    const F = new THREE.Vector3(-0.3, 1.48, -0.5);
    const vfov = 34;
    const aspect = 16 / 9;

    const targetSX = 0.42;
    const targetSY = 0.33;
    const T = solveTargetForScreenPoint(C, F, vfov, aspect, targetSX, targetSY);

    const cam = new THREE.PerspectiveCamera(vfov, aspect, CAMERA_TOKENS.near, CAMERA_TOKENS.far);
    cam.position.copy(C);
    cam.lookAt(T);
    const proj = projectWorldToScreen(F, cam);

    expect(proj.inFront).toBe(true);
    expect(proj.sx).toBeCloseTo(targetSX, 4);
    expect(proj.sy).toBeCloseTo(targetSY, 4);

    // Distance for scale handles 9:16 width constraint cleanly
    const d169 = distanceForScale({ regionHeightM: 0.6, regionWidthM: 0.55, fill: 0.85, vfovDeg: 32, aspect: 16 / 9 });
    const d916 = distanceForScale({ regionHeightM: 0.6, regionWidthM: 0.55, fill: 0.85, vfovDeg: 32, aspect: 9 / 16 });
    expect(d916).toBeGreaterThan(d169);
  });
});
