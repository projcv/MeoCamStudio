/**
 * ACCESSORIES BUILDER (Section 6.10 & Gates C1 accessories, C8, Zero Floating Props)
 * Every one of the 16 accessories attaches directly to its parent anchor group
 * (headGroup, torsoGroup, handGroupL, handGroupR) so nothing ever floats or detaches during animation.
 */

import * as THREE from 'three';
import { sampleBodyProfileRadius } from '../registry/bodyTypes';
import type { ResolvedCharacterSpec } from '../resolve/resolveSpec';
import { CHARACTER_TOKENS } from '../tokens';
import { sampleDeformedHeadSurface } from './buildHead';
import {
  createCharToonMaterial,
  mergeAndDisposeGeometries,
  shadeHex,
  transformGeom,
} from './geometryUtils';

export interface AccessoryAttachmentTargets {
  readonly headGroup: THREE.Group;
  readonly upperBodyGroup: THREE.Group;
  readonly handGroupL: THREE.Group;
  readonly handGroupR: THREE.Group;
  readonly headLocalY?: number;
  readonly crownTopLocalY?: number;
  readonly headOuterX?: number;
  readonly handHipR?: readonly [number, number, number];
}

export interface BuiltAccessoriesResult {
  readonly scarfTailChain: THREE.Group[];
  readonly heldProps: THREE.Object3D[];
}

export function buildAccessories(
  resolved: ResolvedCharacterSpec,
  targets: AccessoryAttachmentTargets
): BuiltAccessoriesResult {
  const scarfTailChain: THREE.Group[] = [];
  const heldProps: THREE.Object3D[] = [];

  if (resolved.accessories.length === 0) {
    return { scarfTailChain, heldProps };
  }

  const { headRadiusX: rx, headRadiusY: ry, headRadiusZ: rz, torsoH, legLen, armLen, pelvisY } = resolved.derived;
  const headParams = resolved.head.params;
  const body = resolved.body.params;
  const outfitOffset = resolved.outfit.params.shellOffsetH;
  const { accent, secondary, main } = resolved.spec.palette;

  const shoulderR = sampleBodyProfileRadius(body.profile, body.shoulderT) + outfitOffset;
  const neckR = sampleBodyProfileRadius(body.profile, 0.96) + outfitOffset;
  const chestR = Math.max(shoulderR, sampleBodyProfileRadius(body.profile, 0.65) + outfitOffset);
  const waistR = sampleBodyProfileRadius(body.profile, 0.45) + outfitOffset;
  const hipSurfaceR = Math.max(
    waistR,
    sampleBodyProfileRadius(body.profile, 0.24) + outfitOffset + resolved.outfit.params.hemFlare * 0.45
  );
  const backR = Math.max(
    sampleBodyProfileRadius(body.profile, 0.60),
    sampleBodyProfileRadius(body.profile, 0.42)
  ) + outfitOffset;
  const backZ = -backR * body.depthRatio;

  const headLocalY = targets.headLocalY ?? resolved.derived.headCenterY - pelvisY;
  const crownTopLocalY = targets.crownTopLocalY ?? ry + resolved.headwear.params.crownHeightH;
  const headOuterX = targets.headOuterX ?? rx * Math.max(1.05, headParams.crown, headParams.jaw);
  const handHipR = targets.handHipR ?? [
    shoulderR + 0.14,
    torsoH * body.shoulderT - armLen * 0.92,
    0.06,
  ];

  for (const acc of resolved.accessories) {
    switch (acc.id) {
      case 'glasses_round':
      case 'glasses_square': {
        const gGroup = new THREE.Group();
        gGroup.name = `char_acc_${acc.id}`;
        const frameGeoms: THREE.BufferGeometry[] = [];
        const lensGeoms: THREE.BufferGeometry[] = [];

        const spacing = resolved.eye.params.spacing * 0.52;
        const azHalf = spacing / Math.max(0.25, (rx + rz) * 0.5);
        const frontSample = sampleDeformedHeadSurface(0, 0.04, headParams, rx, ry, rz);
        const eyeSample = sampleDeformedHeadSurface(azHalf, 0.04, headParams, rx, ry, rz);
        const glassesZ =
          Math.max(frontSample.position.z, eyeSample.position.z) +
          CHARACTER_TOKENS.clearance.faceSurfaceOffsetH +
          0.062;
        const glassesY = frontSample.position.y;

        for (const side of [-1, 1] as const) {
          const ex = side * Math.max(0.155, spacing);
          if (acc.id === 'glasses_round') {
            frameGeoms.push(
              transformGeom(new THREE.TorusGeometry(0.125, 0.022, 8, 20), {
                pos: [ex, glassesY, glassesZ],
              })
            );
            lensGeoms.push(
              transformGeom(new THREE.CylinderGeometry(0.115, 0.115, 0.012, 16), {
                pos: [ex, glassesY, glassesZ],
                rot: [Math.PI / 2, 0, 0],
              })
            );
          } else {
            // Bold square frames (4 frame bars + lens)
            const w = 0.23;
            const h = 0.18;
            const t = 0.032;
            frameGeoms.push(
              transformGeom(new THREE.BoxGeometry(w, t, t), { pos: [ex, glassesY + h * 0.5, glassesZ] }),
              transformGeom(new THREE.BoxGeometry(w, t, t), { pos: [ex, glassesY - h * 0.5, glassesZ] }),
              transformGeom(new THREE.BoxGeometry(t, h, t), { pos: [ex - w * 0.5, glassesY, glassesZ] }),
              transformGeom(new THREE.BoxGeometry(t, h, t), { pos: [ex + w * 0.5, glassesY, glassesZ] })
            );
            lensGeoms.push(
              transformGeom(new THREE.BoxGeometry(w - t, h - t, 0.012), { pos: [ex, glassesY, glassesZ] })
            );
          }
          // Temple arms hugging the sides of the head cleanly
          const sideSample = sampleDeformedHeadSurface(side * Math.min(1.35, azHalf + 0.9), 0.05, headParams, rx, ry, rz);
          const armCurve = new THREE.LineCurve3(
            new THREE.Vector3(ex + side * 0.12, glassesY, glassesZ),
            new THREE.Vector3(sideSample.position.x + side * 0.045, glassesY, sideSample.position.z)
          );
          frameGeoms.push(new THREE.TubeGeometry(armCurve, 6, 0.015, 6, false));
        }
        // Nose bridge bar
        frameGeoms.push(
          transformGeom(new THREE.BoxGeometry(0.11, 0.024, 0.024), {
            pos: [0, glassesY + 0.01, glassesZ],
          })
        );

        const frameHex = acc.id === 'glasses_round' ? '#b45309' : '#1f1a18';
        gGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(frameGeoms), createCharToonMaterial(frameHex)));
        gGroup.add(
          new THREE.Mesh(
            mergeAndDisposeGeometries(lensGeoms),
            createCharToonMaterial('#e0f2fe', { transparent: true, opacity: 0.35 })
          )
        );
        targets.headGroup.add(gGroup);
        break;
      }

      case 'beard_goat': {
        const chin = sampleDeformedHeadSurface(0, -0.82, headParams, rx, ry, rz);
        const geoms = [
          transformGeom(new THREE.ConeGeometry(0.12, 0.30, 8), {
            pos: [0, chin.position.y - 0.10, chin.position.z + 0.06],
            rot: [Math.PI + 0.15, 0, 0],
          }),
        ];
        const m = new THREE.Mesh(mergeAndDisposeGeometries(geoms), createCharToonMaterial('#29221d'));
        m.name = 'char_acc_beard_goat';
        targets.headGroup.add(m);
        break;
      }

      case 'beard_long_white': {
        const chin = sampleDeformedHeadSurface(0, -0.78, headParams, rx, ry, rz);
        const geoms = [
          transformGeom(new THREE.ConeGeometry(0.22, 0.62, 10), {
            pos: [0, chin.position.y - 0.24, chin.position.z + 0.10],
            rot: [Math.PI + 0.12, 0, 0],
            scale: [1.1, 1.0, 0.62],
          }),
          transformGeom(new THREE.SphereGeometry(0.17, 10, 8), {
            pos: [0, chin.position.y + 0.02, chin.position.z + 0.07],
            scale: [1.35, 0.72, 0.75],
          }),
        ];
        const m = new THREE.Mesh(mergeAndDisposeGeometries(geoms), createCharToonMaterial('#ebe6dd'));
        m.name = 'char_acc_beard_long_white';
        targets.headGroup.add(m);
        break;
      }

      case 'mustache': {
        const lip = sampleDeformedHeadSurface(0, -0.28, headParams, rx, ry, rz);
        const geoms: THREE.BufferGeometry[] = [];
        for (const side of [-1, 1] as const) {
          geoms.push(
            transformGeom(new THREE.ConeGeometry(0.088, 0.34, 8), {
              pos: [side * 0.16, lip.position.y, lip.position.z + 0.085],
              rot: [0, -side * 0.18, -side * (Math.PI / 2 - 0.24)],
              scale: [1.0, 1.0, 0.72],
            })
          );
          // Curled handlebar tip
          geoms.push(
            transformGeom(new THREE.SphereGeometry(0.052, 8, 8), {
              pos: [side * 0.31, lip.position.y + 0.05, lip.position.z + 0.05],
            })
          );
        }
        const m = new THREE.Mesh(mergeAndDisposeGeometries(geoms), createCharToonMaterial('#241e1a'));
        m.name = 'char_acc_mustache';
        targets.headGroup.add(m);
        break;
      }

      case 'scarf_wool':
      case 'scarf_red': {
        const scarfGroup = new THREE.Group();
        scarfGroup.name = `char_acc_${acc.id}`;
        const scarfHex = acc.id === 'scarf_red' ? '#dc2626' : accent;
        const scarfMat = createCharToonMaterial(scarfHex);
        const trimMat = createCharToonMaterial(shadeHex(scarfHex, 0.72));

        // Neck collar torus sitting cleanly at body.neckBase
        const collarR = Math.max(0.24, neckR + 0.055);
        const collarGeo = new THREE.TorusGeometry(collarR, acc.id === 'scarf_wool' ? 0.082 : 0.064, 10, 22);
        collarGeo.rotateX(Math.PI / 2);
        collarGeo.scale(1, 1, body.depthRatio * 1.06);
        const collarMesh = new THREE.Mesh(collarGeo, scarfMat);
        collarMesh.position.set(0, torsoH - 0.03, 0.02);
        scarfGroup.add(collarMesh);

        // 3-segment deterministic animated scarf tail draping cleanly OVER chest & belly
        let parentNode: THREE.Object3D = scarfGroup;
        const bellyFrontZ = Math.max(collarR, chestR, waistR) * body.depthRatio;
        const tailStartX = acc.id === 'scarf_wool' ? collarR * 0.65 : -collarR * 0.55;
        const tailStartZ = Math.max(collarR * body.depthRatio * 0.85 + 0.05, bellyFrontZ * 0.84 + 0.04);
        const segStep = Math.min(0.17, Math.max(0.10, torsoH * 0.165));
        const zOutStep = Math.max(0.012, (bellyFrontZ - collarR * body.depthRatio) * 0.22);
        for (let s = 0; s < 3; s++) {
          const segPivot = new THREE.Group();
          segPivot.name = `char_scarf_tail_seg_${s}`;
          if (s === 0) {
            segPivot.position.set(tailStartX, torsoH - 0.07, tailStartZ);
          } else {
            segPivot.position.set(0, -segStep, zOutStep);
          }
          const segW = acc.id === 'scarf_wool' ? 0.14 - s * 0.012 : 0.11;
          const segMesh = new THREE.Mesh(
            new THREE.BoxGeometry(segW, segStep * 1.12, 0.055),
            s === 2 ? trimMat : scarfMat
          );
          segMesh.position.set(0, -segStep * 0.5, 0);
          segPivot.add(segMesh);
          parentNode.add(segPivot);
          scarfTailChain.push(segPivot);
          parentNode = segPivot;
        }

        targets.upperBodyGroup.add(scarfGroup);
        break;
      }

      case 'bag_cloth': {
        // Cloth peasant sling bag hanging cleanly outside hip/skirt + diagonal strap over chest
        const geoms: THREE.BufferGeometry[] = [];
        const hipX = -(hipSurfaceR + 0.13);
        const hipY = torsoH * 0.24;
        const strapFrontZ = Math.max(waistR, chestR) * body.depthRatio + 0.07;
        geoms.push(
          transformGeom(new THREE.SphereGeometry(0.175, 12, 10), {
            pos: [hipX, hipY, 0.04],
            scale: [0.85, 1.12, 0.95],
          })
        );
        const upperChestZ = Math.max(shoulderR, chestR) * body.depthRatio + 0.055;
        const strap = new THREE.CatmullRomCurve3([
          new THREE.Vector3(shoulderR * 0.72, torsoH * 0.93, 0.02),
          new THREE.Vector3(shoulderR * 0.42, torsoH * 0.77, upperChestZ),
          new THREE.Vector3(-hipSurfaceR * 0.12, torsoH * 0.52, strapFrontZ),
          new THREE.Vector3(hipX, hipY + 0.12, 0.04),
        ]);
        geoms.push(new THREE.TubeGeometry(strap, 14, 0.025, 6, false));
        const m = new THREE.Mesh(mergeAndDisposeGeometries(geoms), createCharToonMaterial('#c2a278'));
        m.name = 'char_acc_bag_cloth';
        targets.upperBodyGroup.add(m);
        break;
      }

      case 'backpack': {
        // Proportioned backpack seated strictly below head occiput & cleanly behind torso back
        const packGeoms: THREE.BufferGeometry[] = [];
        const trimGeoms: THREE.BufferGeometry[] = [];
        const packH = Math.min(0.50, Math.max(0.28, torsoH * 0.50));
        const packW = Math.min(0.44, Math.max(0.28, waistR * 1.24));
        const packD = Math.min(0.22, Math.max(0.15, torsoH * 0.22));
        const maxTopY = Math.min(torsoH * 0.78, headLocalY - ry - 0.06);
        const packCenterY = Math.max(packH * 0.5 + 0.04, maxTopY - packH * 0.5);
        const packZ = backZ - packD * 0.55 - 0.03;

        packGeoms.push(
          transformGeom(new THREE.BoxGeometry(packW, packH, packD), {
            pos: [0, packCenterY, packZ],
          })
        );
        trimGeoms.push(
          transformGeom(new THREE.BoxGeometry(packW * 0.82, packH * 0.38, packD * 0.38), {
            pos: [0, packCenterY - packH * 0.18, packZ - packD * 0.52],
          }),
          transformGeom(new THREE.BoxGeometry(packW * 0.96, packH * 0.18, packD * 1.06), {
            pos: [0, packCenterY + packH * 0.42, packZ],
          })
        );
        const bGroup = new THREE.Group();
        bGroup.name = 'char_acc_backpack';
        bGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(packGeoms), createCharToonMaterial(shadeHex(accent, 0.9))));
        bGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(trimGeoms), createCharToonMaterial(secondary)));
        targets.upperBodyGroup.add(bGroup);
        break;
      }

      case 'satchel': {
        // Leather messenger satchel cleanly outside right hip/skirt + cross strap over chest
        const geoms: THREE.BufferGeometry[] = [];
        const hipX = hipSurfaceR + 0.13;
        const hipY = torsoH * 0.26;
        const strapFrontZ = Math.max(waistR, chestR) * body.depthRatio + 0.07;
        geoms.push(
          transformGeom(new THREE.BoxGeometry(0.14, 0.27, 0.29), {
            pos: [hipX, hipY, 0.02],
          })
        );
        const upperChestZ = Math.max(shoulderR, chestR) * body.depthRatio + 0.055;
        const strap = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-shoulderR * 0.72, torsoH * 0.93, 0.02),
          new THREE.Vector3(-shoulderR * 0.42, torsoH * 0.77, upperChestZ),
          new THREE.Vector3(hipSurfaceR * 0.12, torsoH * 0.52, strapFrontZ),
          new THREE.Vector3(hipX, hipY + 0.12, 0.02),
        ]);
        geoms.push(new THREE.TubeGeometry(strap, 14, 0.025, 6, false));
        const m = new THREE.Mesh(mergeAndDisposeGeometries(geoms), createCharToonMaterial('#6e4022'));
        m.name = 'char_acc_satchel';
        targets.upperBodyGroup.add(m);
        break;
      }

      case 'shoulder_pole_baskets': {
        // Iconic Vietnamese Quang gánh: bamboo pole clearing jaw/cheek on every headShape + grounded-safe baskets
        const poleGeoms: THREE.BufferGeometry[] = [];
        const basketGeoms: THREE.BufferGeometry[] = [];
        const poleY = torsoH * 0.90;
        const dyFromHead = poleY - headLocalY;
        const headSpanY = ry * 1.06;
        const headHalfWAtPole =
          Math.abs(dyFromHead) < headSpanY
            ? rx * Math.max(1.0, headParams.jaw) * Math.sqrt(Math.max(0, 1 - (dyFromHead / headSpanY) ** 2))
            : 0;
        const poleX = Math.max(shoulderR * 0.85, headHalfWAtPole + 0.085);

        // Slightly arched bamboo pole running front-to-back along Z
        const poleCurve = new THREE.QuadraticBezierCurve3(
          new THREE.Vector3(poleX, poleY - 0.08, -0.88),
          new THREE.Vector3(poleX, poleY + 0.08, 0.0),
          new THREE.Vector3(poleX, poleY - 0.08, 0.88)
        );
        poleGeoms.push(new THREE.TubeGeometry(poleCurve, 14, 0.032, 8, false));

        // Hanging ropes & woven baskets clamped strictly above ground y = 0.06
        const ropeDrop = Math.min(0.58, Math.max(0.28, pelvisY + poleY - 0.30));
        for (const zPos of [-0.84, 0.84] as const) {
          for (const rxOff of [-0.14, 0.14] as const) {
            const rope = new THREE.LineCurve3(
              new THREE.Vector3(poleX, poleY - 0.07, zPos),
              new THREE.Vector3(poleX + rxOff, poleY - ropeDrop, zPos)
            );
            poleGeoms.push(new THREE.TubeGeometry(rope, 4, 0.012, 5, false));
          }
          basketGeoms.push(
            transformGeom(new THREE.CylinderGeometry(0.23, 0.15, 0.22, 14), {
              pos: [poleX, poleY - ropeDrop - 0.10, zPos],
            })
          );
        }

        const qGroup = new THREE.Group();
        qGroup.name = 'char_acc_shoulder_pole_baskets';
        qGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(poleGeoms), createCharToonMaterial('#c2984b')));
        qGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(basketGeoms), createCharToonMaterial('#9a6c34')));
        targets.upperBodyGroup.add(qGroup);
        break;
      }

      case 'cane': {
        // Bamboo walking cane strictly attached to hand.R and touching cleanly above floor y = 0.015
        const handWorldY = Math.max(0.32, pelvisY + handHipR[1]);
        const caneLen = Math.max(0.28, (handWorldY - 0.015) / 0.95);
        const caneGeoms: THREE.BufferGeometry[] = [
          transformGeom(new THREE.CylinderGeometry(0.026, 0.022, caneLen, 8), {
            pos: [0.03, -caneLen * 0.45, 0.06],
          }),
          // Curved hook handle at top in hand grip
          transformGeom(new THREE.TorusGeometry(0.065, 0.024, 8, 12, Math.PI), {
            pos: [0.03, caneLen * 0.05, 0.0],
            rot: [0, Math.PI / 2, 0],
          }),
        ];
        const m = new THREE.Mesh(mergeAndDisposeGeometries(caneGeoms), createCharToonMaterial('#7c4d25'));
        m.name = 'char_acc_cane';
        targets.handGroupR.add(m);
        heldProps.push(m);
        break;
      }

      case 'fan': {
        // Folding paper fan held cleanly in hand.L outside hip/skirt
        const fanGeoms = [
          transformGeom(new THREE.CircleGeometry(0.28, 12, Math.PI * 0.18, Math.PI * 0.64), {
            pos: [-0.06, 0.04, 0.11],
            rot: [0.15, 0.25, 0.15],
          }),
        ];
        const stickGeoms = [
          transformGeom(new THREE.BoxGeometry(0.03, 0.18, 0.025), {
            pos: [-0.06, 0.02, 0.105],
            rot: [0.15, 0.25, 0.15],
          }),
        ];
        const fGroup = new THREE.Group();
        fGroup.name = 'char_acc_fan';
        fGroup.add(
          new THREE.Mesh(
            mergeAndDisposeGeometries(fanGeoms),
            createCharToonMaterial('#fef3c7', { side: THREE.DoubleSide })
          )
        );
        fGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(stickGeoms), createCharToonMaterial('#78350f')));
        targets.handGroupL.add(fGroup);
        heldProps.push(fGroup);
        break;
      }

      case 'umbrella': {
        // Open umbrella held in hand.R angled gently outward & rising strictly ABOVE head + headwear!
        const headTopHipY = headLocalY + crownTopLocalY;
        const canopyClearLocalY = Math.max(1.10, headTopHipY + 0.18 - handHipR[1]);
        const dyHead = Math.max(0.35, headLocalY - handHipR[1]);
        // Ensure shaft clears side of head AND wide hats (khan_van, non_la, mu_canh_chuon)
        const needOutX = Math.max(0.06, headOuterX + 0.13 - handHipR[0]);
        const tiltOutRad = Math.max(0.05, Math.min(0.38, Math.atan2(needOutX, dyHead)));

        const cosT = Math.cos(tiltOutRad);
        const sinT = Math.sin(tiltOutRad);
        const shaftLen = (canopyClearLocalY + 0.12) / Math.max(0.84, cosT);
        const gripX = 0.03;
        const gripZ = 0.06;

        // Shaft starts cleanly in hand grip and angles smoothly outward & upward
        const shaftCenterDist = shaftLen * 0.48;
        const shaftGeoms = [
          transformGeom(new THREE.CylinderGeometry(0.022, 0.022, shaftLen, 8), {
            pos: [gripX + sinT * shaftCenterDist, cosT * shaftCenterDist - 0.04, gripZ],
            rot: [0, 0, -tiltOutRad],
          }),
          // Small curved umbrella handle J-hook at bottom of grip
          transformGeom(new THREE.TorusGeometry(0.05, 0.02, 6, 10, Math.PI), {
            pos: [gripX - 0.03, -0.08, gripZ],
            rot: [0, 0, Math.PI],
          }),
        ];
        // Canopy sits strictly above shaft tip & tilted outward so its head-facing rim rises even higher
        const tipX = gripX + sinT * (shaftLen - 0.06);
        const tipY = cosT * (shaftLen - 0.06) + 0.02;
        const canopyGeoms = [
          transformGeom(new THREE.ConeGeometry(0.70, 0.26, 16), {
            pos: [tipX, tipY, gripZ],
            rot: [0, 0, -tiltOutRad * 0.65],
          }),
        ];
        const uGroup = new THREE.Group();
        uGroup.name = 'char_acc_umbrella';
        uGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(shaftGeoms), createCharToonMaterial('#451a03')));
        uGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(canopyGeoms), createCharToonMaterial(main)));
        targets.handGroupR.add(uGroup);
        heldProps.push(uGroup);
        break;
      }

      case 'book': {
        // Thick bound scholar book held cleanly in hand.L outside torso/skirt
        const coverGeoms = [
          transformGeom(new THREE.BoxGeometry(0.24, 0.30, 0.075), {
            pos: [-0.07, 0.02, 0.12],
            rot: [0.18, 0.35, -0.15],
          }),
        ];
        const pageGeoms = [
          transformGeom(new THREE.BoxGeometry(0.22, 0.27, 0.058), {
            pos: [-0.06, 0.02, 0.128],
            rot: [0.18, 0.35, -0.15],
          }),
        ];
        const bkGroup = new THREE.Group();
        bkGroup.name = 'char_acc_book';
        bkGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(coverGeoms), createCharToonMaterial(accent)));
        bkGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(pageGeoms), createCharToonMaterial('#faf6ee')));
        targets.handGroupL.add(bkGroup);
        heldProps.push(bkGroup);
        break;
      }

      case 'lantern': {
        // Hanging warm paper lantern on wooden pole held cleanly in hand.R
        const frameGeoms = [
          transformGeom(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6), {
            pos: [0.06, 0.12, 0.18],
            rot: [Math.PI / 3, 0, 0],
          }),
          transformGeom(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), {
            pos: [0.06, 0.04, 0.30],
          }),
          transformGeom(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 10), {
            pos: [0.06, -0.22, 0.30],
          }),
        ];
        const glowGeoms = [
          transformGeom(new THREE.SphereGeometry(0.145, 12, 10), {
            pos: [0.06, -0.09, 0.30],
            scale: [0.95, 1.15, 0.95],
          }),
        ];
        const lGroup = new THREE.Group();
        lGroup.name = 'char_acc_lantern';
        lGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(frameGeoms), createCharToonMaterial('#291d16')));
        lGroup.add(new THREE.Mesh(mergeAndDisposeGeometries(glowGeoms), createCharToonMaterial('#fbbf24')));
        targets.handGroupR.add(lGroup);
        heldProps.push(lGroup);
        break;
      }
    }
  }

  void legLen;

  return { scarfTailChain, heldProps };
}
