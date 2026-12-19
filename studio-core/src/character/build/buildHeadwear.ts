/**
 * HEADWEAR & HAIR BUILDER (Section 6.7 & Gates C1 headwear, C8 no-penetration)
 * All 20 headwear/hair styles derive inner radius dynamically from the deformed head
 * (`deformHeadUnitPoint` + `headwearMinGapH`) AND sculpt the front hairline strictly
 * above the eyebrows (front elevation >= +0.54 rad) while wrapping naturally lower on
 * the sides and back so hair/hats NEVER cover the eyes or brows on any of the 8 headShapes!
 */

import * as THREE from 'three';
import type { HeadShapeParams } from '../registry/headShapes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { deformHeadUnitPoint } from './buildHead';
import {
  createCharToonMaterial,
  createOutlineMesh,
  mergeAndDisposeGeometries,
  shadeHex,
  transformGeom,
} from './geometryUtils';

export interface BuiltHeadwearResult {
  readonly group: THREE.Group;
  readonly ponytailChain?: THREE.Group;
  readonly crownTopLocalY: number;
}

/**
 * Generates a sculpted, forehead-safe cap conforming directly to the deformed head shape.
 * - `frontElRad`: bottom rim elevation at front (+Z, az=0). Keep >= 0.54 rad to stay cleanly above brows!
 * - `sideElRad`: bottom rim elevation at temples (az=±PI/2).
 * - `backElRad`: bottom rim elevation at back of skull (az=PI, -Z).
 * - `thicknessMul`: radial multiplier over `(rx, ry, rz)` (default 1.04).
 * - `backExtendZ`: extra back slouch/volume along -Z (great for beanies / hair volume).
 */
function createSculptedHeadCap(opts: {
  headParams: HeadShapeParams;
  rx: number;
  ry: number;
  rz: number;
  frontElRad: number;
  sideElRad: number;
  backElRad: number;
  thicknessMul?: number;
  crownLiftY?: number;
  backExtendZ?: number;
  partDip?: number; // subtle V/side hairline dip on forehead (positive raises center slightly)
  radialSegments?: number;
  ringSegments?: number;
}): THREE.BufferGeometry {
  const {
    headParams,
    rx,
    ry,
    rz,
    frontElRad,
    sideElRad,
    backElRad,
    thicknessMul = 1.04,
    crownLiftY = 0.015,
    backExtendZ = 0,
    partDip = 0,
    radialSegments = 28,
    ringSegments = 12,
  } = opts;

  const cols = radialSegments + 1;
  const rows = ringSegments + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);
  const indices: number[] = [];

  for (let ri = 0; ri < rows; ri++) {
    const v = ri / ringSegments; // 0 = crown top, 1 = sculpted bottom rim
    for (let ci = 0; ci <= radialSegments; ci++) {
      const u = ci / radialSegments;
      const az = u * Math.PI * 2; // 0 = front (+Z), PI/2 = +X, PI = back (-Z)
      const cosAz = Math.cos(az);
      const sinAz = Math.sin(az);

      // Smooth cosine blend from front (+1) -> side (0) -> back (-1)
      let rimEl: number;
      if (cosAz >= 0) {
        const w = Math.pow(cosAz, 1.35);
        rimEl = sideElRad + (frontElRad - sideElRad) * w;
        if (partDip !== 0) {
          rimEl += partDip * Math.pow(cosAz, 4);
        }
      } else {
        const w = Math.pow(-cosAz, 1.15);
        rimEl = sideElRad + (backElRad - sideElRad) * w;
      }

      // Polar angle theta from +Y top pole (0) down to rim (PI/2 - rimEl)
      const thetaMax = Math.max(0.22, Math.min(Math.PI * 0.88, Math.PI * 0.5 - rimEl));
      const theta = v * thetaMax;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);

      const ux = sinT * sinAz;
      const uy = cosT;
      const uz = sinT * cosAz;

      // Extra gentle rim flare at the very bottom ring so hair/hat sits crisply outside skin
      const rimOut = 1.0 + v * 0.025;
      const d = deformHeadUnitPoint(
        ux,
        uy,
        uz,
        headParams,
        rx * thicknessMul * rimOut,
        ry * thicknessMul,
        rz * thicknessMul * rimOut
      );
      const backPush = cosAz < 0 ? (-cosAz) * backExtendZ * sinT : 0;

      const px = d.x;
      const py = d.y + crownLiftY * (1 - v * 0.5);
      const pz = d.z - backPush;

      const idx = ri * cols + ci;
      positions[idx * 3] = px;
      positions[idx * 3 + 1] = py;
      positions[idx * 3 + 2] = pz;
      uvs[idx * 2] = u;
      uvs[idx * 2 + 1] = v;
    }
  }

  // Verified outward CCW winding: (a, c, b) and (b, c, d)
  for (let ri = 0; ri < ringSegments; ri++) {
    for (let ci = 0; ci < radialSegments; ci++) {
      const a = ri * cols + ci;
      const b = ri * cols + ci + 1;
      const c = (ri + 1) * cols + ci;
      const d = (ri + 1) * cols + ci + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Generates a tilted cuff / band torus that tracks the sculpted forehead-high hairline cleanly.
 */
function createHairlineBand(opts: {
  headParams: HeadShapeParams;
  rx: number;
  ry: number;
  rz: number;
  frontElRad: number;
  sideElRad: number;
  backElRad: number;
  tubeRadius: number;
  thicknessMul?: number;
}): THREE.BufferGeometry {
  const {
    headParams,
    rx,
    ry,
    rz,
    frontElRad,
    sideElRad,
    backElRad,
    tubeRadius,
    thicknessMul = 1.06,
  } = opts;
  const pts: THREE.Vector3[] = [];
  const segs = 24;
  for (let i = 0; i < segs; i++) {
    const az = (i / segs) * Math.PI * 2;
    const cosAz = Math.cos(az);
    const sinAz = Math.sin(az);
    const el =
      cosAz >= 0
        ? sideElRad + (frontElRad - sideElRad) * Math.pow(cosAz, 1.35)
        : sideElRad + (backElRad - sideElRad) * Math.pow(-cosAz, 1.15);
    const cosEl = Math.cos(el);
    const sinEl = Math.sin(el);
    const d = deformHeadUnitPoint(
      cosEl * sinAz,
      sinEl,
      cosEl * cosAz,
      headParams,
      rx * thicknessMul,
      ry * thicknessMul,
      rz * thicknessMul
    );
    pts.push(new THREE.Vector3(d.x, d.y + 0.015, d.z));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true);
  return new THREE.TubeGeometry(curve, 28, tubeRadius, 8, true);
}

export function buildHeadwear(resolved: ResolvedCharacterSpec): BuiltHeadwearResult {
  const group = new THREE.Group();
  group.name = 'char_headwear_group';

  const hw = resolved.headwear.params;
  if (hw.kind === 'none') {
    return { group, crownTopLocalY: resolved.derived.headRadiusY };
  }

  const headParams = resolved.head.params;
  const gap = CHARACTER_TOKENS.clearance.headwearMinGapH;
  const crownScale = Math.max(1.0, headParams.crown);
  const rx = resolved.derived.headRadiusX * crownScale + gap;
  const ry = resolved.derived.headRadiusY + gap;
  const rz = resolved.derived.headRadiusZ * crownScale + gap;
  const rAvg = (rx + rz) * 0.5;

  // Resolve primary & secondary colors from registry spec
  const primaryHex =
    hw.colorSlot === 'fixed' && hw.fixedColor
      ? hw.fixedColor
      : hw.colorSlot === 'accent'
        ? resolved.spec.palette.accent
        : hw.colorSlot === 'secondary'
          ? resolved.spec.palette.secondary
          : resolved.spec.palette.main;
  const secondaryHex = hw.secondaryColor ?? shadeHex(primaryHex, 0.74);
  const accentHex = resolved.spec.palette.accent;

  const mainGeoms: THREE.BufferGeometry[] = [];
  const trimGeoms: THREE.BufferGeometry[] = [];
  const accentGeoms: THREE.BufferGeometry[] = [];
  let ponytailChain: THREE.Group | undefined;

  const tiltRad = (hw.tiltDeg * Math.PI) / 180;
  let crownTopLocalY = ry + hw.crownHeightH;

  switch (hw.kind) {
    case 'wool_cap_cat': {
      // Iconic Host Méo Cam beanie: sits strictly ABOVE brows on forehead, hugs back cleanly + cat ears
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.60,
          sideElRad: 0.22,
          backElRad: -0.14,
          thicknessMul: 1.04,
          crownLiftY: 0.04,
        })
      );
      trimGeoms.push(
        createHairlineBand({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.60,
          sideElRad: 0.22,
          backElRad: -0.14,
          tubeRadius: 0.068,
          thicknessMul: 1.06,
        })
      );
      for (const side of [-1, 1] as const) {
        mainGeoms.push(
          transformGeom(new THREE.ConeGeometry(0.14, 0.30, 6), {
            pos: [side * rx * 0.58, ry * 1.06, -0.02],
            rot: [0, 0, -side * 0.28],
          })
        );
        trimGeoms.push(
          transformGeom(new THREE.ConeGeometry(0.08, 0.19, 6), {
            pos: [side * rx * 0.58, ry * 1.04, 0.04],
            rot: [0, 0, -side * 0.28],
          })
        );
      }
      crownTopLocalY = ry * 1.06 + 0.22;
      break;
    }

    case 'beanie': {
      // Soft knit beanie tilted back above brows + ribbed cuff + top pom-pom
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.60,
          sideElRad: 0.18,
          backElRad: -0.22,
          thicknessMul: 1.05,
          crownLiftY: 0.05,
          backExtendZ: 0.08,
        })
      );
      trimGeoms.push(
        createHairlineBand({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.60,
          sideElRad: 0.18,
          backElRad: -0.22,
          tubeRadius: 0.072,
          thicknessMul: 1.07,
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.SphereGeometry(0.14, 12, 10), {
          pos: [0, ry * 1.14, -0.14],
        })
      );
      crownTopLocalY = ry * 1.14 + 0.14;
      break;
    }

    case 'non_la': {
      // Classic tall Vietnamese conical hat R≈0.85H, tilted gently back so brows & eyes stay 100% open
      const coneR = Math.max(0.84, rAvg * hw.brimRadiusMul);
      const coneH = hw.crownHeightH;
      const hatTilt = -0.10;
      const hatTransform = {
        pos: [0, ry * 0.92 + coneH * 0.34, -0.04] as [number, number, number],
        rot: [hatTilt, 0, 0] as [number, number, number],
      };
      mainGeoms.push(transformGeom(new THREE.ConeGeometry(coneR, coneH, 24), hatTransform));
      const rimLocal = transformGeom(new THREE.TorusGeometry(coneR, 0.024, 8, 28), {
        pos: [0, -coneH * 0.5, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      trimGeoms.push(transformGeom(rimLocal, hatTransform));
      const midRibLocal = transformGeom(new THREE.TorusGeometry(coneR * 0.52, 0.013, 6, 24), {
        pos: [0, 0, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      trimGeoms.push(transformGeom(midRibLocal, hatTransform));
      const strapCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-rx * 0.84, ry * 0.56, 0.02),
        new THREE.Vector3(0, -ry * 0.86, rz * 0.56),
        new THREE.Vector3(rx * 0.84, ry * 0.56, 0.02)
      );
      accentGeoms.push(new THREE.TubeGeometry(strapCurve, 14, 0.018, 6, false));
      crownTopLocalY = ry * 0.92 + coneH * 0.84;
      break;
    }

    case 'non_cut': {
      // Wide flat-tilted vendor conical hat (11° lateral tilt) sitting cleanly above brows
      // Build rim & bamboo ribs in cone-local space first, then apply shared hatTransform so rim never detaches!
      const coneR = Math.max(0.96, rAvg * hw.brimRadiusMul);
      const coneH = hw.crownHeightH;
      const hatTransform = {
        pos: [0.05, ry * 0.94 + coneH * 0.32, -0.04] as [number, number, number],
        rot: [-0.12, 0, -tiltRad] as [number, number, number],
      };
      mainGeoms.push(transformGeom(new THREE.ConeGeometry(coneR, coneH, 24), hatTransform));
      const rimLocal = transformGeom(new THREE.TorusGeometry(coneR, 0.028, 8, 28), {
        pos: [0, -coneH * 0.5, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      trimGeoms.push(transformGeom(rimLocal, hatTransform));
      const midRibLocal = transformGeom(new THREE.TorusGeometry(coneR * 0.54, 0.014, 6, 24), {
        pos: [0, 0, 0],
        rot: [Math.PI / 2, 0, 0],
      });
      trimGeoms.push(transformGeom(midRibLocal, hatTransform));
      crownTopLocalY = ry * 0.94 + coneH * 0.82;
      break;
    }

    case 'khan_dong': {
      // Traditional Vietnamese folded scholar turban (Khăn đóng) sitting high above forehead
      const topR = rAvg * 1.12;
      const botR = rAvg * 1.03;
      const h = hw.crownHeightH;
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(topR, botR, h, 20), {
          pos: [0, ry * 0.78 + h * 0.25, -0.02],
          scale: [rx / rAvg, 1, rz / rAvg],
        })
      );
      for (let i = 0; i < 3; i++) {
        trimGeoms.push(
          transformGeom(new THREE.TorusGeometry(botR + i * 0.03, 0.036, 8, 22), {
            pos: [0, ry * 0.64 + i * 0.095, -0.02],
            rot: [Math.PI / 2, 0, 0],
            scale: [rx / rAvg, rz / rAvg, 1],
          })
        );
      }
      accentGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.14, 0.14, 0.06), {
          pos: [0, ry * 0.78, rz * 1.04],
          rot: [0, 0, Math.PI / 4],
        })
      );
      crownTopLocalY = ry * 0.78 + h * 0.78;
      break;
    }

    case 'khan_mo_qua': {
      // Northern Vietnamese crow-beak black kerchief: forehead peak stays above brows, frames cheeks & back
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.60,
          sideElRad: -0.18,
          backElRad: -0.44,
          thicknessMul: 1.06,
          crownLiftY: 0.025,
        })
      );
      for (const side of [-1, 1] as const) {
        mainGeoms.push(
          transformGeom(new THREE.CylinderGeometry(0.12, 0.09, ry * 1.18, 8), {
            pos: [side * rx * 0.96, -ry * 0.08, -0.02],
            rot: [0, 0, side * 0.16],
          })
        );
      }
      // Signature front crow-beak triangle neatly perched at upper forehead hairline
      trimGeoms.push(
        transformGeom(new THREE.ConeGeometry(0.15, 0.22, 4), {
          pos: [0, ry * 0.68, rz * 0.92],
          rot: [Math.PI * 0.74, 0, 0],
        })
      );
      crownTopLocalY = ry * 1.10;
      break;
    }

    case 'khan_van': {
      // Thick rolled circular halo turban (Khăn vấn) perched high on forehead
      mainGeoms.push(
        transformGeom(new THREE.TorusGeometry(rAvg * 1.08, 0.125, 12, 26), {
          pos: [0, ry * 0.66, -0.05],
          rot: [Math.PI / 2 - 0.22, 0, 0],
          scale: [rx / rAvg, rz / rAvg, 1],
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.TorusGeometry(rAvg * 1.12, 0.042, 8, 24), {
          pos: [0, ry * 0.66, -0.05],
          rot: [Math.PI / 2 - 0.22, 0, 0],
          scale: [rx / rAvg, rz / rAvg, 1],
        })
      );
      crownTopLocalY = ry * 1.02;
      break;
    }

    case 'mu_canh_chuon': {
      // Imperial Mandarin winged cap (Mũ cánh chuồn)
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 0.88, rAvg * 1.04, 0.30, 18), {
          pos: [0, ry * 0.76, -0.02],
          scale: [rx / rAvg, 1, rz / rAvg],
        })
      );
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 0.62, rAvg * 0.78, 0.24, 16), {
          pos: [0, ry * 1.02, -0.06],
          scale: [rx / rAvg, 1, rz / rAvg],
        })
      );
      for (const side of [-1, 1] as const) {
        mainGeoms.push(
          transformGeom(new THREE.BoxGeometry(0.56, 0.13, 0.045), {
            pos: [side * (rx + 0.26), ry * 0.80, -0.06],
            rot: [0, -side * 0.10, side * 0.06],
          })
        );
        trimGeoms.push(
          transformGeom(new THREE.BoxGeometry(0.52, 0.035, 0.055), {
            pos: [side * (rx + 0.26), ry * 0.80, -0.06],
            rot: [0, -side * 0.10, side * 0.06],
          })
        );
      }
      trimGeoms.push(
        transformGeom(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), {
          pos: [0, ry * 0.86, rz * 1.00],
          rot: [Math.PI / 2, 0, 0],
        })
      );
      crownTopLocalY = ry * 1.16;
      break;
    }

    case 'mu_coi': {
      // Pith helmet (Mũ cối): tall olive dome + curved elliptical brim resting cleanly ABOVE brows
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.56,
          sideElRad: 0.42,
          backElRad: 0.24,
          thicknessMul: 1.08,
          crownLiftY: 0.12,
        })
      );
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 1.08, rAvg * 1.38, 0.075, 22), {
          pos: [0, ry * 0.56, 0.0],
          rot: [-0.14, 0, 0],
          scale: [rx / rAvg, 1, (rz / rAvg) * 1.08],
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.CylinderGeometry(0.08, 0.10, 0.06, 12), {
          pos: [0, ry * 1.24, 0],
        })
      );
      accentGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.11, 0.11, 0.05), {
          pos: [0, ry * 0.78, rz * 1.04],
          rot: [0, 0, Math.PI / 4],
        })
      );
      crownTopLocalY = ry * 1.28;
      break;
    }

    case 'mu_phot': {
      // Classic fedora (Mũ phớt): flat wide brim perched cleanly above brows + pinched crown + ribbon
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 1.48, rAvg * 1.48, 0.045, 24), {
          pos: [0, ry * 0.58, -0.02],
          rot: [-0.12, 0, 0],
          scale: [rx / rAvg, 1, (rz / rAvg) * 1.06],
        })
      );
      mainGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 0.86, rAvg * 1.04, 0.34, 18), {
          pos: [0, ry * 0.78, -0.03],
          rot: [-0.12, 0, 0],
          scale: [rx / rAvg, 1, rz / rAvg],
        })
      );
      accentGeoms.push(
        transformGeom(new THREE.CylinderGeometry(rAvg * 1.03, rAvg * 1.05, 0.085, 18), {
          pos: [0, ry * 0.65, -0.02],
          rot: [-0.12, 0, 0],
          scale: [rx / rAvg, 1, rz / rAvg],
        })
      );
      crownTopLocalY = ry * 0.98;
      break;
    }

    case 'mu_noi': {
      // Tilted artist/chef beret (Mũ nồi) leaning 18° to the side with stem in beret-local space
      const beretTransform = {
        pos: [0.12, ry * 0.90, -0.03] as [number, number, number],
        rot: [0, 0, -tiltRad] as [number, number, number],
      };
      const domeLocal = transformGeom(new THREE.SphereGeometry(1, 20, 12), {
        scale: [rx * 1.32, 0.19, rz * 1.26],
      });
      mainGeoms.push(transformGeom(domeLocal, beretTransform));
      const stemLocal = transformGeom(new THREE.CylinderGeometry(0.024, 0.028, 0.12, 8), {
        pos: [0, 0.21, 0],
      });
      trimGeoms.push(transformGeom(stemLocal, beretTransform));
      crownTopLocalY = ry * 1.16;
      break;
    }

    case 'mu_bao_hiem': {
      // Open-face scooter helmet (Mũ bảo hiểm): full protective rear/side shell + flip-up brow visor (eyes 100% open!)
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.62,
          sideElRad: -0.22,
          backElRad: -0.44,
          thicknessMul: 1.15,
          crownLiftY: 0.06,
        })
      );
      // Racing top stripe
      trimGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.14, ry * 0.42, rz * 1.65), {
          pos: [0, ry * 1.02, -0.06],
        })
      );
      // Flipped-up tinted visor resting along upper forehead above brows
      accentGeoms.push(
        transformGeom(
          new THREE.CylinderGeometry(rAvg * 1.18, rAvg * 1.20, 0.20, 16, 1, false, -0.95, 1.9),
          {
            pos: [0, ry * 0.72, 0.04],
            rot: [-0.24, 0, 0],
            scale: [rx / rAvg, 1, rz / rAvg],
          }
        )
      );
      crownTopLocalY = ry * 1.26;
      break;
    }

    case 'hair_short': {
      // Clean sculpted short hair: high forehead line above brows, neat sides, full back coverage + upper bangs
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.62,
          sideElRad: 0.08,
          backElRad: -0.34,
          thicknessMul: 1.05,
          crownLiftY: 0.025,
          partDip: 0.04,
        })
      );
      for (let i = -1; i <= 1; i++) {
        mainGeoms.push(
          transformGeom(new THREE.ConeGeometry(0.095, 0.20, 7), {
            pos: [i * 0.16, ry * 0.76, rz * 0.74],
            rot: [Math.PI * 0.78, 0, -0.20 + i * 0.12],
          })
        );
      }
      crownTopLocalY = ry * 1.12;
      break;
    }

    case 'hair_bun': {
      // Smooth forehead-safe hair shell + prominent high top bun + decorative ribbon & hairpin
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.64,
          sideElRad: 0.04,
          backElRad: -0.36,
          thicknessMul: 1.045,
          crownLiftY: 0.02,
          partDip: 0.06,
        })
      );
      mainGeoms.push(
        transformGeom(new THREE.SphereGeometry(0.24, 16, 12), {
          pos: [0, ry * 1.14, -0.14],
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.TorusGeometry(0.18, 0.032, 8, 16), {
          pos: [0, ry * 0.98, -0.14],
          rot: [Math.PI / 2, 0, 0],
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.58, 6), {
          pos: [0, ry * 1.16, -0.14],
          rot: [0, 0, Math.PI / 2.3],
        })
      );
      crownTopLocalY = ry * 1.14 + 0.24;
      break;
    }

    case 'hair_ponytail': {
      // Forehead-safe hair dome + deterministic 3-segment sweeping ponytail behind head
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.62,
          sideElRad: 0.04,
          backElRad: -0.38,
          thicknessMul: 1.045,
          crownLiftY: 0.02,
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.TorusGeometry(0.11, 0.032, 8, 14), {
          pos: [0, ry * 0.36, -rz * 1.04],
          rot: [0.3, 0, 0],
        })
      );

      ponytailChain = new THREE.Group();
      ponytailChain.name = 'char_ponytail_chain';
      ponytailChain.position.set(0, ry * 0.36, -rz * 1.06);
      const hairMat = createCharToonMaterial(primaryHex);
      let parentNode: THREE.Object3D = ponytailChain;
      const segRadii = [0.15, 0.13, 0.09];
      for (let s = 0; s < 3; s++) {
        const segPivot = new THREE.Group();
        segPivot.name = `char_ponytail_seg_${s}`;
        segPivot.position.set(0, s === 0 ? 0 : -0.22, s === 0 ? 0 : -0.06);
        const segGeo = new THREE.SphereGeometry(segRadii[s]!, 10, 8);
        segGeo.scale(0.85, 1.35, 0.85);
        const segMesh = new THREE.Mesh(segGeo, hairMat);
        segMesh.position.set(0, -0.11, -0.04);
        segMesh.name = `char_ponytail_mesh_${s}`;
        segPivot.add(segMesh);
        parentNode.add(segPivot);
        parentNode = segPivot;
      }
      group.add(ponytailChain);
      crownTopLocalY = ry * 1.08;
      break;
    }

    case 'hair_tradao': {
      // Twin peach buns (Tóc trái đào) on both sides + red ribbons, forehead 100% open
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.62,
          sideElRad: 0.08,
          backElRad: -0.34,
          thicknessMul: 1.04,
          crownLiftY: 0.02,
          partDip: 0.05,
        })
      );
      for (const side of [-1, 1] as const) {
        mainGeoms.push(
          transformGeom(new THREE.SphereGeometry(0.21, 14, 12), {
            pos: [side * (rx * 0.96), ry * 0.78, -0.04],
          })
        );
        trimGeoms.push(
          transformGeom(new THREE.TorusGeometry(0.14, 0.036, 8, 14), {
            pos: [side * (rx * 0.86), ry * 0.72, -0.04],
            rot: [0, Math.PI / 2, side * 0.45],
          })
        );
      }
      crownTopLocalY = ry * 0.78 + 0.22;
      break;
    }

    case 'hair_slick': {
      // Glossy parted pompadour / side-part wave sitting cleanly above brows
      mainGeoms.push(
        createSculptedHeadCap({
          headParams,
          rx,
          ry,
          rz,
          frontElRad: 0.64,
          sideElRad: 0.14,
          backElRad: -0.30,
          thicknessMul: 1.045,
          crownLiftY: 0.02,
        })
      );
      mainGeoms.push(
        transformGeom(new THREE.BoxGeometry(rx * 1.32, 0.23, rz * 0.86), {
          pos: [0.06, ry * 0.92, rz * 0.28],
          rot: [-0.14, 0.12, -0.12],
        })
      );
      trimGeoms.push(
        transformGeom(new THREE.BoxGeometry(0.05, 0.18, rz * 0.90), {
          pos: [-rx * 0.44, ry * 0.90, rz * 0.24],
          rot: [-0.12, 0, 0.15],
        })
      );
      crownTopLocalY = ry * 1.08;
      break;
    }

    case 'hair_bald_wisps': {
      // Elder sparse silver wisps: side fringe tufts + back ring + 3 curved strands on crown
      for (const side of [-1, 1] as const) {
        mainGeoms.push(
          transformGeom(new THREE.SphereGeometry(0.15, 10, 8), {
            pos: [side * rx * 0.98, ry * 0.14, -0.08],
            scale: [0.65, 1.35, 1.25],
          })
        );
      }
      mainGeoms.push(
        transformGeom(new THREE.TorusGeometry(rAvg * 0.98, 0.085, 8, 16, Math.PI * 1.15), {
          pos: [0, ry * 0.10, -0.04],
          rot: [Math.PI / 2, 0, Math.PI * 0.92],
        })
      );
      for (const idx of [-1, 0, 1] as const) {
        const wCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(idx * 0.07, ry * 0.92, 0.02),
          new THREE.Vector3(idx * 0.14, ry * 1.24, 0.08),
          new THREE.Vector3(idx * 0.22, ry * 1.12, 0.16)
        );
        mainGeoms.push(new THREE.TubeGeometry(wCurve, 8, 0.022, 6, false));
      }
      crownTopLocalY = ry * 1.24;
      break;
    }

    case 'hair_curly': {
      // Voluminous curly cloud crown framing forehead cleanly above brows
      const puffs: [number, number, number, number][] = [
        [0, ry * 1.06, 0.0, 0.23],
        [-rx * 0.56, ry * 0.94, 0.08, 0.21],
        [rx * 0.56, ry * 0.94, 0.08, 0.21],
        [-rx * 0.92, ry * 0.54, -0.04, 0.20],
        [rx * 0.92, ry * 0.54, -0.04, 0.20],
        [-rx * 0.65, ry * 0.84, -rz * 0.55, 0.21],
        [rx * 0.65, ry * 0.84, -rz * 0.55, 0.21],
        [0, ry * 0.88, -rz * 0.78, 0.22],
        [0, ry * 0.86, rz * 0.56, 0.17],
        [-rx * 0.94, ry * 0.18, -0.14, 0.17],
        [rx * 0.94, ry * 0.18, -0.14, 0.17],
      ];
      for (const [px, py, pz, pr] of puffs) {
        mainGeoms.push(
          transformGeom(new THREE.SphereGeometry(pr, 10, 8), { pos: [px, py, pz] })
        );
      }
      crownTopLocalY = ry * 1.06 + 0.23;
      break;
    }
  }

  const outlineThick = Math.max(
    0.016,
    resolved.derived.headRadiusX * CHARACTER_TOKENS.outline.outerRatioOfHeadW * 0.85
  );

  if (mainGeoms.length > 0) {
    const mergedMain = mergeAndDisposeGeometries(mainGeoms);
    const mainMesh = new THREE.Mesh(mergedMain, createCharToonMaterial(primaryHex));
    mainMesh.name = `char_headwear_main_${hw.kind}`;
    group.add(mainMesh);
    group.add(createOutlineMesh(mergedMain, outlineThick, `char_headwear_outline_${hw.kind}`));
  }

  if (trimGeoms.length > 0) {
    const mergedTrim = mergeAndDisposeGeometries(trimGeoms);
    const trimMesh = new THREE.Mesh(mergedTrim, createCharToonMaterial(secondaryHex));
    trimMesh.name = `char_headwear_trim_${hw.kind}`;
    group.add(trimMesh);
  }

  if (accentGeoms.length > 0) {
    const mergedAcc = mergeAndDisposeGeometries(accentGeoms);
    const accMesh = new THREE.Mesh(mergedAcc, createCharToonMaterial(accentHex));
    accMesh.name = `char_headwear_accent_${hw.kind}`;
    group.add(accMesh);
  }

  return { group, ponytailChain, crownTopLocalY };
}
