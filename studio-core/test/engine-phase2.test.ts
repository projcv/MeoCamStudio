import { describe, expect, it } from 'vitest';
import { buildSceneV3 } from '../../src/scene/buildScene';
import { validateSceneSpecV3 } from '../../src/scene/SceneSpec';
import { ALL_SCENE_SPECS_V3, getSceneSpecV3 } from '../../src/scene/specs';
import { CANONICAL_SCENE_IDS, resolveCanonicalSceneId } from '../src/tokens/scene.tokens';
import { evaluateThrownPropTrajectory } from '../src/engine/physics/ThrowPhysics3D';
import { evaluateInteractionSequence, parseActChain } from '../src/engine/interaction/verbs';
import { COMMAND_REGISTRY, THEME_PACKS } from '../src/engine/core/CommandRegistry';
import { parseAndValidateScript } from '../../pipeline/scriptParser';
import { buildRuntimePackManifest, createDefaultProjectWorkspace } from '../../src/studio/projectRegistry';
import { BUILTIN_STUDIO_ASSETS } from '../../src/studio/assetLibrary';
import manifestJson from '../src/packs/storytelling/manifest.json';
import voiceProfilesJson from '../../voice-engine/profiles.json';
import type { PackManifest } from '../src/schemas';

const BASE_MANIFEST = manifestJson as unknown as PackManifest;
const KNOWN_OBJECT_IDS = new Set<string>(BUILTIN_STUDIO_ASSETS.map((item) => item.assetId));

const PHASE2_NEW_SCENES = [
  'kitchen_home',
  'living_room_modern',
  'rice_field_farm',
  'workshop_garage',
  'hospital_clinic',
  'train_station',
  'underwater_reef',
  'city_street_day',
  'park_garden',
  'mountain_pass',
] as const;

describe('Phase 2: 10 New 3D Scenes, ThrowPhysics3D, Theme Packs & Zero-Error Validation', () => {
  it('registers all 36 canonical scenes, validates every spec within ±10% real dims, and builds/disposes cleanly', () => {
    expect(CANONICAL_SCENE_IDS).toHaveLength(36);
    expect(ALL_SCENE_SPECS_V3).toHaveLength(36);

    // Every Phase 2 scene validates, builds genuine 3D meshes, has stageMarks, and disposes without error
    for (const id of PHASE2_NEW_SCENES) {
      const spec = getSceneSpecV3(id);
      const val = validateSceneSpecV3(spec);
      expect(val.valid, `${id} errors: ${val.errors.join('; ')}`).toBe(true);
      expect(spec.stageMarks.some((m) => m.id === 'center')).toBe(true);
      expect(spec.stageMarks.some((m) => m.id === 'partner')).toBe(true);

      const built = buildSceneV3(id, { seed: 77, enableShadows: false });
      try {
        let meshCount = 0;
        built.root.traverse((obj) => {
          if ('isMesh' in obj && obj.isMesh) meshCount++;
        });
        expect(meshCount, `${id} must contain rich 3D geometry`).toBeGreaterThan(8);
      } finally {
        built.dispose();
      }
    }

    // Aliases resolve cleanly to canonical IDs
    expect(resolveCanonicalSceneId('kitchen')).toBe('kitchen_home');
    expect(resolveCanonicalSceneId('living_room')).toBe('living_room_modern');
    expect(resolveCanonicalSceneId('hospital_room')).toBe('hospital_clinic');
    expect(resolveCanonicalSceneId('park_bench')).toBe('park_garden');
    expect(resolveCanonicalSceneId('bus_stop')).toBe('city_street_day');
    expect(resolveCanonicalSceneId('ocean_reef')).toBe('underwater_reef');
  });

  it('covers all 36 canonical scenes in THEME_PACKS and promotes throw/catch to SUPPORTED in CommandRegistry', () => {
    expect(COMMAND_REGISTRY.version).toBe('3.1.0-phase2');
    expect(COMMAND_REGISTRY.verbs.throw.status).toBe('SUPPORTED');
    expect(COMMAND_REGISTRY.verbs.catch.status).toBe('SUPPORTED');

    const covered = new Set(THEME_PACKS.flatMap((pack) => pack.scenes));
    expect(covered.size).toBe(36);
    for (const id of CANONICAL_SCENE_IDS) {
      expect(covered.has(id), `THEME_PACKS should include ${id}`).toBe(true);
    }
  });

  it('simulates deterministic 3D ballistic arc, damped surface bounces, spin, and settlement in ThrowPhysics3D', () => {
    const start: [number, number, number] = [0, 1.4, 0];
    const target: [number, number, number] = [0, 0.05, 2.2];

    const airborne = evaluateThrownPropTrajectory({
      startPos: start,
      targetPos: target,
      flightU: 0.30,
      actorScale: 1,
      catchByPartner: false,
      surfaceY: 0.05,
    });
    expect(airborne.phase).toBe('airborne');
    expect(airborne.position.y).toBeGreaterThan(1.1);
    expect(airborne.rotationEuler[0]).toBeGreaterThan(0.5);

    const bounce1 = evaluateThrownPropTrajectory({
      startPos: start,
      targetPos: target,
      flightU: 0.73,
      actorScale: 1,
      catchByPartner: false,
      surfaceY: 0.05,
    });
    expect(bounce1.phase).toBe('bouncing');
    expect(bounce1.bounceCount).toBe(1);
    expect(bounce1.position.y).toBeGreaterThan(0.15);

    const settled = evaluateThrownPropTrajectory({
      startPos: start,
      targetPos: target,
      flightU: 0.98,
      actorScale: 1,
      catchByPartner: false,
      surfaceY: 0.05,
    });
    expect(settled.phase).toBe('settled');
    expect(settled.position.y).toBeCloseTo(0.05, 3);
    expect(settled.rotationEuler[0]).toBe(0);
  });

  it('transfers thrown prop atomically into partner hands without duplication when throwing to partner', () => {
    const steps = parseActChain('throw(letter, partner)');
    const midFlight = evaluateInteractionSequence({
      frame: 22,
      shotStartFrame: 0,
      shotEndFrame: 36,
      steps,
      stageMarks: { center: [0, 0, 0], partner: [1.5, 0, 0.6] },
      propScenePositions: {},
      partnerPos: [1.5, 0, 0.6],
      actorWorldScale: 1.0,
    });
    expect(midFlight.holdingPropId).toBeNull();
    expect(midFlight.thrownPropId).toBe('letter');
    expect(midFlight.thrownPropWorldPos).not.toBeNull();
    expect(midFlight.thrownPropPhase).toBe('airborne');
    expect(midFlight.partnerState?.holdingPropId).toBeNull();

    const caught = evaluateInteractionSequence({
      frame: 34,
      shotStartFrame: 0,
      shotEndFrame: 36,
      steps,
      stageMarks: { center: [0, 0, 0], partner: [1.5, 0, 0.6] },
      propScenePositions: {},
      partnerPos: [1.5, 0, 0.6],
      actorWorldScale: 1.0,
    });
    expect(caught.thrownPropWorldPos).toBeNull();
    expect(caught.thrownPropId).toBeNull();
    expect(caught.thrownPropPhase).toBe('caught');
    expect(caught.partnerState?.holdingPropId).toBe('letter');
  });

  it('parses a multi-scene Phase 2 script across all 10 new scenes with weather, lighting, and throw/catch with zero errors', () => {
    const ws = createDefaultProjectWorkspace();
    const runtime = buildRuntimePackManifest(BASE_MANIFEST, ws);

    const script = `---
slug: phase2-all-10-scenes
title: "Hành trình qua 10 bối cảnh 3D Phase 2"
pack: storytelling
formats: [long_16x9]
rights: original
sources: ["Phase 2 Test"]
target_duration_sec: 45
highlights:
  - { id: h1, from: L001, to: L010, title: "10 bối cảnh Phase 2" }
---

## @scene kitchen_home time=day
@lighting sunrise temp=5400 intensity=1.1
{#L001 mood=warm speaker=host_meocam partner=co_giao cam=establishing_wide visual=host action=talk} Chào buổi sáng từ gian bếp ấm cúng của gia đình!

## @scene living_room_modern time=day
{#L002 mood=happy speaker=host_meocam partner=ong_giao cam=reaction two_shot=true visual=host act=throw(letter,partner)} Mời ông đón lấy bức thư mới gửi đến phòng khách nhé!

## @scene rice_field_farm time=dusk
@weather wind intensity=0.5 wind=0.7
{#L003 mood=warm speaker=host_meocam cam=establishing_wide visual=host action=wave} Cánh đồng lúa chín vàng rực dưới ánh chiều tà!

## @scene workshop_garage time=day
{#L004 mood=intense speaker=host_meocam cam=readable_action visual=host action=point} Trong xưởng cơ khí hôm nay chúng ta sẽ kiểm tra động cơ mới.

## @scene hospital_clinic time=day
{#L005 mood=warm speaker=host_meocam partner=bac_si cam=ots visual=host action=talk} Bác sĩ kiểm tra xong rồi, sức khỏe rất tốt!

## @scene train_station time=dusk
@lighting sunset temp=3400 intensity=1.15
{#L006 mood=dramatic speaker=host_meocam cam=establishing_wide visual=host action=run} Chuyến tàu chiều sắp rời ga rồi, nhanh chân lên nào!

## @scene underwater_reef time=day
{#L007 mood=mysterious speaker=host_meocam cam=orbit visual=host action=point} Dưới rạn san hô đại dương có cả một rương kho báu lấp lánh!

## @scene city_street_day time=day
{#L008 mood=happy speaker=host_meocam cam=establishing_wide visual=host action=walk} Phố lớn ban ngày nhộn nhịp quá, xe buýt sắp tới trạm rồi!

## @scene park_garden time=day
@weather wind intensity=0.45 wind=0.5
{#L009 mood=warm speaker=host_meocam partner=co_giao cam=reaction two_shot=true visual=host action=clap} Đài phun nước và vườn hoa công viên thật yên bình!

## @scene mountain_pass time=dusk
@weather fog intensity=0.55 fog=0.5
{#L010 mood=happy speaker=host_meocam cam=reveal_pullback visual=host action=celebrate} Đứng trên đỉnh đèo nhìn xuống thung lũng mây thật hùng vĩ!
`;

    const parsed = parseAndValidateScript(
      script,
      runtime,
      voiceProfilesJson.supported_tags,
      KNOWN_OBJECT_IDS
    );
    expect(parsed.issues.filter((i) => i.severity === 'error')).toEqual([]);
    expect(parsed.script?.lines).toHaveLength(10);
  });
});
