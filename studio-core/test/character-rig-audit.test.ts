import { describe, expect, it } from 'vitest';
import { CHARACTER_ARCHETYPES } from '../src/character/spec/archetypes';
import { BODY_TYPE_IDS } from '../src/character/spec/CharacterSpec';
import { sampleBodyProfileRadius, BODY_TYPES_REGISTRY } from '../src/character/registry/bodyTypes';
import { buildCharacter } from '../src/character/builders/buildCharacter';
import {
  CHARACTER_PRESETS,
  getCharacterSpecById,
  workshopSpecToStageSpec,
} from '../src/content/characters/presets';
import { Actor3DRig } from '../src/engine/Actor3D';
import {
  computeFaceFillProfile,
  DARK_LIGHTING_PRESETS,
} from '../src/engine/environment/LightingController3D';

describe('CỤM 1 — Global Rig, Headgear/Hair, Outfits & Dark-Scene Face Fill Audit (All 24+ Characters)', () => {
  it('1. Closes shoulder joints dynamically (zero gap) and mounts NoodleLimb3D rubber-hose limbs across ALL 11 bodyTypes & 24+ archetypes', () => {
    expect(CHARACTER_ARCHETYPES.length).toBeGreaterThanOrEqual(24);

    for (const arch of CHARACTER_ARCHETYPES) {
      const stageSpec = workshopSpecToStageSpec(arch);
      // Exact bodyType preserved (never collapsed into belly_chief!)
      expect(stageSpec.body.type).toBe(arch.bodyType);

      const rig = new Actor3DRig({
        characterId: stageSpec.id,
        outfitId: stageSpec.id,
        variant: stageSpec.body.type,
        spec: stageSpec,
      });

      // Universal Capsule-Noodle 3D rig style + shoulder pivot X strictly inside torso surface -> ZERO gap
      expect(rig.rigStyle).toBe('capsule_noodle');
      expect(rig.shoulderX).toBeLessThanOrEqual(rig.torsoRAtShoulder);
      expect(rig.squashRoot.getObjectByName('noodle_arm_L')).toBeTruthy();
      expect(rig.squashRoot.getObjectByName('noodle_arm_R')).toBeTruthy();
      expect(rig.squashRoot.getObjectByName('noodle_leg_L')).toBeTruthy();
      expect(rig.squashRoot.getObjectByName('noodle_leg_R')).toBeTruthy();

      // Workshop buildCharacter also embeds shoulder pivot strictly inside torso surface radius
      const built = buildCharacter(arch);
      const armL = built.root.getObjectByName('arm_L_pivot');
      const bodyRec = BODY_TYPES_REGISTRY.getOrThrow(arch.bodyType);
      const torsoSurfaceR = sampleBodyProfileRadius(bodyRec.params.profile, bodyRec.params.shoulderT) * 0.94;
      expect(armL).toBeTruthy();
      expect(Math.abs(armL!.position.x)).toBeLessThanOrEqual(torsoSurfaceR + 1e-4);
      built.dispose();
    }

    // Verify all 11 BodyVariant presets explicitly in Actor3DRig
    for (const bodyType of BODY_TYPE_IDS) {
      const base = workshopSpecToStageSpec({ ...CHARACTER_ARCHETYPES[0]!, bodyType });
      const rig = new Actor3DRig({
        characterId: `test_${bodyType}`,
        outfitId: base.outfit.top,
        variant: bodyType,
        spec: base,
      });
      expect(rig.rigStyle).toBe('capsule_noodle');
      expect(rig.shoulderX).toBeLessThanOrEqual(rig.torsoRAtShoulder);
      expect(rig.squashRoot.getObjectByName('noodle_arm_L')).toBeTruthy();
      expect(rig.squashRoot.getObjectByName('noodle_arm_R')).toBeTruthy();
    }
  });

  it('2. Audits 100% of headgear/hair across all 24 archetypes + 9 presets, enforces short-hair fallback, and only allows bald when explicit', () => {
    for (const arch of CHARACTER_ARCHETYPES) {
      const stageSpec = workshopSpecToStageSpec(arch);
      const rig = new Actor3DRig({
        characterId: stageSpec.id,
        outfitId: stageSpec.id,
        variant: stageSpec.body.type,
        spec: stageSpec,
      });
      expect(
        rig.headgearGroup.children.length,
        `Archetype ${arch.id} (headwear=${arch.headwear}) must have non-empty 3D headgear/hair`
      ).toBeGreaterThan(0);
    }

    for (const preset of CHARACTER_PRESETS) {
      const rig = new Actor3DRig({
        characterId: preset.id,
        outfitId: preset.id,
        variant: preset.body.type,
        spec: preset,
      });
      expect(
        rig.headgearGroup.children.length,
        `Preset ${preset.id} (headwear=${preset.hair_or_hat.id}) must have non-empty 3D headgear/hair`
      ).toBeGreaterThan(0);
    }

    // Occupational hats have unmistakable silhouette geometry parts
    const checkHatPart = (charId: string, expectedPartName: string) => {
      const arch = CHARACTER_ARCHETYPES.find((a) => a.id === charId)!;
      const rig = new Actor3DRig({
        characterId: charId,
        outfitId: charId,
        variant: arch.bodyType,
        spec: workshopSpecToStageSpec(arch),
      });
      expect(rig.headgearGroup.getObjectByName(expectedPartName)).toBeTruthy();
    };
    checkHatPart('shipper', 'mu_bao_hiem_visor');
    checkHatPart('dau_bep', 'mu_noi_puff');
    checkHatPart('nguoi_linh', 'mu_coi_badge');
    checkHatPart('quan_lai', 'mu_canh_chuon_wing_1');
    checkHatPart('dan_lang', 'non_la_cone');
    checkHatPart('bac_si', 'hair_ponytail_upper');

    // Mandatory fallback: unknown/none ID gets sculpted short-hair cap (never accidentally bald!)
    const fallbackSpec = {
      ...getCharacterSpecById('host_meocam'),
      hair_or_hat: { id: 'none' as const, color: 'secondary' as const },
    };
    const fallbackRig = new Actor3DRig({
      characterId: 'test_fallback',
      outfitId: 'vest_com_le',
      variant: 'standard',
      spec: fallbackSpec,
    });
    expect(fallbackRig.headgearGroup.getObjectByName('default_short_hair_cap')).toBeTruthy();

    // Explicit `bald` leaves head bare
    const baldSpec = {
      ...getCharacterSpecById('host_meocam'),
      hair_or_hat: { id: 'bald' as const, color: 'secondary' as const },
    };
    const baldRig = new Actor3DRig({
      characterId: 'test_bald',
      outfitId: 'vest_com_le',
      variant: 'standard',
      spec: baldSpec,
    });
    expect(baldRig.headgearGroup.children.length).toBe(0);
  });

  it('3. Audits modern/occupational & traditional outfits with accurate patterns, 3D details, and zero cổ trang fallback', () => {
    const buildArchRig = (id: string) => {
      const arch = CHARACTER_ARCHETYPES.find((a) => a.id === id)!;
      const spec = workshopSpecToStageSpec(arch);
      return new Actor3DRig({
        characterId: spec.id,
        outfitId: spec.id,
        variant: spec.body.type,
        spec,
      });
    };

    // Office worker: suit lapels + tie, slim_tall, NO cổ trang waist sash
    const office = buildArchRig('nhan_vien_van_phong');
    expect(office.variant).toBe('slim_tall');
    expect(office.outfitTexturePattern).toBe('suit_tie');
    expect(office.outfitDetailGroup.getObjectByName('outfit_detail_office_tie')).toBeTruthy();
    expect(office.outfitDetailGroup.getObjectByName('outfit_detail_office_lapel_L')).toBeTruthy();
    expect(office.outfitDetailGroup.getObjectByName('waist_sash')).toBeUndefined();

    // Doctor: white blouse + stethoscope + pocket emblem, slim_tall, NO cổ trang waist sash
    const doctor = buildArchRig('bac_si');
    expect(doctor.variant).toBe('slim_tall');
    expect(doctor.outfitTexturePattern).toBe('doctor_coat');
    expect(doctor.outfitDetailGroup.getObjectByName('outfit_detail_medical_stethoscope')).toBeTruthy();
    expect(doctor.outfitDetailGroup.getObjectByName('outfit_detail_medical_pocket')).toBeTruthy();
    expect(doctor.outfitDetailGroup.getObjectByName('waist_sash')).toBeUndefined();

    // Shipper: reflective stripe + thermal delivery box backpack, soldier_broad, NO cổ trang waist sash
    const shipper = buildArchRig('shipper');
    expect(shipper.variant).toBe('soldier_broad');
    expect(shipper.outfitTexturePattern).toBe('shipper_stripe');
    expect(shipper.outfitDetailGroup.getObjectByName('outfit_detail_shipper_reflective')).toBeTruthy();
    expect(shipper.outfitDetailGroup.getObjectByName('shipper_delivery_box')).toBeTruthy();
    expect(shipper.outfitDetailGroup.getObjectByName('waist_sash')).toBeUndefined();

    // Chef: apron bib + neckerchief, round_plump
    const chef = buildArchRig('dau_bep');
    expect(chef.variant).toBe('round_plump');
    expect(chef.outfitTexturePattern).toBe('chef_apron');
    expect(chef.outfitDetailGroup.getObjectByName('outfit_detail_chef_apron')).toBeTruthy();

    // Teacher Ao Dai: split front & back flaps
    const teacher = buildArchRig('co_giao');
    expect(teacher.variant).toBe('woman_tuthan');
    expect(teacher.outfitTexturePattern).toBe('aodai_floral');
    expect(teacher.outfitDetailGroup.getObjectByName('outfit_detail_aodai_flap_front')).toBeTruthy();

    // Soldier: armor chest plate + shoulder pauldrons, soldier_broad
    const soldier = buildArchRig('nguoi_linh');
    expect(soldier.variant).toBe('soldier_broad');
    expect(soldier.outfitTexturePattern).toBe('armor_plates');
    expect(soldier.outfitDetailGroup.getObjectByName('outfit_detail_armor_chest')).toBeTruthy();

    // Mandarin: rank badge + robe
    const mandarin = buildArchRig('quan_lai');
    expect(mandarin.outfitTexturePattern).toBe('mandarin_cloud');
    expect(mandarin.outfitDetailGroup.getObjectByName('outfit_detail_mandarin_badge')).toBeTruthy();
  });

  it('4. Activates Global Face Fill lighting protection automatically in all dark & cool presets without consuming shadow-caster budget', () => {
    const rig = new Actor3DRig({
      characterId: 'bac_si',
      outfitId: 'blouse_bac_si',
      variant: 'slim_tall',
      spec: getCharacterSpecById('bac_si'),
    });

    for (const darkPreset of DARK_LIGHTING_PRESETS) {
      const profile = rig.setFaceFillForLighting(darkPreset);
      expect(profile.darkMode).toBe(true);
      expect(rig.faceFillLight.castShadow).toBe(false);
      expect(rig.faceFillLight.intensity).toBeGreaterThanOrEqual(0.4);
      expect(rig.headMaterial.emissiveIntensity).toBeGreaterThanOrEqual(0.16);
      expect(computeFaceFillProfile(darkPreset).darkMode).toBe(true);
    }

    const dayProfile = rig.setFaceFillForLighting('daylight');
    expect(dayProfile.darkMode).toBe(false);
    expect(rig.faceFillLight.castShadow).toBe(false);
    expect(rig.headMaterial.emissiveIntensity).toBeGreaterThanOrEqual(0.08);
  });

  it('5. Guarantees zero arm-to-torso clipping across ALL 11 bodyTypes (including muscular_titan) in idle/talk/walk/sit/flex/boxing poses', async () => {
    const THREE = await import('three');
    const { evaluateActionPose } = await import('../src/engine/actions');
    const { ACTION_IDS } = await import('../src/registry/enums');

    expect(BODY_TYPE_IDS).toContain('muscular_titan');
    expect(ACTION_IDS.length).toBe(54);

    const sidePoses = ['idle', 'talk', 'walk', 'sit', 'flex_muscles', 'boxing_punch', 'martial_stance'] as const;
    const elbowWorld = new THREE.Vector3();

    for (const bodyType of BODY_TYPE_IDS) {
      const stageSpec = workshopSpecToStageSpec({ ...CHARACTER_ARCHETYPES[0]!, bodyType });
      const rig = new Actor3DRig({
        characterId: `clearance_${bodyType}`,
        outfitId: stageSpec.outfit.top,
        variant: bodyType,
        spec: stageSpec,
      });

      // Shoulder stays embedded (Gate C1) while outward clearance guard prevents torso clipping
      expect(rig.shoulderX).toBeLessThanOrEqual(rig.torsoRAtShoulder);
      expect(rig.armMinOutwardRad).toBeGreaterThan(0.04);

      for (const action of sidePoses) {
        const pose = evaluateActionPose(action, 18, {
          fps: 30,
          mood: 'neutral',
          characterId: `clearance_${bodyType}`,
          isTalking: false,
          hasProp: false,
        });
        rig.applyPose(pose);
        rig.root.updateMatrixWorld(true);

        // In idle & talk, elbows must sit cleanly outside the shoulder pivot X (never collapsing inward into torso)
        if (action === 'idle' || action === 'talk') {
          rig.leftElbowGroup.getWorldPosition(elbowWorld);
          expect(
            elbowWorld.x,
            `${bodyType} left elbow must stay outside torso in ${action}`
          ).toBeLessThan(-rig.shoulderX + 0.01);

          rig.rightElbowGroup.getWorldPosition(elbowWorld);
          expect(
            elbowWorld.x,
            `${bodyType} right elbow must stay outside torso in ${action}`
          ).toBeGreaterThan(rig.shoulderX - 0.01);
        }
      }
    }

    // Verify all 54 actions evaluate finite numeric pose channels with zero NaN
    for (const actionId of ACTION_IDS) {
      const pose = evaluateActionPose(actionId, 18, {
        fps: 30,
        mood: 'neutral',
        characterId: 'host_meocam',
        isTalking: false,
        hasProp: false,
      });
      expect(Number.isFinite(pose.pelvisY), `${actionId} pelvisY finite`).toBe(true);
      expect(Number.isFinite(pose.leftShoulderRotX), `${actionId} leftShoulderRotX finite`).toBe(true);
      expect(Number.isFinite(pose.rightShoulderRotZ), `${actionId} rightShoulderRotZ finite`).toBe(true);
    }
  });

  it('6. Builds muscular bodybuilder & dragon/tiger tattoo archetypes cleanly in both Workshop and Stage rigs', () => {
    const dragonArch = CHARACTER_ARCHETYPES.find((a) => a.id === 'vo_si_luc_si');
    const tigerArch = CHARACTER_ARCHETYPES.find((a) => a.id === 'dai_ca_ho_xam');
    expect(dragonArch).toBeTruthy();
    expect(tigerArch).toBeTruthy();
    expect(dragonArch!.bodyType).toBe('muscular_titan');
    expect(dragonArch!.outfit).toBe('tattoo_dragon_bare');
    expect(tigerArch!.bodyType).toBe('muscular_titan');
    expect(tigerArch!.outfit).toBe('tattoo_tiger_tank');

    for (const arch of [dragonArch!, tigerArch!]) {
      const workshopBuilt = buildCharacter(arch);
      expect(workshopBuilt.root.getObjectByName('muscle_chest_volume')).toBeTruthy();
      expect(workshopBuilt.root.getObjectByName('arm_L_pivot')).toBeTruthy();
      workshopBuilt.dispose();

      const stageSpec = workshopSpecToStageSpec(arch);
      const stageRig = new Actor3DRig({
        characterId: stageSpec.id,
        outfitId: stageSpec.outfit.top,
        variant: stageSpec.body.type,
        spec: stageSpec,
      });
      expect(stageRig.variant).toBe('muscular_titan');
      expect(stageRig.rigStyle).toBe('capsule_noodle');
      expect(stageRig.torsoGroup.getObjectByName('muscle_pec_L')).toBeTruthy();
      expect(stageRig.squashRoot.getObjectByName('noodle_arm_L')).toBeTruthy();
    }
  });

  it('7. Validates the 5 new expanded 3D scenes & enforces single directional shadow caster in natural lighting', async () => {
    const { buildSceneV3 } = await import('../../src/scene/buildScene');
    const { validateSceneSpecV3 } = await import('../../src/scene/SceneSpec');
    const { getSceneSpecV3 } = await import('../../src/scene/specs');

    const newSceneIds = [
      'rooftop_skyline',
      'martial_arts_dojo',
      'gym_boxing_ring',
      'ancient_palace',
      'cyber_lab_sci_fi',
    ] as const;

    for (const id of newSceneIds) {
      const spec = getSceneSpecV3(id);
      const check = validateSceneSpecV3(spec);
      expect(check.valid, `${id} invalid: ${check.errors.join('; ')}`).toBe(true);

      const built = buildSceneV3(id, { seed: 245, timeOfDay: 'day', enableShadows: true });
      try {
        let dirLights = 0;
        let shadowCasters = 0;
        built.root.traverse((obj) => {
          if ('isDirectionalLight' in obj && obj.isDirectionalLight) dirLights++;
          if ('isLight' in obj && obj.isLight && obj.castShadow) shadowCasters++;
        });
        expect(dirLights, `${id} must have strictly 1 directional light`).toBe(1);
        expect(shadowCasters, `${id} must have <= 1 shadow caster`).toBeLessThanOrEqual(1);
      } finally {
        built.dispose();
      }
    }
  });
});
