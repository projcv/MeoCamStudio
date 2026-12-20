/**
 * BUILDER 6.1b & 6.9 — ADAPTIVE LIMBS, 6 SCULPTED HAND GEOMETRIES & 6 FOOTWEAR GEOMETRIES
 * Limbs emerge organically from torso shoulders with shoulder caps, perpendicular cuffs,
 * zero boot/trouser Z-fighting, merged low-draw-call sub-geometries, and strict y=0 grounding.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { createCharacterToonMat } from './toonHelpers';

export interface BuiltLimbs {
  readonly armsGroup: THREE.Group;
  readonly legsGroup: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly leftElbowPivot: THREE.Group;
  readonly rightElbowPivot: THREE.Group;
  readonly leftHandGroup: THREE.Group;
  readonly rightHandGroup: THREE.Group;
  readonly leftLegPivot: THREE.Group;
  readonly rightLegPivot: THREE.Group;
  readonly leftKneePivot: THREE.Group;
  readonly rightKneePivot: THREE.Group;
  readonly leftFootGroup: THREE.Group;
  readonly rightFootGroup: THREE.Group;
  readonly leftSleeveGroup: THREE.Group;
  readonly rightSleeveGroup: THREE.Group;
}

const UP_VEC = new THREE.Vector3(0, 1, 0);

/** Normalizes and merges an array of BufferGeometries safely into 1 low-vertex draw call (fast O(N)) */
function mergeParts(geoms: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const allIndexed = geoms.every((g) => g.index !== null);
  const prepped = geoms.map((g) => {
    const out = allIndexed ? g.clone() : (g.index ? g.toNonIndexed() : g.clone());
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    if (!out.getAttribute('uv')) {
      const count = out.getAttribute('position').count;
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    g.dispose();
    return out;
  });
  const merged = mergeGeometries(prepped, false);
  for (const p of prepped) p.dispose();
  if (!merged) {
    throw new Error('[buildLimbs] Failed to merge geometries');
  }
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function buildHandGeometryGroup(
  resolved: ResolvedCharacterSpec,
  side: -1 | 1
): THREE.Group {
  const g = new THREE.Group();
  g.name = side < 0 ? 'hand_L_group' : 'hand_R_group';

  const { palmScale, thumbAngleDeg, fingerMode } = resolved.hands.params;
  const r = 0.072 * resolved.derived.limbScale;
  const skinMat = createCharacterToonMat(resolved.spec.palette.skin);
  const parts: THREE.BufferGeometry[] = [];

  // Sculpted rounded palm
  const palmGeom = new THREE.SphereGeometry(r, 8, 6);
  palmGeom.scale(palmScale[0], palmScale[1], palmScale[2]);
  parts.push(palmGeom);

  // Distinct anatomical thumb
  const thumbGeom = new THREE.CapsuleGeometry(r * 0.34, r * 0.56, 3, 6);
  thumbGeom.rotateZ(side * THREE.MathUtils.degToRad(thumbAngleDeg));
  thumbGeom.translate(-side * r * 0.72, r * 0.12, r * 0.30);
  parts.push(thumbGeom);

  // Distinct finger geometry per HandStyleId (all 6 clearly readable, merged into 1 mesh!)
  if (fingerMode === 'mitten') {
    const mitt = new THREE.CapsuleGeometry(r * 0.58, r * 0.45, 3, 6);
    mitt.scale(1.05, 1.0, 0.72);
    mitt.translate(0, -r * 0.62, r * 0.06);
    parts.push(mitt);
  } else if (fingerMode === 'open_splay') {
    for (let f = 0; f < 4; f++) {
      const fGeom = new THREE.CapsuleGeometry(r * 0.22, r * 0.92, 3, 5);
      const spread = (f - 1.5) * 0.34;
      fGeom.rotateZ(spread * 0.52);
      fGeom.translate(spread * r * 1.42, -r * 1.14, r * 0.06);
      parts.push(fGeom);
    }
  } else if (fingerMode === 'index_point') {
    const idxGeom = new THREE.CapsuleGeometry(r * 0.28, r * 1.72, 3, 5);
    idxGeom.rotateX(0.32);
    idxGeom.rotateZ(side * 0.20);
    idxGeom.translate(side * r * 0.18, -r * 1.54, r * 0.26);
    parts.push(idxGeom);
    const curl = new THREE.SphereGeometry(r * 0.68, 6, 6);
    curl.scale(1.05, 0.68, 0.80);
    curl.translate(side * r * 0.20, -r * 0.44, -r * 0.08);
    parts.push(curl);
  } else if (fingerMode === 'fist') {
    const knuckle = new THREE.CapsuleGeometry(r * 0.58, r * 0.95, 3, 6);
    knuckle.rotateZ(Math.PI * 0.5);
    knuckle.translate(0, -r * 0.38, r * 0.22);
    parts.push(knuckle);
  } else if (fingerMode === 'pinch_loop') {
    const ring = new THREE.TorusGeometry(r * 0.88, r * 0.28, 5, 10);
    ring.rotateY(Math.PI * 0.5);
    ring.translate(0, -r * 0.96, r * 0.52);
    parts.push(ring);
    const tip = new THREE.CapsuleGeometry(r * 0.24, r * 0.85, 3, 5);
    tip.rotateZ(side * 0.55);
    tip.translate(side * r * 0.72, -r * 0.65, r * 0.12);
    parts.push(tip);
  } else if (fingerMode === 'grip_wrap') {
    const wrap = new THREE.CylinderGeometry(r * 0.88, r * 0.88, r * 1.52, 8);
    wrap.rotateZ(Math.PI * 0.5);
    wrap.translate(0, -r * 0.36, r * 0.46);
    parts.push(wrap);
  }

  const mergedHand = mergeParts(parts);
  const handMesh = new THREE.Mesh(mergedHand, skinMat);
  handMesh.name = side < 0 ? 'hand_palm_L' : 'hand_palm_R';
  handMesh.castShadow = true;
  g.add(handMesh);

  return g;
}

function buildFootwearGroup(
  resolved: ResolvedCharacterSpec,
  side: -1 | 1,
  effectiveLegR: number
): THREE.Group {
  const g = new THREE.Group();
  g.name = side < 0 ? 'foot_L_group' : 'foot_R_group';

  const fw = resolved.footwear.params;
  const s = resolved.derived.limbScale;
  const footColor =
    fw.colorMode === 'skin'
      ? resolved.spec.palette.skin
      : fw.colorMode === 'secondary'
        ? resolved.spec.palette.secondary
        : (fw.fixedColor ?? '#4a3525');

  const upperMat = createCharacterToonMat(footColor);
  const soleMat = createCharacterToonMat(fw.soleColor);

  const w = fw.footWidth * s;
  const h = fw.soleHeight;
  const len = fw.footLength * s;
  const soleH = fw.hasThickSole ? h * 0.44 : h * 0.30;
  const upperH = Math.max(0.028, h - soleH);

  // Align heel cleanly directly under the leg axis (z = 0) and project toe forward (+z)!
  const heelR = Math.max(w * 0.48, effectiveLegR * 0.92);
  const toeZ = len * 0.46;
  const midZ = len * 0.16;

  // 1. Rounded sculpted sole resting strictly on y = 0..soleH
  const soleParts: THREE.BufferGeometry[] = [];
  const soleMid = new THREE.BoxGeometry(w * 1.04, soleH, len * 0.62);
  soleMid.translate(0, soleH * 0.5, midZ);
  soleParts.push(soleMid);

  const soleHeel = new THREE.CylinderGeometry(heelR * 1.04, heelR * 1.06, soleH, 12);
  soleHeel.translate(0, soleH * 0.5, -len * 0.10);
  soleParts.push(soleHeel);

  const soleToe = new THREE.CylinderGeometry(w * 0.48, w * 0.50, soleH, 12);
  soleToe.scale(1.04, 1, 1.15);
  soleToe.translate(0, soleH * 0.5, toeZ);
  soleParts.push(soleToe);

  // Merge sandal strap directly into soleParts (matching dark leather — saves 2 draw calls!)
  if (fw.hasStrap && resolved.footwear.id === 'sandals') {
    const strapGeo = new THREE.CylinderGeometry(w * 0.52, w * 0.54, upperH * 0.52, 12, 1, false, -Math.PI * 0.5, Math.PI);
    strapGeo.scale(1.06, 1.0, 0.72);
    strapGeo.translate(0, soleH + upperH * 0.72, midZ + len * 0.08);
    soleParts.push(strapGeo);
  }

  // 2. Sculpted upper shoe (heel counter + arched vamp + rounded toe dome + centered boot shaft)
  const upperParts: THREE.BufferGeometry[] = [];

  // Heel counter centered under leg axis (z = 0)
  const heelCyl = new THREE.CylinderGeometry(heelR * 0.96, heelR * 1.02, upperH * 1.05, 12);
  heelCyl.translate(0, soleH + upperH * 0.52, -len * 0.06);
  upperParts.push(heelCyl);

  // Midfoot vamp bridging heel to toe
  const vamp = new THREE.BoxGeometry(w * 0.96, upperH * 0.94, len * 0.56);
  vamp.translate(0, soleH + upperH * 0.47, midZ);
  upperParts.push(vamp);

  // Rounded toe dome
  const toeDome = new THREE.SphereGeometry(w * 0.48, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  toeDome.scale(1.0, (upperH * (fw.hasToeCap ? 1.25 : 1.05)) / Math.max(0.01, w * 0.48), fw.hasToeCap ? 1.48 : 1.12);
  toeDome.translate(0, soleH + 0.002, toeZ - len * 0.04);
  upperParts.push(toeDome);

  // Tall boot shaft / ankle collar centered DEAD-ON leg axis (z = 0!) with outer clearance over trousers
  const shaftR = Math.max(w * 0.49, effectiveLegR + 0.018);
  if (fw.shaftHeight > 0.025) {
    const shaftGeom = new THREE.CylinderGeometry(shaftR * 1.04, shaftR * 0.96, fw.shaftHeight + 0.02, 14);
    shaftGeom.translate(0, h + fw.shaftHeight * 0.5 - 0.015, 0);
    upperParts.push(shaftGeom);
    if (resolved.footwear.id === 'boots_brown') {
      // Sculpted folded leather boot cuff integrated cleanly into upper mesh (zero Z-fighting, saves 2 draw calls!)
      const collarGeo = new THREE.CylinderGeometry(shaftR * 1.13, shaftR * 1.09, 0.048, 14);
      collarGeo.translate(0, h + fw.shaftHeight - 0.015, 0);
      upperParts.push(collarGeo);
    }
  }

  // Merge bare foot into 1 seamless skin mesh; shoes stay 2 crisp meshes (sole + upper)
  if (resolved.footwear.id === 'bare') {
    const bareMerged = mergeParts([...soleParts, ...upperParts]);
    const bareMesh = new THREE.Mesh(bareMerged, upperMat);
    bareMesh.name = side < 0 ? 'foot_upper_L' : 'foot_upper_R';
    bareMesh.castShadow = true;
    g.add(bareMesh);
  } else {
    // Sneakers keep crisp white accent tongue/lace patch merged with white sole
    if (fw.hasStrap && resolved.footwear.id === 'sneakers') {
      const laceGeo = new THREE.CylinderGeometry(w * 0.50, w * 0.52, upperH * 0.48, 10, 1, false, -Math.PI * 0.45, Math.PI * 0.9);
      laceGeo.scale(1.04, 1.0, 0.68);
      laceGeo.translate(0, soleH + upperH * 0.72, midZ + len * 0.08);
      soleParts.push(laceGeo);
    }
    const soleMerged = mergeParts(soleParts);
    const soleMesh = new THREE.Mesh(soleMerged, soleMat);
    soleMesh.name = side < 0 ? 'foot_sole_L' : 'foot_sole_R';
    soleMesh.castShadow = true;
    g.add(soleMesh);

    const upperMerged = mergeParts(upperParts);
    const upperMesh = new THREE.Mesh(upperMerged, upperMat);
    upperMesh.name = side < 0 ? 'foot_upper_L' : 'foot_upper_R';
    upperMesh.castShadow = true;
    g.add(upperMesh);
  }

  return g;
}

export function buildLimbs(resolved: ResolvedCharacterSpec): BuiltLimbs {
  const armsGroup = new THREE.Group();
  armsGroup.name = 'arms_group';
  const legsGroup = new THREE.Group();
  legsGroup.name = 'legs_group';

  const { torsoH, legLen, armLen, soleHeight, limbScale } = resolved.derived;
  const { hipSpacing, shoulderT, profile } = resolved.body.params;
  const shoulderYLocal = torsoH * shoulderT;
  const armR = 0.036 * limbScale;
  const legR = 0.040 * limbScale;
  // Dynamically compute torso radius at shoulder height so upper arm root ALWAYS embeds inside torso edge
  const torsoRAtShoulder = sampleBodyProfileRadius(profile, shoulderT) * 0.94;
  const shoulderX = Math.max(0.18, torsoRAtShoulder - armR * 0.25);
  const lowerStyle = resolved.outfit.params.lower;
  const sleeveStyle = resolved.outfit.params.sleeves;
  const fw = resolved.footwear.params;

  const skinMat = createCharacterToonMat(resolved.spec.palette.skin);
  const pantsColor =
    lowerStyle === 'legs_bare'
      ? resolved.spec.palette.skin
      : resolved.spec.palette.secondary;
  const legMat = createCharacterToonMat(pantsColor);
  const sleeveColor =
    resolved.outfit.id === 'vest_scarf_host'
      ? resolved.spec.palette.accent
      : resolved.spec.palette.main;
  const sleeveMat = createCharacterToonMat(sleeveColor);

  const buildOneArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'arm_L_pivot' : 'arm_R_pivot';
    pivot.position.set(side * shoulderX, shoulderYLocal, 0);

    // Relaxed natural anatomical curve split cleanly at elbow midpoint (t = 0.5)
    // Add slight outward clearance on plump/broad torsos so forearms never clip belly
    const midTorsoR = sampleBodyProfileRadius(profile, 0.45) * 0.94;
    const bellyClearance = Math.max(0, midTorsoR - torsoRAtShoulder);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(side * (0.12 + bellyClearance * 0.85), -armLen * 0.46, 0.025),
      new THREE.Vector3(side * (0.145 + bellyClearance * 0.95), -armLen, 0.055)
    );
    const elbowPt = curve.getPoint(0.5);
    const endPt = curve.getPoint(1.0);
    const upperMid = curve.getPoint(0.25);
    const lowerMidLocal = curve.getPoint(0.75).clone().sub(elbowPt);
    const handLocal = endPt.clone().sub(elbowPt);

    const upperCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), upperMid, elbowPt);
    const lowerCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0, 0),
      lowerMidLocal,
      handLocal
    );

    const elbowPivot = new THREE.Group();
    elbowPivot.name = side < 0 ? 'elbow_L_pivot' : 'elbow_R_pivot';
    elbowPivot.position.copy(elbowPt);
    pivot.add(elbowPivot);

    const isFullSleeve = sleeveStyle === 'long' || sleeveStyle === 'wide';
    if (!isFullSleeve) {
      // Short sleeves cover the upper arm down to t=0.44 — only emit upperMesh when sleeveless!
      if (sleeveStyle === 'none') {
        const bareCapGeo = new THREE.SphereGeometry(armR * 1.48, 12, 8);
        bareCapGeo.scale(1.12, 1.0, 0.98);
        bareCapGeo.translate(-side * 0.018, 0.008, 0);
        const upperParts: THREE.BufferGeometry[] = [
          new THREE.TubeGeometry(upperCurve, 7, armR, 10, false),
          bareCapGeo,
        ];
        const upperMesh = new THREE.Mesh(mergeParts(upperParts), skinMat);
        upperMesh.name = side < 0 ? 'arm_upper_L' : 'arm_upper_R';
        upperMesh.castShadow = true;
        pivot.add(upperMesh);
      }

      // Lower bare forearm + rounded elbow bridge sphere (extends slightly into short sleeve!)
      const bareLowerCurve =
        sleeveStyle === 'short'
          ? new THREE.QuadraticBezierCurve3(
              curve.getPoint(0.36).clone().sub(elbowPt),
              lowerMidLocal,
              handLocal
            )
          : lowerCurve;
      const lowerParts: THREE.BufferGeometry[] = [
        new THREE.TubeGeometry(bareLowerCurve, 7, armR * 0.96, 10, false),
        new THREE.SphereGeometry(armR * 1.04, 10, 8),
      ];
      const lowerMesh = new THREE.Mesh(mergeParts(lowerParts), skinMat);
      lowerMesh.name = side < 0 ? 'arm_tube_L' : 'arm_tube_R';
      lowerMesh.castShadow = true;
      elbowPivot.add(lowerMesh);
    }

    // Adaptive sculpted sleeve segmented cleanly at elbow so full sleeves bend naturally with forearm
    const sleeveGroup = new THREE.Group();
    sleeveGroup.name = side < 0 ? 'sleeve_L_group' : 'sleeve_R_group';
    if (sleeveStyle !== 'none') {
      const sleeveRad =
        sleeveStyle === 'wide'
          ? armR * 2.45
          : sleeveStyle === 'short'
            ? armR * 1.92
            : armR * 1.78;

      const capGeo = new THREE.SphereGeometry(sleeveRad * 1.2, 12, 8);
      capGeo.scale(1.12, 1.02, 0.98);
      capGeo.translate(-side * 0.024, 0.012, 0);

      if (sleeveStyle === 'short') {
        const pMid = curve.getPoint(0.22);
        const pEnd = curve.getPoint(0.44);
        const shortCurve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), pMid, pEnd);
        const sGeom = new THREE.TubeGeometry(shortCurve, 8, sleeveRad, 12, false);
        const pos = sGeom.getAttribute('position');
        for (let i = 0; i < pos.count; i++) {
          const y = pos.getY(i);
          const frac = Math.max(0, Math.min(1, -y / Math.max(0.1, armLen * 0.44)));
          const taper = 1.08 - frac * 0.16;
          const pt = shortCurve.getPoint(frac);
          pos.setX(i, pt.x + (pos.getX(i) - pt.x) * taper);
          pos.setZ(i, pt.z + (pos.getZ(i) - pt.z) * taper);
        }
        pos.needsUpdate = true;
        sGeom.computeVertexNormals();
        const sleeveMesh = new THREE.Mesh(mergeParts([sGeom, capGeo]), sleeveMat);
        sleeveMesh.name = side < 0 ? 'sleeve_mesh_L' : 'sleeve_mesh_R';
        sleeveMesh.castShadow = true;
        sleeveGroup.add(sleeveMesh);
        pivot.add(sleeveGroup);
      } else {
        // Upper sleeve segment (shoulder -> elbow) on shoulder pivot
        const upperS = new THREE.TubeGeometry(upperCurve, 6, sleeveRad, 12, false);
        const uPos = upperS.getAttribute('position');
        for (let i = 0; i < uPos.count; i++) {
          const frac = Math.max(0, Math.min(1, -uPos.getY(i) / Math.max(0.1, armLen * 0.5)));
          const scaleFactor = sleeveStyle === 'wide' ? 1 + frac * 0.28 : 1.08 - frac * 0.12;
          const pt = upperCurve.getPoint(frac);
          uPos.setX(i, pt.x + (uPos.getX(i) - pt.x) * scaleFactor);
          uPos.setZ(i, pt.z + (uPos.getZ(i) - pt.z) * scaleFactor);
        }
        uPos.needsUpdate = true;
        upperS.computeVertexNormals();

        const elbowJointCap = new THREE.SphereGeometry(
          sleeveRad * (sleeveStyle === 'wide' ? 1.24 : 0.96),
          10,
          8
        );
        elbowJointCap.translate(elbowPt.x, elbowPt.y, elbowPt.z);

        const upperSleeveMesh = new THREE.Mesh(mergeParts([upperS, capGeo, elbowJointCap]), sleeveMat);
        upperSleeveMesh.name = side < 0 ? 'sleeve_upper_L' : 'sleeve_upper_R';
        upperSleeveMesh.castShadow = true;
        pivot.add(upperSleeveMesh);

        // Lower sleeve segment (elbow -> wrist cuff) on elbowPivot so forearm bends cleanly!
        const cuffEndPt = curve.getPoint(0.94).clone().sub(elbowPt);
        const lowerSCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(0, 0, 0),
          curve.getPoint(0.72).clone().sub(elbowPt),
          cuffEndPt
        );
        const lowerS = new THREE.TubeGeometry(lowerSCurve, 7, sleeveRad, 12, false);
        const lPos = lowerS.getAttribute('position');
        const lowerSpan = Math.max(0.08, -cuffEndPt.y);
        for (let i = 0; i < lPos.count; i++) {
          const localFrac = Math.max(0, Math.min(1, -lPos.getY(i) / lowerSpan));
          const totalFrac = 0.5 + localFrac * 0.5;
          const scaleFactor =
            sleeveStyle === 'wide' ? 1 + totalFrac * 0.62 : 1.08 - totalFrac * 0.24;
          const pt = lowerSCurve.getPoint(localFrac);
          lPos.setX(i, pt.x + (lPos.getX(i) - pt.x) * scaleFactor);
          lPos.setZ(i, pt.z + (lPos.getZ(i) - pt.z) * scaleFactor);
        }
        lPos.needsUpdate = true;
        lowerS.computeVertexNormals();

        const sleeveParts: THREE.BufferGeometry[] = [lowerS];
        const endTangent = lowerSCurve.getTangent(1).normalize();
        const cuffRad = sleeveRad * (sleeveStyle === 'wide' ? 1.45 : 0.86);
        const cuffGeo = new THREE.CylinderGeometry(cuffRad * 1.04, cuffRad * 0.98, 0.042, 12);
        const quat = new THREE.Quaternion().setFromUnitVectors(UP_VEC, endTangent.clone().negate());
        cuffGeo.applyMatrix4(new THREE.Matrix4().compose(cuffEndPt, quat, new THREE.Vector3(1, 1, 1)));
        sleeveParts.push(cuffGeo);

        const lowerSleeveMesh = new THREE.Mesh(mergeParts(sleeveParts), sleeveMat);
        lowerSleeveMesh.name = side < 0 ? 'sleeve_mesh_L' : 'sleeve_mesh_R';
        lowerSleeveMesh.castShadow = true;
        sleeveGroup.add(lowerSleeveMesh);
        elbowPivot.add(sleeveGroup);
      }
    } else {
      elbowPivot.add(sleeveGroup);
    }

    const handGroup = buildHandGeometryGroup(resolved, side);
    handGroup.position.copy(handLocal);
    elbowPivot.add(handGroup);

    armsGroup.add(pivot);
    return { pivot, elbowPivot, handGroup, sleeveGroup };
  };

  const effectiveLegR =
    lowerStyle === 'pants_wide'
      ? legR * 2.25
      : lowerStyle === 'pants'
        ? legR * 1.72
        : legR;

  const buildOneLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.name = side < 0 ? 'leg_L_pivot' : 'leg_R_pivot';
    pivot.position.set(side * hipSpacing, 0, 0);

    const halfLeg = legLen * 0.5;
    const kneePivot = new THREE.Group();
    kneePivot.name = side < 0 ? 'knee_L_pivot' : 'knee_R_pivot';
    kneePivot.position.set(0, -halfLeg, 0);
    pivot.add(kneePivot);

    // Lower garment rule: robe_floor hides leg shafts while keeping footwear visible!
    const hideLegShaft = lowerStyle === 'robe_floor';
    if (!hideLegShaft) {
      const tuckOffset = fw.shaftHeight > 0.12 ? Math.min(legLen * 0.32, fw.shaftHeight * 0.72) : 0;
      const topR = effectiveLegR * 1.06;
      const midR = lowerStyle === 'pants_wide' ? effectiveLegR * 1.07 : effectiveLegR * 0.96;
      const botR = lowerStyle === 'pants_wide' ? effectiveLegR * 1.08 : effectiveLegR * 0.88;

      // Upper thigh segment (hip -> knee): for legs_bare, shorts cover the thigh directly (saves 2 draw calls!)
      if (lowerStyle === 'legs_bare') {
        const shortLen = halfLeg * 0.92;
        const shortGeom = new THREE.CylinderGeometry(legR * 2.05, legR * 1.95, shortLen, 12);
        shortGeom.translate(0, -shortLen * 0.5 + 0.01, 0);
        const shortMesh = new THREE.Mesh(
          shortGeom,
          createCharacterToonMat(resolved.spec.palette.secondary)
        );
        shortMesh.name = side < 0 ? 'leg_thigh_L' : 'leg_thigh_R';
        shortMesh.castShadow = true;
        pivot.add(shortMesh);
      } else {
        const thighParts: THREE.BufferGeometry[] = [];
        const thighGeo = new THREE.CylinderGeometry(topR, midR, halfLeg + 0.03, 12);
        thighGeo.translate(0, -halfLeg * 0.5 + 0.01, 0);
        thighParts.push(thighGeo);
        const kneeCap = new THREE.SphereGeometry(midR * 1.01, 10, 8);
        kneeCap.translate(0, -halfLeg, 0);
        thighParts.push(kneeCap);

        const thighMesh = new THREE.Mesh(mergeParts(thighParts), legMat);
        thighMesh.name = side < 0 ? 'leg_thigh_L' : 'leg_thigh_R';
        thighMesh.castShadow = true;
        pivot.add(thighMesh);
      }

      // Lower shin segment (knee -> ankle, tucked cleanly into boot shaft)
      const shinLen = Math.max(0.08, halfLeg - tuckOffset);
      const shinGeo = new THREE.CylinderGeometry(midR, botR, shinLen + 0.02, 12);
      shinGeo.translate(0, -shinLen * 0.5, 0);
      const shinMesh = new THREE.Mesh(shinGeo, legMat);
      shinMesh.name = side < 0 ? 'leg_mesh_L' : 'leg_mesh_R';
      shinMesh.castShadow = true;
      kneePivot.add(shinMesh);
    }

    // Foot placed so its bottom touches y = -legLen - soleHeight (i.e. world y = 0!)
    const footGroup = buildFootwearGroup(resolved, side, effectiveLegR);
    footGroup.position.set(0, -halfLeg - soleHeight, 0);
    kneePivot.add(footGroup);

    legsGroup.add(pivot);
    return { pivot, kneePivot, footGroup };
  };

  const leftArm = buildOneArm(-1);
  const rightArm = buildOneArm(1);
  const leftLeg = buildOneLeg(-1);
  const rightLeg = buildOneLeg(1);

  return {
    armsGroup,
    legsGroup,
    leftArmPivot: leftArm.pivot,
    rightArmPivot: rightArm.pivot,
    leftElbowPivot: leftArm.elbowPivot,
    rightElbowPivot: rightArm.elbowPivot,
    leftHandGroup: leftArm.handGroup,
    rightHandGroup: rightArm.handGroup,
    leftLegPivot: leftLeg.pivot,
    rightLegPivot: rightLeg.pivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    leftFootGroup: leftLeg.footGroup,
    rightFootGroup: rightLeg.footGroup,
    leftSleeveGroup: leftArm.sleeveGroup,
    rightSleeveGroup: rightArm.sleeveGroup,
  };
}
