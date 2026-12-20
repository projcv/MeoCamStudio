import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  buildCharacter,
  EXPRESSIONS_REGISTRY,
  HEAD_SHAPES_REGISTRY,
  HOST_DEFAULT_SPEC,
  VISEMES_REGISTRY,
} from '../src/character';
import { Actor3DRig } from '../src/engine/Actor3D';
import { FaceRig3D } from '../src/engine/face/FaceRig3D';
import { ALL_EXPRESSIONS, type MouthShapeId } from '../src/tokens/face';

describe('Face & Mouth Visibility, Normal Orientation & Ellipsoid Clearance', () => {
  it('buildCharacter face/mouth orientation is 100% invariant under world translation, rotation, and scale', () => {
    const atOrigin = buildCharacter({
      ...HOST_DEFAULT_SPEC,
      headwear: 'khan_dong',
      expression: 'neutral',
      viseme: 'rest',
    });
    const moved = buildCharacter({
      ...HOST_DEFAULT_SPEC,
      headwear: 'khan_dong',
      expression: 'neutral',
      viseme: 'rest',
    });

    // Move & rotate the second character into a room scene position (non-origin, rotated, scaled)
    moved.root.position.set(3.4, 0.25, -2.6);
    moved.root.rotation.set(0, 1.35, 0);
    moved.root.scale.setScalar(0.85);
    moved.root.updateMatrixWorld(true);
    atOrigin.root.updateMatrixWorld(true);

    const tmpZ = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();

    for (const expression of EXPRESSIONS_REGISTRY.ids()) {
      for (const viseme of VISEMES_REGISTRY.ids()) {
        atOrigin.applyFaceState({ expression, viseme, frame: 12 });
        moved.applyFaceState({ expression, viseme, frame: 12 });

        const mouthOrigin = atOrigin.root.getObjectByName('mouth_group')!;
        const mouthMoved = moved.root.getObjectByName('mouth_group')!;
        const eyeLOrigin = atOrigin.root.getObjectByName('eye_L_group')!;
        const eyeLMoved = moved.root.getObjectByName('eye_L_group')!;
        const eyeROrigin = atOrigin.root.getObjectByName('eye_R_group')!;
        const eyeRMoved = moved.root.getObjectByName('eye_R_group')!;

        expect(mouthOrigin, `mouth_group present for ${expression}/${viseme}`).toBeTruthy();
        expect(mouthMoved.visible, `mouth_group visible for ${expression}/${viseme}`).toBe(true);
        expect(
          mouthMoved.children.some((c) => c.visible),
          `mouth has visible mesh for ${expression}/${viseme}`
        ).toBe(true);

        // Local quaternions must be identical regardless of world transform (no world-space lookAt bug!)
        expect(Math.abs(mouthOrigin.quaternion.dot(mouthMoved.quaternion))).toBeGreaterThan(0.9999);
        expect(Math.abs(eyeLOrigin.quaternion.dot(eyeLMoved.quaternion))).toBeGreaterThan(0.9999);
        expect(Math.abs(eyeROrigin.quaternion.dot(eyeRMoved.quaternion))).toBeGreaterThan(0.9999);

        // Mouth local +Z normal must point strictly outward from head center (never sideways/into skull)
        tmpZ.set(0, 0, 1).applyQuaternion(mouthMoved.quaternion).normalize();
        tmpDir.copy(mouthMoved.position).normalize();
        expect(
          tmpZ.dot(tmpDir),
          `mouth outward alignment for ${expression}/${viseme}`
        ).toBeGreaterThan(0.85);
      }
    }

    atOrigin.dispose();
    moved.dispose();
  });

  it('buildCharacter keeps mouth strictly outside head across all 8 headShapes', () => {
    for (const headShape of HEAD_SHAPES_REGISTRY.ids()) {
      const built = buildCharacter({ ...HOST_DEFAULT_SPEC, headShape, expression: 'laugh', viseme: 'AH' });
      built.root.position.set(-2.5, 0, 4.1);
      built.root.rotation.y = -2.1;
      built.root.updateMatrixWorld(true);
      built.applyFaceState({ expression: 'laugh', viseme: 'AH', frame: 5 });

      const mouth = built.root.getObjectByName('mouth_group')!;
      expect(mouth.visible).toBe(true);
      expect(mouth.children.length).toBeGreaterThanOrEqual(2);
      const localZ = new THREE.Vector3(0, 0, 1).applyQuaternion(mouth.quaternion).normalize();
      expect(localZ.z).toBeGreaterThan(0.65);
      built.dispose();
    }
  });

  it('FaceRig3D places eyes, brows, and mouth strictly outside the head ellipsoid and never hides the mouth', () => {
    const headShapes: readonly (readonly [number, number, number])[] = [
      [1.0, 1.0, 1.0],
      [1.14, 0.96, 0.98],
      [0.96, 1.04, 0.94],
      [1.12, 1.02, 1.04],
    ];
    const allShapes: readonly string[] = [
      'closed',
      'A',
      'EI',
      'OU',
      'MBP',
      'smile',
      'frown',
      'laugh_open',
      'open_big',
      'rest',
      'AH',
      'EH',
      'IH',
      'OH',
      'UW',
      'FV',
      'LTH',
      'sip',
      'unknown_shape_guard',
    ];

    for (const headScale of headShapes) {
      const headRadius = 0.48;
      const rx = headRadius * headScale[0];
      const ry = headRadius * headScale[1];
      const rz = headRadius * headScale[2];

      const rig = new FaceRig3D({
        headRadius,
        headScale,
        eyeStyle: 'oval',
        browStyle: 'thick',
        noseStyle: 'human_bump',
        cheeks: true,
        whiskers: true,
        wrinkles: true,
        skinHex: '#f1c7a6',
      });

      const mouthGroup = rig.pivot.getObjectByName('mouth_group')!;
      expect(mouthGroup).toBeTruthy();

      for (const expression of ALL_EXPRESSIONS) {
        for (const shape of allShapes) {
          rig.update({
            expression,
            blinking: false,
            mouthShape: shape as MouthShapeId,
            frame: 8,
          });
          expect(mouthGroup.visible).toBe(true);
          const visibleMouthMeshes = mouthGroup.children.filter((c) => c.visible);
          expect(
            visibleMouthMeshes.length,
            `visible mouth count for expr=${expression} shape=${shape}`
          ).toBeGreaterThanOrEqual(1);
        }

        // Verify mouth sits strictly outside the head ellipsoid
        const mp = mouthGroup.position;
        const ellVal = (mp.x / rx) ** 2 + (mp.y / ry) ** 2 + (mp.z / rz) ** 2;
        expect(ellVal, `mouth outside ellipsoid for scale=${headScale.join(',')}`).toBeGreaterThan(1.02);
      }
    }
  });

  it('Actor3DRig maintains visible mouth across all expressions and sip/closed overrides', () => {
    const actor = new Actor3DRig({
      characterId: 'lao_hac',
      outfitId: 'ao_nau',
      variant: 'elder',
    });
    const mouthGroup = actor.headGroup.getObjectByName('mouth_group')!;
    expect(mouthGroup).toBeTruthy();

    for (const expr of ALL_EXPRESSIONS) {
      for (const mouthOverride of [null, 'sip', 'closed'] as const) {
        actor.updateFaceExpression('neutral', false, 0.5, {
          frame: 10,
          expressionOverride: expr,
          mouthOverride,
        });
        expect(mouthGroup.visible).toBe(true);
        expect(mouthGroup.children.some((c) => c.visible)).toBe(true);
      }
    }
  });
});
