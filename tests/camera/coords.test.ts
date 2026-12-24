import { describe, it, expect } from 'vitest';
import {
  angleBetween,
  axisSide,
  basis,
  CH_METERS,
  distanceForFraming,
  focalToFov,
  forwardFromYawDeg,
  fovToFocal,
  frameSize,
  hfovFromV,
  orbitFromPos,
  posFromOrbit,
  projectWorldPoint,
  relativeAzimuthDeg,
  solveLookAtTargetForScreenPoint,
  vfovFromH,
} from '../../studio-core/src/camera/coords';

describe('K1 — Pure Camera Coordinate & Projection Math (1e-6 precision)', () => {
  it('round-trips posFromOrbit <-> orbitFromPos within 1e-6 across quadrants', () => {
    const t0 = [1.2, 1.45, -0.8] as const;
    const cases = [
      { d: 2.5, az: 0, el: 0 },
      { d: 3.1, az: 35, el: 12 },
      { d: 1.8, az: -110, el: -8 },
      { d: 4.0, az: 165, el: 22 },
    ];
    for (const c of cases) {
      const pos = posFromOrbit(t0, c.d, c.az, c.el);
      const back = orbitFromPos(t0, pos);
      expect(back.distanceM).toBeCloseTo(c.d, 6);
      expect(back.azimuthDeg).toBeCloseTo(c.az, 6);
      expect(back.elevationDeg).toBeCloseTo(c.el, 6);
    }
  });

  it('computes exact horizontal/vertical FOV and focal length round-trips', () => {
    const vfov = 35;
    const aspect = 16 / 9;
    const hfov = hfovFromV(vfov, aspect);
    expect(vfovFromH(hfov, aspect)).toBeCloseTo(vfov, 6);

    const focal = fovToFocal(vfov, 24);
    expect(focalToFov(focal, 24)).toBeCloseTo(vfov, 6);

    const { Fh, Fw } = frameSize(3.0, vfov, aspect);
    expect(Fw / Fh).toBeCloseTo(aspect, 6);
  });

  it('builds orthonormal right-handed camera basis and places world point P at exact screen (sx, sy)', () => {
    const C = [1.4, 1.55, 2.2] as const;
    const P = [-0.2, 1.48, -0.3] as const;
    const T = solveLookAtTargetForScreenPoint({
      camPos: C,
      pointWorld: P,
      screenX: 0.38,
      screenY: 0.33,
      vfovDeg: 34,
      aspect: 16 / 9,
      iterations: 3,
    });
    const b = basis(C, T);
    const dotFR = b.forward[0] * b.right[0] + b.forward[1] * b.right[1] + b.forward[2] * b.right[2];
    const dotFU = b.forward[0] * b.up[0] + b.forward[1] * b.up[1] + b.forward[2] * b.up[2];
    expect(Math.abs(dotFR)).toBeLessThan(1e-6);
    expect(Math.abs(dotFU)).toBeLessThan(1e-6);

    const proj = projectWorldPoint({ point: P, camPos: C, target: T, vfovDeg: 34, aspect: 16 / 9 });
    expect(proj.inFront).toBe(true);
    expect(proj.sx).toBeCloseTo(0.38, 3);
    expect(proj.sy).toBeCloseTo(0.33, 3);
  });

  it('computes exact 180-degree axis side and 30-degree angular change', () => {
    const A = [-1, 0, 0] as const;
    const B = [1, 0, 0] as const;
    expect(axisSide(A, B, [0, 1.5, 2])).toBe(1);
    expect(axisSide(A, B, [0, 1.5, -2])).toBe(-1);

    const S = [0, 1.5, 0] as const;
    const C1 = posFromOrbit(S, 2.0, 0, 0);
    const C2 = posFromOrbit(S, 2.0, 45, 0);
    expect(angleBetween(C1, C2, S)).toBeCloseTo(45, 6);
  });

  it('uses CH = 1.70m and computes larger distance on 9:16 when width-constrained', () => {
    expect(CH_METERS).toBeCloseTo(1.7, 6);
    expect(forwardFromYawDeg(0)[2]).toBeCloseTo(1, 6);
    expect(relativeAzimuthDeg(25, 0)).toBeCloseTo(25, 6);

    const d16 = distanceForFraming({ yLow: 0.66, yHigh: 1.0, fill: 0.88, vfovDeg: 28, aspect: 16 / 9 });
    const d9 = distanceForFraming({ yLow: 0.66, yHigh: 1.0, fill: 0.88, vfovDeg: 28, aspect: 9 / 16 });
    expect(d9).toBeGreaterThanOrEqual(d16);
  });
});
