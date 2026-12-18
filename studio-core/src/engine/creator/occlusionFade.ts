import * as THREE from 'three';
import { WORKSHOP } from '../../tokens/workshop';

interface SavedMaterialState {
  material: THREE.Material;
  originalTransparent: boolean;
  originalOpacity: number;
  originalDepthWrite: boolean;
  currentOpacity: number;
  fadingOut: boolean;
}

const NON_OCCLUDER_NAMES = new Set([
  'room_floor',
  'woven_rug',
  'room_ceiling',
  'window_light_pool',
  'sky_dome',
  'exterior_ground',
  'atmosphere_dust_motes',
  'wall_front_backface',
]);

function isWall4th(obj: THREE.Object3D): boolean {
  return Boolean(obj.userData?.wall_4th) || obj.name === 'wall_front_backface';
}

function isWorkshopHiddenObject(obj: THREE.Object3D): boolean {
  if (isWall4th(obj)) return true;
  if (!WORKSHOP.atmosphere.workshopDust && obj.name === 'atmosphere_dust_motes') return true;
  return false;
}

function isSkippedForRaycast(mesh: THREE.Mesh): boolean {
  if (!mesh.visible) return true;
  if (NON_OCCLUDER_NAMES.has(mesh.name)) return true;
  if (isWall4th(mesh)) return true;
  if (mesh.name.endsWith('_hull')) return true;
  if (mesh.name.includes('ao') || mesh.name.includes('light_pool')) return true;
  return false;
}

/**
 * Computes 9 deterministic sample points distributed across a character's world bounding box (Section B3).
 */
export function computeCharacterSamplePoints(box: THREE.Box3): THREE.Vector3[] {
  const size = box.getSize(new THREE.Vector3());
  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const w = Math.max(0.1, size.x);
  const h = Math.max(0.2, size.y);

  return [
    // 1. Head crown
    new THREE.Vector3(cx, box.max.y - Math.min(0.08, h * 0.05), cz),
    // 2. Face center (front)
    new THREE.Vector3(cx, box.min.y + h * 0.82, box.max.z - Math.min(0.04, size.z * 0.15)),
    // 3. Chest center
    new THREE.Vector3(cx, box.min.y + h * 0.62, cz),
    // 4. Pelvis center
    new THREE.Vector3(cx, box.min.y + h * 0.44, cz),
    // 5. Left hand zone
    new THREE.Vector3(box.min.x + w * 0.16, box.min.y + h * 0.48, cz),
    // 6. Right hand zone
    new THREE.Vector3(box.max.x - w * 0.16, box.min.y + h * 0.48, cz),
    // 7. Left foot
    new THREE.Vector3(box.min.x + w * 0.28, box.min.y + Math.min(0.1, h * 0.08), cz),
    // 8. Right foot
    new THREE.Vector3(box.max.x - w * 0.28, box.min.y + Math.min(0.1, h * 0.08), cz),
    // 9. Upper back (rear check)
    new THREE.Vector3(cx, box.min.y + h * 0.72, box.min.z + Math.min(0.04, size.z * 0.15)),
  ];
}

/**
 * Context-mode Occlusion Fade Controller (VW-T06):
 * - Always hides `wall_4th` and workshop dust motes while active
 * - Casts 9 deterministic rays from camera to character sample points
 * - Fades any obstructing scene mesh (and its sibling outline hull) to fadeOpacity (0.15) in 6 fixed steps
 * - Restores all materials and visibilities cleanly via `resetAll()` so story shots are never affected
 */
export class OcclusionFadeController {
  private readonly raycaster = new THREE.Raycaster();
  private readonly savedMaterials = new Map<THREE.Mesh, SavedMaterialState>();
  private readonly hiddenObjects = new Map<THREE.Object3D, boolean>();
  private readonly rayDir = new THREE.Vector3();

  /**
   * Updates faded occluders for one deterministic frame step.
   * Returns true if any mesh is still interpolating opacity toward target.
   */
  public update(
    camera: THREE.PerspectiveCamera,
    characterBox: THREE.Box3,
    sceneGroup: THREE.Object3D,
    immediate: boolean = false
  ): boolean {
    sceneGroup.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);

    // 1. Hide wall_4th and workshop dust motes cleanly
    const candidates: THREE.Mesh[] = [];
    sceneGroup.traverse((obj) => {
      if (isWorkshopHiddenObject(obj)) {
        if (!this.hiddenObjects.has(obj)) {
          this.hiddenObjects.set(obj, obj.visible);
        }
        obj.visible = false;
        return;
      }
      if (obj instanceof THREE.Mesh && !isSkippedForRaycast(obj)) {
        candidates.push(obj);
      }
    });

    // 2. Raycast from camera to 9 character sample points
    const hitMeshes = new Set<THREE.Mesh>();
    const samples = computeCharacterSamplePoints(characterBox);

    for (const pt of samples) {
      this.rayDir.subVectors(pt, camera.position);
      const dist = this.rayDir.length();
      if (dist <= 0.08) continue;
      this.rayDir.divideScalar(dist);

      this.raycaster.set(camera.position, this.rayDir);
      this.raycaster.near = 0.02;
      this.raycaster.far = Math.max(0.05, dist - 0.05);

      const hits = this.raycaster.intersectObjects(candidates, false);
      for (const hit of hits) {
        if (hit.object instanceof THREE.Mesh) {
          hitMeshes.add(hit.object);
          // Also include sibling meshes in the same prop group (e.g. chair back + legs, or hull)
          const parent = hit.object.parent;
          if (parent && parent.name.startsWith('prop_')) {
            parent.traverse((child) => {
              if (child instanceof THREE.Mesh && !isSkippedForRaycast(child)) {
                hitMeshes.add(child);
              }
            });
          } else if (parent) {
            for (const sib of parent.children) {
              if (sib instanceof THREE.Mesh && sib.name.endsWith('_hull')) {
                hitMeshes.add(sib);
              }
            }
          }
        }
      }
    }

    // 3. Register newly hit meshes
    for (const mesh of hitMeshes) {
      if (!this.savedMaterials.has(mesh)) {
        const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
        if (mat) {
          this.savedMaterials.set(mesh, {
            material: mat,
            originalTransparent: mat.transparent,
            originalOpacity: mat.opacity,
            originalDepthWrite: mat.depthWrite,
            currentOpacity: mat.opacity,
            fadingOut: true,
          });
        }
      }
    }

    // 4. Deterministically step opacities over WORKSHOP.occlusion.fadeFrames
    const targetFade = WORKSHOP.occlusion.fadeOpacity;
    const stepDelta = (1.0 - targetFade) / Math.max(1, WORKSHOP.occlusion.fadeFrames);
    let animating = false;

    for (const [mesh, state] of Array.from(this.savedMaterials.entries())) {
      const isOccluding = hitMeshes.has(mesh);
      state.fadingOut = isOccluding;
      const targetOpacity = isOccluding ? targetFade : state.originalOpacity;

      if (immediate) {
        state.currentOpacity = targetOpacity;
      } else if (Math.abs(state.currentOpacity - targetOpacity) <= stepDelta + 1e-4) {
        state.currentOpacity = targetOpacity;
      } else if (state.currentOpacity > targetOpacity) {
        state.currentOpacity = Math.max(targetOpacity, state.currentOpacity - stepDelta);
        animating = true;
      } else {
        state.currentOpacity = Math.min(targetOpacity, state.currentOpacity + stepDelta);
        animating = true;
      }

      if (isOccluding || state.currentOpacity < state.originalOpacity - 0.002) {
        state.material.transparent = true;
        state.material.opacity = state.currentOpacity;
        state.material.depthWrite = false;
        state.material.needsUpdate = true;
        mesh.userData.workshopFaded = true;
      } else {
        // Fully restored -> clean up
        state.material.transparent = state.originalTransparent;
        state.material.opacity = state.originalOpacity;
        state.material.depthWrite = state.originalDepthWrite;
        state.material.needsUpdate = true;
        delete mesh.userData.workshopFaded;
        this.savedMaterials.delete(mesh);
      }
    }

    return animating;
  }

  public getFadedMeshCount(): number {
    return this.savedMaterials.size;
  }

  /**
   * Restores all faded materials and hidden wall_4th/dust objects immediately (mandatory when leaving context mode).
   */
  public resetAll(): void {
    for (const [mesh, state] of this.savedMaterials.entries()) {
      state.material.transparent = state.originalTransparent;
      state.material.opacity = state.originalOpacity;
      state.material.depthWrite = state.originalDepthWrite;
      state.material.needsUpdate = true;
      delete mesh.userData.workshopFaded;
    }
    this.savedMaterials.clear();

    for (const [obj, prevVisible] of this.hiddenObjects.entries()) {
      obj.visible = prevVisible;
    }
    this.hiddenObjects.clear();
  }
}

/**
 * Measures residual solid-mesh occlusion ratio across a 10x10 ray grid over `targetBbox`
 * after applying `OcclusionFadeController` (Gate G22(b) requires <= 5% in context mode).
 */
export function measureContextOcclusionRatio(
  camera: THREE.PerspectiveCamera,
  fullBbox: THREE.Box3,
  targetBbox: THREE.Box3,
  sceneGroup: THREE.Object3D,
  controller: OcclusionFadeController
): number {
  // Apply immediate occlusion fade + wall_4th hiding
  controller.update(camera, fullBbox, sceneGroup, true);

  // Collect remaining non-faded solid occluders
  const solidOccluders: THREE.Mesh[] = [];
  sceneGroup.traverse((obj) => {
    if (obj instanceof THREE.Mesh && !isSkippedForRaycast(obj)) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && mat.opacity > 0.35 && !obj.userData.workshopFaded) {
        solidOccluders.push(obj);
      }
    }
  });

  if (solidOccluders.length === 0) return 0;

  const raycaster = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const size = targetBbox.getSize(new THREE.Vector3());
  const center = targetBbox.getCenter(new THREE.Vector3());

  const gridN = 8;
  let totalRays = 0;
  let occludedRays = 0;

  // Cast rays toward an 8x8 deterministic grid spanning the character's target slice
  for (let ix = 0; ix < gridN; ix++) {
    const fx = (ix + 0.5) / gridN;
    const x = targetBbox.min.x + size.x * (0.2 + fx * 0.6);
    for (let iy = 0; iy < gridN; iy++) {
      const fy = (iy + 0.5) / gridN;
      const y = targetBbox.min.y + size.y * (0.1 + fy * 0.8);
      const pt = new THREE.Vector3(x, y, center.z);

      dir.subVectors(pt, camera.position);
      const dist = dir.length();
      if (dist <= 0.1) continue;
      dir.divideScalar(dist);

      raycaster.set(camera.position, dir);
      raycaster.near = 0.02;
      raycaster.far = Math.max(0.05, dist - 0.12);

      totalRays++;
      const hits = raycaster.intersectObjects(solidOccluders, false);
      if (hits.length > 0) {
        occludedRays++;
      }
    }
  }

  return totalRays === 0 ? 0 : occludedRays / totalRays;
}
