import * as THREE from 'three';
import { SCALE, chToWorld, metersToWorld } from '../../tokens/scale';
import { WORKSHOP } from '../../tokens/workshop';
import { createStyleToonMaterial } from '../style/ToonMaterialFactory';

/**
 * Isolated Studio Stage for Character Workshop (VW-T02):
 * - Circular turntable floor (radius = 2.0 CH) + seamless curved studio backdrop dome
 * - Dedicated 3-point neutral characterLight rig (<= 25° yaw, clean rim separation)
 * - ZERO dust motes / atmosphere clutter
 * - Toggleable Scale Reference overlay: floor grid, 1.0 CH height ruler, 2.0m door & 0.75m desk silhouettes
 */
export class WorkshopStage3D {
  public readonly group = new THREE.Group();
  public readonly lightsGroup = new THREE.Group();
  public readonly scaleGuidesGroup = new THREE.Group();
  public readonly actionStoolGroup = new THREE.Group();

  private readonly backdropMaterial: THREE.MeshBasicMaterial;
  private readonly floorMaterial: THREE.MeshToonMaterial;
  private readonly rimRingMaterial: THREE.MeshBasicMaterial;
  private readonly stoolSeatMesh: THREE.Mesh;
  private readonly stoolLegsGroup: THREE.Group;
  private backdropHex: string = WORKSHOP.stage.backdrop;

  constructor() {
    this.group.name = 'workshop_studio_stage';
    this.lightsGroup.name = 'workshop_studio_lights';
    this.scaleGuidesGroup.name = 'workshop_scale_guides';
    this.actionStoolGroup.name = 'workshop_action_stool';

    const floorRadius = chToWorld(WORKSHOP.stage.floorRadiusCH);

    // 1. Curved studio cyclorama backdrop sphere (BackSide, fog-free, neutral matte)
    this.backdropMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(this.backdropHex),
      side: THREE.BackSide,
      fog: false,
    });
    this.backdropMaterial.userData.toonCertified = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(24, 24, 16), this.backdropMaterial);
    dome.name = 'studio_backdrop_dome';
    this.group.add(dome);

    // 2. Turntable circular pedestal disc (y <= 0 so character feet sit cleanly on y = 0)
    this.floorMaterial = createStyleToonMaterial({
      color: '#3a3a45',
      layer: 'back',
    });
    const floorDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(floorRadius, floorRadius * 1.03, 0.14, 48),
      this.floorMaterial
    );
    floorDisc.position.y = -0.07;
    floorDisc.receiveShadow = true;
    floorDisc.name = 'studio_turntable_floor';
    this.group.add(floorDisc);

    // Subtle concentric turntable ring
    this.rimRingMaterial = new THREE.MeshBasicMaterial({
      color: '#636675',
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    });
    this.rimRingMaterial.userData.toonCertified = true;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(floorRadius * 0.62, floorRadius * 0.635, 48),
      this.rimRingMaterial
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.003;
    ring.name = 'studio_turntable_ring';
    this.group.add(ring);

    // 2b. Hidden-by-default wooden studio stool for `sit_drink` (height adapts to seated pelvisY!)
    const stoolWoodMat = createStyleToonMaterial({ color: '#7a5234', layer: 'mid' });
    const stoolLegMat = createStyleToonMaterial({ color: '#5b3c25', layer: 'mid' });
    this.stoolSeatMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.30, 0.055, 20),
      stoolWoodMat
    );
    this.stoolSeatMesh.castShadow = true;
    this.stoolSeatMesh.receiveShadow = true;
    this.actionStoolGroup.add(this.stoolSeatMesh);

    this.stoolLegsGroup = new THREE.Group();
    const legOffsets: [number, number][] = [
      [-0.19, -0.19],
      [0.19, -0.19],
      [-0.19, 0.19],
      [0.19, 0.19],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 1.0, 8), stoolLegMat);
      leg.position.set(lx, 0.5, lz);
      leg.castShadow = true;
      this.stoolLegsGroup.add(leg);
    }
    const brace = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.014, 6, 16), stoolLegMat);
    brace.rotation.x = Math.PI / 2;
    brace.position.y = 0.36;
    this.stoolLegsGroup.add(brace);
    this.actionStoolGroup.add(this.stoolLegsGroup);
    this.actionStoolGroup.visible = false;
    this.group.add(this.actionStoolGroup);

    // 3. Dedicated 3-Point Studio Character Light Rig (neutral white key within 25° yaw, cool fill, crisp rim)
    const keyLight = new THREE.DirectionalLight('#fff8ec', 2.05);
    keyLight.position.set(2.4, 5.4, 6.2); // ~21° yaw offset (<= STYLE.characterLight.maxYawOffsetDeg)
    keyLight.castShadow = false;
    this.lightsGroup.add(keyLight);

    const fillHemi = new THREE.HemisphereLight('#c4d4f2', '#4c464a', 1.15);
    this.lightsGroup.add(fillHemi);

    const rimLight = new THREE.DirectionalLight('#e3eeff', 1.1);
    rimLight.position.set(-3.2, 4.2, -5.0);
    rimLight.castShadow = false;
    this.lightsGroup.add(rimLight);

    this.group.add(this.lightsGroup);

    // 4. Toggleable Scale Grid & Real-Meter Reference Props (1.0 CH, 2.0m door, 0.75m desk)
    this.buildScaleGuides();
    this.scaleGuidesGroup.visible = false;
    this.group.add(this.scaleGuidesGroup);
  }

  private buildScaleGuides(): void {
    const gridSize = metersToWorld(4.0);
    const grid = new THREE.GridHelper(gridSize, 8, '#ffd84a', '#525566');
    grid.position.y = 0.005;
    this.scaleGuidesGroup.add(grid);

    const chHeight = chToWorld(1.0); // 1.70m = 2.04 world units
    const guideLineMat = new THREE.MeshBasicMaterial({
      color: '#ffd84a',
      transparent: true,
      opacity: 0.75,
    });
    guideLineMat.userData.toonCertified = true;

    // 1.0 CH Vertical Ruler Bar placed cleanly to the left (-1.35)
    const rulerX = -1.35;
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.025, chHeight, 0.025), guideLineMat);
    pole.position.set(rulerX, chHeight / 2, -0.35);
    this.scaleGuidesGroup.add(pole);

    // Horizontal 1.0 CH cap bar + 0.5m / 1.0m / 1.5m ticks
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.024, 0.024), guideLineMat);
    topCap.position.set(rulerX + 0.2, chHeight, -0.35);
    this.scaleGuidesGroup.add(topCap);

    for (const m of [0.5, 1.0, 1.5]) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.018), guideLineMat);
      tick.position.set(rulerX + 0.08, metersToWorld(m), -0.35);
      this.scaleGuidesGroup.add(tick);
    }

    // Ghost 2.0m Door frame reference on far right (+1.65, never occluding actor)
    const doorW = metersToWorld(SCALE.realMeters.doorWidth);
    const doorH = metersToWorld(SCALE.realMeters.doorHeight);
    const ghostMat = new THREE.MeshBasicMaterial({
      color: '#9fb8ff',
      transparent: true,
      opacity: 0.22,
      wireframe: true,
    });
    ghostMat.userData.toonCertified = true;
    const doorRef = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.08), ghostMat);
    doorRef.position.set(1.65, doorH / 2, -0.55);
    doorRef.name = 'scale_ref_door_2m';
    this.scaleGuidesGroup.add(doorRef);

    // Ghost 0.75m Desk reference on left-back (-1.75, never occluding actor)
    const deskW = metersToWorld(SCALE.realMeters.deskWidth * 0.75);
    const deskH = metersToWorld(SCALE.realMeters.deskHeight);
    const deskD = metersToWorld(SCALE.realMeters.deskDepth * 0.75);
    const deskRef = new THREE.Mesh(new THREE.BoxGeometry(deskW, deskH, deskD), ghostMat);
    deskRef.position.set(-1.85, deskH / 2, -0.75);
    deskRef.name = 'scale_ref_desk_075m';
    this.scaleGuidesGroup.add(deskRef);
  }

  public setActionStool(
    visible: boolean,
    seatTopY = 0.36,
    seatOffsetZ = -0.10,
    yawRad = 0
  ): void {
    this.actionStoolGroup.visible = visible;
    if (!visible) return;
    const clampedTopY = Math.max(0.10, seatTopY);
    const slabH = 0.055;
    const legH = Math.max(0.045, clampedTopY - slabH);
    this.stoolSeatMesh.position.set(0, clampedTopY - slabH * 0.5, 0);
    this.stoolLegsGroup.scale.set(1, legH, 1);
    const sinY = Math.sin(yawRad);
    const cosY = Math.cos(yawRad);
    this.actionStoolGroup.position.set(sinY * seatOffsetZ, 0, cosY * seatOffsetZ);
    this.actionStoolGroup.rotation.set(0, yawRad, 0);
  }

  public setBackdropColor(hex: string): void {
    if (hex === this.backdropHex) return;
    this.backdropHex = hex;
    const c = new THREE.Color(hex);
    this.backdropMaterial.color.copy(c);
    // Keep turntable floor subtly lighter than backdrop for crisp contact separation
    const floorColor = c.clone().offsetHSL(0, -0.02, 0.08);
    this.floorMaterial.color.copy(floorColor);
  }

  public getBackdropColor(): string {
    return this.backdropHex;
  }

  public setShowScaleGrid(visible: boolean): void {
    this.scaleGuidesGroup.visible = visible;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
    this.lightsGroup.visible = visible;
    if (!visible) {
      this.actionStoolGroup.visible = false;
    }
  }
}
