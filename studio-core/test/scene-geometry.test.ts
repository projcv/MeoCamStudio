import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { ALL_SCENE_SPECS_V3 } from '../../src/scene/specs';

describe('Scene V3 3D geometric invariants across all 36 scenes', () => {
  it('builds all 36 scenes cleanly with valid finite geometry and no inverted gable roofs', () => {
    expect(ALL_SCENE_SPECS_V3.length).toBe(37);

    let gableRoofPlaneCount = 0;

    for (const spec of ALL_SCENE_SPECS_V3) {
      const built = buildSceneV3(spec.id, { seed: 42, enableShadows: false });
      try {
        built.root.updateMatrixWorld(true);

        // 1. Verify every pitched gable roof plane slopes DOWN from ridge (|x| ~ 0) to eave (|x| > 1.5)
        built.root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          if (!obj.name.startsWith('roof_underside_')) return;

          gableRoofPlaneCount++;
          const posAttr = obj.geometry.getAttribute('position');
          expect(posAttr).toBeDefined();

          const v = new THREE.Vector3();
          const ridgeYs: number[] = [];
          const eaveYs: number[] = [];

          for (let i = 0; i < posAttr.count; i++) {
            v.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
            expect(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z)).toBe(true);
            if (Math.abs(v.x) < 0.35) {
              ridgeYs.push(v.y);
            } else {
              eaveYs.push(v.y);
            }
          }

          expect(ridgeYs.length).toBeGreaterThan(0);
          expect(eaveYs.length).toBeGreaterThan(0);

          const avgRidgeY = ridgeYs.reduce((a, b) => a + b, 0) / ridgeYs.length;
          const avgEaveY = eaveYs.reduce((a, b) => a + b, 0) / eaveYs.length;

          // Roof MUST be A-frame (/\) with ridge strictly higher than eaves (never inverted \/)
          expect(
            avgRidgeY,
            `${spec.id} ${obj.name}: ridge (${avgRidgeY.toFixed(2)}) must be strictly higher than eave (${avgEaveY.toFixed(2)})`
          ).toBeGreaterThan(avgEaveY + 0.2);
        });

        // 2. Verify gable roofs have sealed triangular gable end-walls on North/South walls
        if (
          spec.shell.roof.kind === 'exposed_timber_gable' ||
          spec.shell.roof.kind === 'beamed_corridor'
        ) {
          const gableNames: string[] = [];
          built.root.traverse((obj) => {
            if (obj.name === 'wall_north_gable' || obj.name === 'wall_south_gable') {
              gableNames.push(obj.name);
            }
          });
          expect(gableNames, `${spec.id} should seal North/South gable ends`).toContain('wall_north_gable');
          expect(gableNames, `${spec.id} should seal North/South gable ends`).toContain('wall_south_gable');
        }
      } finally {
        built.dispose();
      }
    }

    expect(gableRoofPlaneCount).toBeGreaterThanOrEqual(8);
  }, 15000);

  it('orients every window light shaft strictly inward toward the room center on all walls', () => {
    let shaftCount = 0;

    for (const spec of ALL_SCENE_SPECS_V3) {
      if (spec.kind !== 'interior') continue;
      const built = buildSceneV3(spec.id, { seed: 42, enableShadows: false });
      try {
        built.root.updateMatrixWorld(true);

        built.root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh) || !obj.name.startsWith('light_shaft_')) return;
          shaftCount++;

          const planeGeo = obj.geometry as THREE.PlaneGeometry;
          const halfH = (planeGeo.parameters?.height ?? 2.2) * 0.5;
          const topWorld = new THREE.Vector3(0, halfH, 0).applyMatrix4(obj.matrixWorld);
          const bottomWorld = new THREE.Vector3(0, -halfH, 0).applyMatrix4(obj.matrixWorld);

          // Top of shaft must be above bottom of shaft
          expect(topWorld.y, `${spec.id} ${obj.name} top must be above bottom`).toBeGreaterThan(bottomWorld.y + 0.3);

          // Bottom of shaft must fall closer to room center (0, 0) than the window-side top
          const topDist = Math.hypot(topWorld.x, topWorld.z);
          const botDist = Math.hypot(bottomWorld.x, bottomWorld.z);
          expect(
            botDist,
            `${spec.id} ${obj.name} (wall=${String(obj.userData.wallId)}): shaft must slope inward (${botDist.toFixed(2)} < ${topDist.toFixed(2)})`
          ).toBeLessThan(topDist - 0.15);
        });
      } finally {
        built.dispose();
      }
    }

    expect(shaftCount).toBeGreaterThan(0);
  });

  it('hides South porch, roof, gable fills, portal rooms & hidden-wall shafts cleanly in Dollhouse mode', () => {
    const built = buildSceneV3('bedroom_old', { seed: 42, enableShadows: false });
    try {
      const findByName = (name: string): THREE.Object3D | undefined => {
        let found: THREE.Object3D | undefined;
        built.root.traverse((o) => {
          if (o.name === name) found = o;
        });
        return found;
      };

      // Verify portal room interior walls use FrontSide so exterior back-faces cull cleanly
      let portalWallCount = 0;
      built.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.name.startsWith('portal_')) {
          const mat = obj.material as THREE.Material;
          if (obj.name.includes('_wall') || obj.name.includes('_floor') || obj.name.includes('_ceil')) {
            portalWallCount++;
            expect(mat.side).toBe(THREE.FrontSide);
          }
        }
      });
      expect(portalWallCount).toBeGreaterThan(0);

      // Default Shot mode: everything visible
      built.updateDollhouseFade([0, 1.5, 2.0], false);
      expect(findByName('wall_group_south')?.visible).toBe(true);
      expect(findByName('porch_south')?.visible).toBe(true);
      expect(findByName('exposed_interior_roof')?.visible).toBe(true);
      expect(findByName('wall_north_gable')?.visible).toBe(true);

      // Dollhouse mode from South-high orbit: South wall, South porch, roof, gable fill & portal room all hide cleanly
      built.updateDollhouseFade([0, 4.2, 6.2], true);
      expect(findByName('wall_group_south')?.visible).toBe(false);
      expect(findByName('porch_south')?.visible).toBe(false);
      expect(findByName('exposed_interior_roof')?.visible).toBe(false);
      expect(findByName('wall_north_gable')?.visible).toBe(false);

      let visiblePortalsInDollhouse = 0;
      built.root.traverse((o) => {
        if (o.name.startsWith('portal_room_') && o.visible) {
          visiblePortalsInDollhouse++;
        }
      });
      expect(visiblePortalsInDollhouse).toBe(0);

      // Hiding North wall hides North window light shafts too
      built.setCutawayWalls(['north']);
      let visibleNorthShafts = 0;
      built.root.traverse((o) => {
        if (o.name.startsWith('light_shaft_') && o.userData.wallId === 'north' && o.visible) {
          visibleNorthShafts++;
        }
      });
      expect(visibleNorthShafts).toBe(0);
    } finally {
      built.dispose();
    }
  });

  it('builds iconic Vietnamese scenes with crisp sRGB signboards including TRÀ ĐÁ MÉO CAM', () => {
    const vnScenes = [
      { id: 'tra_da_via_he', expectedSign: 'TRÀ ĐÁ MÉO CAM', minSignMeshes: 3 },
      { id: 'quan_pho_dem', expectedSign: 'PHỞ GIA TRUYỀN', minSignMeshes: 2 },
      { id: 'tiem_tap_hoa_vn', expectedSign: 'TẠP HÓA TỔNG HỢP', minSignMeshes: 2 },
      { id: 'ben_do_que', expectedSign: 'BẾN ĐÒ QUÊ', minSignMeshes: 1 },
    ] as const;

    for (const entry of vnScenes) {
      const built = buildSceneV3(entry.id, { seed: 42, enableShadows: true });
      try {
        expect(built.dressing.audit.passed).toBe(true);
        const signMeshes: THREE.Mesh[] = [];
        built.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.userData?.signTitle) {
            signMeshes.push(obj);
          }
        });
        expect(signMeshes.length).toBeGreaterThanOrEqual(entry.minSignMeshes);
        expect(signMeshes.some((m) => m.userData.signTitle === entry.expectedSign)).toBe(true);
        for (const sm of signMeshes) {
          const mat = sm.material as THREE.MeshBasicMaterial;
          expect(mat.map).toBeTruthy();
          expect(mat.map?.colorSpace).toBe(THREE.SRGBColorSpace);
          expect(mat.map?.minFilter).toBe(THREE.LinearMipmapLinearFilter);
        }
      } finally {
        built.dispose();
      }
    }
  });
});
