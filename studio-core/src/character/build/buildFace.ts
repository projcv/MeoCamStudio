/**
 * BUILDER 6.3–6.6 — SURFACE-MAPPED FACE RIG
 * Places 9 eyeStyles, 7 brows, 8 expressions, 9 visemes, and optional cat whiskers
 * directly on the deformed head surface via `projectSurface` (zero floating/clipping).
 * Preserves 2D-on-3D face slide (>35° yaw) and Gate G12 contrast across all 6 skin tones.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FACE_TOKENS } from '../../tokens/face';
import { EXPRESSIONS_REGISTRY } from '../registry/expressions';
import { evaluateG12EyeContrast } from '../registry/palettes';
import { VISEMES_REGISTRY } from '../registry/visemes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import type { CharacterExpressionId, VisemeId } from '../spec/CharacterSpec';
import type { BuiltHead } from './buildHead';

export interface BuiltFace {
  readonly group: THREE.Group;
  readonly applyState: (opts: {
    expression: CharacterExpressionId;
    viseme: VisemeId;
    headYawRelativeToCameraDeg?: number;
    frame?: number;
    blinkClosed?: boolean;
  }) => {
    slideDeg: number;
    farEyeHidden: boolean;
    g12Contrast: number;
  };
}

function orientToNormal(obj: THREE.Object3D, normal: THREE.Vector3): void {
  const target = obj.position.clone().add(normal);
  obj.lookAt(target);
}

function makeFlatMat(color: string, side: THREE.Side = THREE.FrontSide): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    side,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

export function buildFace(resolved: ResolvedCharacterSpec, builtHead: BuiltHead): BuiltFace {
  const group = new THREE.Group();
  group.name = 'face_surface_group';

  const eyeParams = resolved.eye.params;
  const browParams = resolved.brow.params;
  const headScaleMul = resolved.body.params.headScaleMul;
  const g12 = evaluateG12EyeContrast(resolved.spec.palette.skin, eyeParams.kind);

  const inkMat = makeFlatMat('#14100e', THREE.DoubleSide);
  const whiteMat = makeFlatMat('#ffffff', THREE.DoubleSide);
  const tongueMat = makeFlatMat('#e15b64', THREE.DoubleSide);
  const mouthInsideMat = makeFlatMat('#4a1924', THREE.DoubleSide);

  const browColor =
    browParams.colorMode === 'elder_white'
      ? '#dcd8d0'
      : browParams.colorMode === 'secondary'
        ? resolved.spec.palette.secondary
        : '#181412';
  const browMat = makeFlatMat(browColor, THREE.DoubleSide);

  // Compute angular spacing on deformed head
  const eyeAz = Math.atan2(eyeParams.spacing * 0.5, 0.48);
  const eyeEl = -0.05;

  const buildEye = (side: -1 | 1) => {
    const eyeGroup = new THREE.Group();
    eyeGroup.name = side < 0 ? 'eye_L_group' : 'eye_R_group';

    const rx = eyeParams.rx * headScaleMul;
    const ry = eyeParams.ry * headScaleMul;
    const pupilGroup = new THREE.Group();
    pupilGroup.name = side < 0 ? 'pupil_L' : 'pupil_R';

    if (eyeParams.kind === 'arc') {
      // Squint smiling arc (^ ^) — stays an arc under all expressions (Section 6.3!)
      const arcCurve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-rx, -ry * 0.4, 0),
        new THREE.Vector3(0, ry * 1.35, 0),
        new THREE.Vector3(rx, -ry * 0.4, 0)
      );
      const arcMesh = new THREE.Mesh(
        new THREE.TubeGeometry(arcCurve, 10, 0.017 * headScaleMul, 6, false),
        inkMat
      );
      eyeGroup.add(arcMesh);
      // White subtle highlight beneath on dark skin for G12 contrast
      if (g12.usesWhiteSclera) {
        const backing = new THREE.Mesh(
          new THREE.TubeGeometry(arcCurve, 8, 0.024 * headScaleMul, 6, false),
          whiteMat
        );
        backing.position.z = -0.004;
        eyeGroup.add(backing);
      }
    } else if (eyeParams.kind === 'dot') {
      // On tan/brown/deep skin, add crisp white sclera ring behind ink dot so G12 >= 4.5:1!
      if (g12.usesWhiteSclera) {
        const ring = new THREE.Mesh(new THREE.CircleGeometry(rx * 1.55, 16), whiteMat);
        ring.position.z = -0.002;
        eyeGroup.add(ring);
      }
      const dot = new THREE.Mesh(new THREE.CircleGeometry(rx, 16), inkMat);
      pupilGroup.add(dot);
      const glint = new THREE.Mesh(new THREE.CircleGeometry(rx * 0.28, 10), whiteMat);
      glint.position.set(rx * 0.26, ry * 0.26, 0.004);
      pupilGroup.add(glint);
      eyeGroup.add(pupilGroup);
    } else {
      // oval / halfLid / ring
      const isHalfLid = eyeParams.kind === 'halfLid';
      const scleraGeom = isHalfLid
        ? new THREE.CircleGeometry(1, 16, Math.PI, Math.PI)
        : new THREE.CircleGeometry(1, 16);
      scleraGeom.scale(rx, ry, 1);
      const sclera = new THREE.Mesh(scleraGeom, whiteMat);
      eyeGroup.add(sclera);

      // Dark outer rim ring + lidLine + eyelashes merged into 1 single indexed ink Mesh per eye!
      const eyeInkParts: THREE.BufferGeometry[] = [];
      const rimGeom = isHalfLid
        ? new THREE.RingGeometry(0.92, 1.08, 16, 1, Math.PI, Math.PI)
        : new THREE.RingGeometry(0.92, 1.08, 16);
      rimGeom.scale(rx, ry, 1);
      rimGeom.translate(0, 0, 0.002);
      eyeInkParts.push(rimGeom);

      const pRad = Math.min(rx, ry) * eyeParams.pupilRatio;
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(pRad, 12), inkMat);
      pupil.position.set(0, isHalfLid ? -ry * 0.32 : 0, 0.005);
      pupilGroup.add(pupil);

      const glint = new THREE.Mesh(new THREE.CircleGeometry(pRad * 0.34, 8), whiteMat);
      glint.position.set(pRad * 0.30, (isHalfLid ? -ry * 0.32 : 0) + pRad * 0.32, 0.008);
      pupilGroup.add(glint);
      eyeGroup.add(pupilGroup);

      // Heavy upper eyelid crease for half_lid (clean half-circle sclera, zero floating skin rectangle!)
      if (isHalfLid) {
        const lidLineGeo = new THREE.PlaneGeometry(rx * 2.25, 0.024 * headScaleMul);
        lidLineGeo.translate(0, 0.006, 0.011);
        eyeInkParts.push(lidLineGeo);
      } else if (eyeParams.lidLine) {
        const lidLineGeo = new THREE.PlaneGeometry(rx * 2.30, 0.022 * headScaleMul);
        lidLineGeo.translate(0, ry * 0.94, 0.010);
        eyeInkParts.push(lidLineGeo);
      }

      // Expressive curved eyelashes (lash_soft)
      if (eyeParams.lashes > 0) {
        const archGeo = new THREE.RingGeometry(0.84, 1.24, 14, 1, 0, Math.PI);
        archGeo.scale(rx * 1.05, ry * 1.05, 1);
        archGeo.translate(0, 0, 0.010);
        eyeInkParts.push(archGeo);
        for (let l = 0; l < eyeParams.lashes; l++) {
          const lashGeo = new THREE.PlaneGeometry(0.118 * headScaleMul, 0.034 * headScaleMul);
          lashGeo.rotateZ(side * (0.58 - l * 0.28));
          lashGeo.translate(side * (rx * 1.08 + l * 0.028), ry * (0.74 - l * 0.30), 0.011);
          eyeInkParts.push(lashGeo);
        }
      }

      const preppedInk = eyeInkParts.map((g) => {
        if (!g.getAttribute('normal')) g.computeVertexNormals();
        if (!g.getAttribute('uv')) {
          g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
        }
        return g;
      });
      const mergedInk = mergeGeometries(preppedInk, false);
      for (const g of preppedInk) g.dispose();
      if (mergedInk) {
        eyeGroup.add(new THREE.Mesh(mergedInk, inkMat));
      }
    }

    const baseTiltRad = THREE.MathUtils.degToRad(side * eyeParams.tiltDeg);
    eyeGroup.userData = { side, baseTiltRad, pupilGroup };
    return { eyeGroup, pupilGroup, baseTiltRad };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);
  group.add(leftEye.eyeGroup, rightEye.eyeGroup);

  // Build Brows (7 styles)
  const buildBrow = (side: -1 | 1) => {
    const bGroup = new THREE.Group();
    bGroup.name = side < 0 ? 'brow_L_group' : 'brow_R_group';
    if (browParams.visible) {
      const len = browParams.length * headScaleMul;
      const thick = browParams.thickness * headScaleMul;
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(-len * 0.5, -browParams.archLift * 0.55 * headScaleMul, 0),
        new THREE.Vector3(0, browParams.archLift * 1.95 * headScaleMul, 0),
        new THREE.Vector3(len * 0.5, -browParams.archLift * 0.55 * headScaleMul, 0)
      );
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, thick * 0.5, 6, false), browMat);
      bGroup.add(mesh);
    }
    return bGroup;
  };

  const leftBrow = buildBrow(-1);
  const rightBrow = buildBrow(1);
  group.add(leftBrow, rightBrow);

  // Mouth container (rebuilt dynamically from viseme + expression curve)
  const mouthGroup = new THREE.Group();
  mouthGroup.name = 'mouth_group';
  group.add(mouthGroup);

  // Optional Cat Whiskers (`catFeatures.whiskers` — merged into 1 draw call!)
  const whiskersGroup = new THREE.Group();
  whiskersGroup.name = 'cat_whiskers_group';
  if (resolved.spec.catFeatures.whiskers) {
    const whiskerGeos: THREE.BufferGeometry[] = [];
    const dummy = new THREE.Object3D();
    for (const side of [-1, 1] as const) {
      for (let w = -1; w <= 1; w++) {
        const az = side * 0.62;
        const el = -0.22 + w * 0.11;
        const proj = builtHead.projectSurface(az, el, 0.019);
        const wGeo = new THREE.PlaneGeometry(0.16 * headScaleMul, 0.013 * headScaleMul);
        dummy.position.copy(proj.position);
        orientToNormal(dummy, proj.normal);
        dummy.rotateZ(side * w * 0.14);
        dummy.updateMatrix();
        wGeo.applyMatrix4(dummy.matrix);
        whiskerGeos.push(wGeo);
      }
    }
    const mergedW = mergeGeometries(whiskerGeos, false);
    for (const g of whiskerGeos) g.dispose();
    if (mergedW) {
      whiskersGroup.add(new THREE.Mesh(mergedW, inkMat));
    }
  }
  group.add(whiskersGroup);

  // Helper to rebuild mouth meshes for any viseme + expression curve
  const rebuildMouth = (visemeId: VisemeId, curveAmt: number, wavy: boolean) => {
    while (mouthGroup.children.length > 0) {
      const ch = mouthGroup.children.pop()!;
      if (ch instanceof THREE.Mesh) ch.geometry.dispose();
    }
    const vp = VISEMES_REGISTRY.getOrThrow(visemeId).params;
    const w = vp.width * headScaleMul;
    const openH = vp.open * 0.16 * headScaleMul;

    if (vp.open <= 0.05) {
      // Closed / pressed / curved mouth line
      const pts: THREE.Vector3[] = [];
      const segs = wavy ? 8 : 6;
      for (let i = 0; i <= segs; i++) {
        const u = (i / segs) * 2 - 1;
        const smileY = curveAmt * 0.055 * headScaleMul * (u * u - 0.5);
        const waveY = wavy ? Math.sin(u * Math.PI * 2.5) * 0.014 * headScaleMul : 0;
        pts.push(new THREE.Vector3(u * w * (vp.lipPinch > 0.5 ? 0.72 : 0.62), smileY + waveY, 0));
      }
      const lineCurve = new THREE.CatmullRomCurve3(pts);
      const thick = (vp.lipPinch > 0.5 ? 0.032 : 0.014) * headScaleMul;
      mouthGroup.add(new THREE.Mesh(new THREE.TubeGeometry(lineCurve, 12, thick, 6, false), inkMat));
    } else {
      // Open viseme cavity (AH, EH, IH, OH, UW, FV, LTH)
      const rx = Math.max(0.068 * headScaleMul, w * (0.56 + (1 - vp.round) * 0.24));
      const ry = Math.max(0.032 * headScaleMul, openH * (0.68 + vp.round * 0.38));

      const cavityGeom = new THREE.CircleGeometry(1, 16);
      cavityGeom.scale(rx, ry, 1);
      const cavity = new THREE.Mesh(cavityGeom, mouthInsideMat);
      mouthGroup.add(cavity);

      const borderGeom = new THREE.RingGeometry(0.88, 1.08, 16);
      borderGeom.scale(rx, ry, 1);
      const border = new THREE.Mesh(borderGeom, inkMat);
      border.position.z = 0.002;
      mouthGroup.add(border);

      if (vp.teeth > 0.2) {
        const teethH = ry * 0.42 * vp.teeth;
        const teeth = new THREE.Mesh(new THREE.PlaneGeometry(rx * 1.48, teethH), whiteMat);
        teeth.position.set(0, ry * 0.52 - teethH * 0.3, 0.004);
        mouthGroup.add(teeth);
      }

      if (vp.tongue > 0.2) {
        const tongueGeom = new THREE.CircleGeometry(1, 12);
        tongueGeom.scale(rx * 0.68, ry * 0.46 * vp.tongue, 1);
        const tongue = new THREE.Mesh(tongueGeom, tongueMat);
        tongue.position.set(0, -ry * 0.44, 0.004);
        mouthGroup.add(tongue);
      }
    }
  };

  const applyState = (opts: {
    expression: CharacterExpressionId;
    viseme: VisemeId;
    headYawRelativeToCameraDeg?: number;
    frame?: number;
    blinkClosed?: boolean;
  }) => {
    const exp = EXPRESSIONS_REGISTRY.getOrThrow(opts.expression).params;
    const yawDeg = opts.headYawRelativeToCameraDeg ?? 0;
    const absYaw = Math.abs(yawDeg);
    const frame = opts.frame ?? 0;

    // 2D-on-3D face slide cheat when camera yaw exceeds 35 deg (Gate C10!)
    let slideDeg = 0;
    if (absYaw > FACE_TOKENS.faceCheat.yawThresholdDeg) {
      const ratio = Math.min(1, (absYaw - FACE_TOKENS.faceCheat.yawThresholdDeg) / 45);
      slideDeg = Math.sign(yawDeg) * ratio * FACE_TOKENS.faceCheat.maxSlideDeg;
    }
    const slideRad = THREE.MathUtils.degToRad(slideDeg);
    const farEyeHidden = absYaw > FACE_TOKENS.faceCheat.farEyeHideYawDeg;

    // Deterministic scared tremble (no Math.random!)
    const trembleX = exp.trembleAmp > 0 ? Math.sin(frame * 1.9) * exp.trembleAmp : 0;
    const trembleY = exp.trembleAmp > 0 ? Math.cos(frame * 2.3) * exp.trembleAmp * 0.6 : 0;

    // Update skin angry tint dynamically
    const skinCol = new THREE.Color(builtHead.baseSkinHex);
    if (exp.angrySkinTintRatio > 0) {
      skinCol.lerp(new THREE.Color(exp.angrySkinHex), exp.angrySkinTintRatio);
    }
    builtHead.headMaterial.color.copy(skinCol);

    // Position Eyes on deformed head surface
    for (const [side, eyeObj] of [
      [-1, leftEye],
      [1, rightEye],
    ] as const) {
      const isFar = (yawDeg > 0 && side < 0) || (yawDeg < 0 && side > 0);
      eyeObj.eyeGroup.visible = !(farEyeHidden && isFar);
      const farShrink =
        absYaw > FACE_TOKENS.faceCheat.yawThresholdDeg && isFar
          ? 1 - FACE_TOKENS.faceCheat.farEyeShrinkRatio
          : 1;

      const proj = builtHead.projectSurface(side * eyeAz + slideRad + trembleX, eyeEl + trembleY, 0.020);
      eyeObj.eyeGroup.position.copy(proj.position);
      orientToNormal(eyeObj.eyeGroup, proj.normal);
      eyeObj.eyeGroup.rotateZ(eyeObj.baseTiltRad);

      const scaleY = opts.blinkClosed ? 0.12 : eyeParams.kind === 'arc' ? 1.0 : exp.lidOpen;
      eyeObj.eyeGroup.scale.set(farShrink, scaleY, 1);

      eyeObj.pupilGroup.scale.setScalar(exp.pupilMul);
      eyeObj.pupilGroup.position.set(
        exp.gazeOffset[0] * eyeParams.rx * 0.65,
        exp.gazeOffset[1] * eyeParams.ry * 0.55,
        0
      );
    }

    // Position Brows on deformed head surface
    const browShift =
      browParams.baseAngleDeg <= -15 ? -0.042 : browParams.baseAngleDeg >= 15 ? 0.036 : 0;
    const angleBoost = Math.abs(browParams.baseAngleDeg) >= 15 ? 1.28 : 1.0;
    const browBaseEl = 0.26 + (browParams.archLift > 0.025 ? 0.055 : 0) + browShift;
    for (const [side, browObj, bY, bAng] of [
      [-1, leftBrow, exp.browYL, exp.browAngleL],
      [1, rightBrow, exp.browYR, exp.browAngleR],
    ] as const) {
      const proj = builtHead.projectSurface(
        side * eyeAz + slideRad + trembleX,
        browBaseEl + bY * 0.18 + trembleY,
        0.025
      );
      browObj.position.copy(proj.position);
      orientToNormal(browObj, proj.normal);
      browObj.rotateZ(THREE.MathUtils.degToRad(side * (browParams.baseAngleDeg * angleBoost + bAng)));
    }

    // Position Mouth on deformed head surface
    const effectiveViseme: VisemeId =
      opts.viseme !== 'rest' ? opts.viseme : exp.defaultViseme;
    rebuildMouth(effectiveViseme, exp.mouthCurve, exp.wavyMouth);
    const mouthProj = builtHead.projectSurface(
      slideRad + exp.mouthOffsetX * 1.4 + trembleX,
      -0.42 + trembleY,
      0.022
    );
    mouthGroup.position.copy(mouthProj.position);
    orientToNormal(mouthGroup, mouthProj.normal);

    return { slideDeg, farEyeHidden, g12Contrast: g12.contrast };
  };

  // Initialize with resolved spec's expression & viseme immediately
  applyState({
    expression: resolved.spec.expression,
    viseme: resolved.spec.viseme,
    headYawRelativeToCameraDeg: 0,
    frame: 0,
  });

  return { group, applyState };
}
