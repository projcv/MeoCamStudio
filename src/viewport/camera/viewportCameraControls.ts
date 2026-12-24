import * as THREE from 'three';
import { CinematicCameraController } from '../../../studio-core/src/engine/CinematicCameraController';
import { WORKSHOP } from '../../../studio-core/src/tokens/workshop';
import {
  interpolateAssetTransform,
  type PlacedSceneAsset,
} from '../../studio/assetLibrary';
import type { StudioViewportProps, ViewportOrbitState } from '../types';

/**
 * Creates the canonical pure-deterministic camera controller shared across
 * live preview, still capture, MP4 export, and QA probes (GĐ1 / R9).
 */
export function createPureDeterministicCameraController(): CinematicCameraController {
  return new CinematicCameraController({ pureDeterministic: true });
}

export interface ViewportPointerControlDeps {
  dom: HTMLCanvasElement;
  camera: THREE.PerspectiveCamera;
  placedAssets3DGroup: THREE.Group;
  getProps: () => StudioViewportProps;
  orbitRef: { current: ViewportOrbitState };
  getStageSpace: () => { center: THREE.Vector3; meterToStage: number };
  requestRender: () => void;
}

/**
 * Attaches pointer drag-to-orbit inspection, wheel zoom, double-click reset,
 * and 3D raycast selection/drag for placed scene assets. Returns a cleanup disposer.
 */
export function attachViewportPointerControls(deps: ViewportPointerControlDeps): () => void {
  const { dom, camera, placedAssets3DGroup, getProps, orbitRef, getStageSpace, requestRender } = deps;
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const dragHitPoint = new THREE.Vector3();
  const dragOffsetXZ = new THREE.Vector2();
  let dragging3DAssetId: string | null = null;

  const updatePointerNdc = (e: PointerEvent) => {
    const rect = dom.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  };

  const findPlacedInstanceId = (obj: THREE.Object3D | null): string | null => {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (typeof cur.userData?.placedInstanceId === 'string') {
        return cur.userData.placedInstanceId;
      }
      cur = cur.parent;
    }
    return null;
  };

  const onPointerDown = (e: PointerEvent) => {
    const p = getProps();
    const { center: lastStageCenter, meterToStage: lastMeterToStage } = getStageSpace();
    if (
      p.inspectorMode === 'stage' &&
      p.placedAssets &&
      p.placedAssets.length > 0 &&
      placedAssets3DGroup.visible
    ) {
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(placedAssets3DGroup.children, true);
      for (const h of hits) {
        const instId = findPlacedInstanceId(h.object);
        if (!instId) continue;
        const targetPlaced = p.placedAssets.find((pl) => pl.instanceId === instId);
        if (!targetPlaced || targetPlaced.locked) continue;
        p.onSelectPlacedAsset?.(instId);
        const tf = interpolateAssetTransform(targetPlaced, p.currentFrame);
        dragPlane.constant = -(tf.worldY * lastMeterToStage);
        if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
          const objWorldX = lastStageCenter.x + tf.worldX * lastMeterToStage;
          const objWorldZ = lastStageCenter.z + tf.worldZ * lastMeterToStage;
          dragOffsetXZ.set(objWorldX - dragHitPoint.x, objWorldZ - dragHitPoint.z);
          dragging3DAssetId = instId;
          dom.setPointerCapture(e.pointerId);
          requestRender();
          return;
        }
      }
    }

    orbitRef.current.dragging = true;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    dom.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (dragging3DAssetId) {
      const p = getProps();
      const target = p.placedAssets?.find((pl) => pl.instanceId === dragging3DAssetId);
      if (!target || !p.onUpdatePlacedAsset) return;
      const { center: lastStageCenter, meterToStage: lastMeterToStage } = getStageSpace();
      updatePointerNdc(e);
      raycaster.setFromCamera(pointerNdc, camera);
      if (raycaster.ray.intersectPlane(dragPlane, dragHitPoint)) {
        const invScale = 1 / Math.max(0.1, lastMeterToStage);
        const nextWorldX = Number(
          THREE.MathUtils.clamp(
            (dragHitPoint.x + dragOffsetXZ.x - lastStageCenter.x) * invScale,
            -4.5,
            4.5
          ).toFixed(2)
        );
        const nextWorldZ = Number(
          THREE.MathUtils.clamp(
            (dragHitPoint.z + dragOffsetXZ.y - lastStageCenter.z) * invScale,
            -4.5,
            4.5
          ).toFixed(2)
        );
        const nextPlaced: PlacedSceneAsset = {
          ...target,
          worldX: nextWorldX,
          worldZ: nextWorldZ,
          keyframes: target.keyframes.map((k) =>
            k.frame === p.currentFrame ? { ...k, worldX: nextWorldX, worldZ: nextWorldZ } : k
          ),
        };
        p.onUpdatePlacedAsset(nextPlaced);
        requestRender();
      }
      return;
    }
    if (!orbitRef.current.dragging) return;
    const dx = e.clientX - orbitRef.current.lastX;
    const dy = e.clientY - orbitRef.current.lastY;
    orbitRef.current.lastX = e.clientX;
    orbitRef.current.lastY = e.clientY;
    orbitRef.current.azimuth -= dx * 0.007;
    orbitRef.current.elevation -= dy * 0.005;
    requestRender();
  };

  const onPointerUp = (e: PointerEvent) => {
    dragging3DAssetId = null;
    orbitRef.current.dragging = false;
    if (dom.hasPointerCapture(e.pointerId)) {
      dom.releasePointerCapture(e.pointerId);
    }
  };

  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const isCharMode = getProps().inspectorMode === 'character';
    const minZ = isCharMode ? WORKSHOP.camera.dollyScaleRange[0] : 0.55;
    const maxZ = isCharMode ? WORKSHOP.camera.dollyScaleRange[1] : 1.75;
    orbitRef.current.zoom = THREE.MathUtils.clamp(
      orbitRef.current.zoom + e.deltaY * 0.0008,
      minZ,
      maxZ
    );
    requestRender();
  };

  const onDoubleClick = () => {
    orbitRef.current.azimuth = 0;
    orbitRef.current.elevation = 0;
    orbitRef.current.zoom = 1;
    requestRender();
  };

  dom.addEventListener('pointerdown', onPointerDown);
  dom.addEventListener('pointermove', onPointerMove);
  dom.addEventListener('pointerup', onPointerUp);
  dom.addEventListener('wheel', onWheel, { passive: false });
  dom.addEventListener('dblclick', onDoubleClick);

  return () => {
    dom.removeEventListener('pointerdown', onPointerDown);
    dom.removeEventListener('pointermove', onPointerMove);
    dom.removeEventListener('pointerup', onPointerUp);
    dom.removeEventListener('wheel', onWheel);
    dom.removeEventListener('dblclick', onDoubleClick);
  };
}
