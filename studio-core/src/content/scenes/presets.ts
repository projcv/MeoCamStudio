import { SceneSpecSchema, type SceneSpec } from '../../schemas/v2';

/**
 * 6 Storytelling Pack Scene Specifications (V6 — Data-driven Closed-Shell Scenes).
 * Every dimension is in real-world meters (converted via SCALE.metersToWorld = 1.2).
 * Each scene has 4 curated camera slots, stage marks, and >= 3 depth layers.
 */
export const STORYTELLING_SCENES: readonly SceneSpec[] = [
  SceneSpecSchema.parse({
    id: 'old_study',
    label: 'Phòng đọc Ông Giáo',
    type: 'interior_room',
    pack: 'storytelling',
    seed: 201,
    shell: {
      size_m: [6.0, 3.0, 5.0],
      floor_material: 'wood_planks_warm',
      wall_material: 'wallpaper_stripe_faded',
      wainscot: true,
      baseboard: true,
      crown: true,
      rug: { pos_m: [0, 0.25], size_m: [2.6, 1.9] },
      openings: [
        { kind: 'window', wall: 'left', pos_m: -0.35, size_m: [1.2, 1.35], sill_m: 0.9 },
        { kind: 'door', wall: 'right', pos_m: 0.65, size_m: [0.9, 2.0], sill_m: 0 },
      ],
    },
    zones: {
      focal_pos_m: [0, 0, -1.15],
      stage_marks: {
        center: [0, 0, 0.25],
        desk_front: [0, 0, -0.35],
        partner: [1.15, 0, 0.1],
        window_side: [-1.45, 0, -0.15],
        door_way: [1.75, 0, 0.55],
      },
    },
    dressing: {
      must_have: ['desk_wood', 'chair_wood', 'bookshelf_tall', 'oil_lamp'],
      semantic: ['tea_set', 'paper_stack', 'wall_picture', 'inkwell', 'scroll_rack'],
      decor_count: [10, 14],
      decor_pool: ['book_stack', 'ceramic_vase', 'wooden_stool', 'wall_clock', 'bamboo_basket', 'lantern_stand'],
      foreground_occluders: ['curtain_left', 'beam_pillar_right'],
    },
    lighting: {
      default_time: 'dusk',
      key_dir: [-0.72, 0.64, 0.42],
      has_practical_lamp: true,
      window_light_pool: true,
    },
    atmosphere: {
      dust_motes: 42,
      vignette: 0.24,
    },
    camera_slots: [
      {
        id: 'establishing_wide',
        label: 'Toàn cảnh phòng đọc',
        position: [0.35, 1.85, 3.65],
        target: [0, 1.05, -0.5],
        fov: 40,
        shot_size: 'wide',
      },
      {
        id: 'desk_medium',
        label: 'Trung cảnh bàn viết',
        position: [1.55, 1.62, 2.45],
        target: [-0.05, 1.18, -0.35],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'window_ots',
        label: 'Qua vai cửa sổ',
        position: [-1.75, 1.58, 2.2],
        target: [0.4, 1.25, -0.25],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'hero_close',
        label: 'Cận cảnh biểu cảm',
        position: [0.42, 1.55, 1.85],
        target: [0, 1.42, 0.15],
        fov: 30,
        shot_size: 'close',
      },
    ],
  }),

  SceneSpecSchema.parse({
    id: 'corridor_night',
    label: 'Hành lang đêm đèn dầu',
    type: 'interior_room',
    pack: 'storytelling',
    seed: 202,
    shell: {
      size_m: [4.6, 2.75, 6.2],
      floor_material: 'wood_planks_dark',
      wall_material: 'wood_panel',
      wainscot: true,
      baseboard: true,
      crown: true,
      rug: { pos_m: [0, -0.3], size_m: [1.35, 4.2] },
      openings: [
        { kind: 'door', wall: 'back', pos_m: 0, size_m: [0.95, 2.02], sill_m: 0 },
        { kind: 'window', wall: 'left', pos_m: -0.6, size_m: [1.0, 1.25], sill_m: 0.95 },
      ],
    },
    zones: {
      focal_pos_m: [0, 0, -2.55],
      stage_marks: {
        center: [0, 0, 0.2],
        door_front: [0, 0, -1.75],
        partner: [-1.0, 0, -0.2],
        lamp_niche: [1.25, 0, -0.75],
      },
    },
    dressing: {
      must_have: ['wooden_door', 'oil_lamp', 'console_table'],
      semantic: ['wall_picture', 'wall_sconce', 'tea_set'],
      decor_count: [6, 9],
      decor_pool: ['ceramic_vase', 'wooden_stool', 'umbrella_stand', 'lantern_stand', 'bamboo_basket'],
      foreground_occluders: ['beam_pillar_left', 'curtain_right'],
    },
    lighting: {
      default_time: 'night',
      key_dir: [-0.6, 0.72, 0.35],
      has_practical_lamp: true,
      window_light_pool: true,
    },
    atmosphere: {
      dust_motes: 48,
      vignette: 0.3,
    },
    camera_slots: [
      {
        id: 'corridor_deep',
        label: 'Chiều sâu hành lang',
        position: [0.25, 1.72, 3.85],
        target: [0, 1.15, -1.2],
        fov: 38,
        shot_size: 'wide',
      },
      {
        id: 'lamp_medium',
        label: 'Trung cảnh đèn dầu',
        position: [-1.25, 1.56, 2.5],
        target: [0.2, 1.25, -0.25],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'door_reveal',
        label: 'Góc thấp cánh cửa',
        position: [0.95, 1.25, 1.85],
        target: [0, 1.32, -1.5],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'close_suspense',
        label: 'Cận cảnh hồi hộp',
        position: [-0.35, 1.54, 1.75],
        target: [0, 1.44, 0.1],
        fov: 28,
        shot_size: 'close',
      },
    ],
  }),

  SceneSpecSchema.parse({
    id: 'alley_fog',
    label: 'Ngõ nhỏ sương đêm',
    type: 'exterior_street',
    pack: 'storytelling',
    seed: 203,
    shell: {
      size_m: [7.2, 4.2, 14.0],
      floor_material: 'dirt_road',
      wall_material: 'plaster_warm',
      wainscot: false,
      baseboard: false,
      crown: false,
      openings: [],
    },
    zones: {
      focal_pos_m: [0, 0, -2.4],
      stage_marks: {
        center: [0, 0, 0.3],
        partner: [1.15, 0, 0.05],
        lantern_post: [-1.5, 0, -1.1],
        alley_far: [0.15, 0, -3.0],
      },
    },
    dressing: {
      must_have: ['lantern_post', 'oil_lamp', 'wooden_crate'],
      semantic: ['bamboo_fence', 'clay_jar', 'signboard'],
      decor_count: [7, 11],
      decor_pool: ['bamboo_basket', 'wooden_stool', 'ceramic_vase', 'crate_small', 'lantern_stand'],
      foreground_occluders: ['eave_beam_left', 'hanging_branch_right'],
    },
    lighting: {
      default_time: 'night',
      key_dir: [0.52, 0.78, 0.34],
      has_practical_lamp: true,
      window_light_pool: false,
    },
    atmosphere: {
      dust_motes: 54,
      vignette: 0.28,
    },
    camera_slots: [
      {
        id: 'alley_wide',
        label: 'Toàn cảnh ngõ sương',
        position: [0.45, 1.95, 4.6],
        target: [0, 1.15, -1.4],
        fov: 42,
        shot_size: 'wide',
      },
      {
        id: 'lantern_medium',
        label: 'Góc đèn lồng phố',
        position: [-1.7, 1.62, 2.85],
        target: [0.15, 1.25, -0.35],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'dialogue_ots',
        label: 'Đối thoại hai người',
        position: [1.85, 1.55, 2.35],
        target: [-0.1, 1.32, 0.05],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'fog_close',
        label: 'Cận cảnh trong sương',
        position: [-0.38, 1.54, 1.85],
        target: [0, 1.44, 0.25],
        fov: 30,
        shot_size: 'close',
      },
    ],
  }),

  SceneSpecSchema.parse({
    id: 'village_yard',
    label: 'Sân làng chiều tà',
    type: 'exterior_open',
    pack: 'storytelling',
    seed: 204,
    shell: {
      size_m: [11.0, 4.5, 10.0],
      floor_material: 'brick_courtyard',
      wall_material: 'plaster_warm',
      wainscot: false,
      baseboard: false,
      crown: false,
      openings: [],
    },
    zones: {
      focal_pos_m: [0, 0, -2.1],
      stage_marks: {
        center: [0, 0, 0.2],
        partner: [1.2, 0, -0.05],
        porch: [-0.8, 0, -1.5],
        jar_corner: [1.75, 0, -1.1],
      },
    },
    dressing: {
      must_have: ['bamboo_bench', 'clay_jar', 'tea_table'],
      semantic: ['tea_set', 'bamboo_fence', 'lantern_post'],
      decor_count: [7, 11],
      decor_pool: ['bamboo_basket', 'wooden_stool', 'ceramic_vase', 'crate_small', 'hay_bundle'],
      foreground_occluders: ['hanging_branch_left', 'bamboo_stalk_right'],
    },
    lighting: {
      default_time: 'dusk',
      key_dir: [-0.78, 0.52, 0.36],
      has_practical_lamp: true,
      window_light_pool: false,
    },
    atmosphere: {
      dust_motes: 38,
      vignette: 0.2,
    },
    camera_slots: [
      {
        id: 'yard_wide',
        label: 'Toàn cảnh sân gạch',
        position: [0.65, 2.05, 4.8],
        target: [0, 1.1, -1.0],
        fov: 42,
        shot_size: 'wide',
      },
      {
        id: 'porch_medium',
        label: 'Trung cảnh hiên nhà',
        position: [-1.85, 1.65, 2.95],
        target: [0.2, 1.25, -0.25],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'tea_two_shot',
        label: 'Đàm đạo chén trà',
        position: [1.7, 1.58, 2.5],
        target: [0.2, 1.24, 0.05],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'sunset_close',
        label: 'Cận cảnh hoàng hôn',
        position: [0.35, 1.54, 1.85],
        target: [0, 1.44, 0.2],
        fov: 29,
        shot_size: 'close',
      },
    ],
  }),

  SceneSpecSchema.parse({
    id: 'market_edge',
    label: 'Góc chợ quê buổi sớm',
    type: 'exterior_street',
    pack: 'storytelling',
    seed: 205,
    shell: {
      size_m: [8.4, 4.2, 12.0],
      floor_material: 'dirt_road',
      wall_material: 'plaster_warm',
      wainscot: false,
      baseboard: false,
      crown: false,
      openings: [],
    },
    zones: {
      focal_pos_m: [0, 0, -1.8],
      stage_marks: {
        center: [0, 0, 0.3],
        partner: [1.18, 0, 0.15],
        stall_front: [-1.2, 0, -0.9],
        road_entry: [1.45, 0, -1.3],
      },
    },
    dressing: {
      must_have: ['market_stall', 'wooden_crate', 'bamboo_basket'],
      semantic: ['clay_jar', 'signboard', 'lantern_post'],
      decor_count: [8, 12],
      decor_pool: ['bamboo_basket', 'wooden_stool', 'ceramic_vase', 'crate_small', 'hay_bundle'],
      foreground_occluders: ['awning_pole_left', 'hanging_branch_right'],
    },
    lighting: {
      default_time: 'day',
      key_dir: [0.64, 0.72, 0.32],
      has_practical_lamp: false,
      window_light_pool: false,
    },
    atmosphere: {
      dust_motes: 30,
      vignette: 0.16,
    },
    camera_slots: [
      {
        id: 'market_wide',
        label: 'Toàn cảnh góc chợ',
        position: [-0.55, 2.0, 4.65],
        target: [0, 1.15, -1.0],
        fov: 42,
        shot_size: 'wide',
      },
      {
        id: 'stall_medium',
        label: 'Trung cảnh sạp hàng',
        position: [1.75, 1.62, 2.75],
        target: [-0.25, 1.25, -0.3],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'bargain_ots',
        label: 'Trao đổi mua bán',
        position: [-1.55, 1.56, 2.35],
        target: [0.35, 1.32, 0.15],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'merchant_close',
        label: 'Cận cảnh biểu cảm',
        position: [0.32, 1.54, 1.85],
        target: [0, 1.44, 0.25],
        fov: 30,
        shot_size: 'close',
      },
    ],
  }),

  SceneSpecSchema.parse({
    id: 'bedroom_old',
    label: 'Buồng ngủ nhà xưa',
    type: 'interior_room',
    pack: 'storytelling',
    seed: 206,
    shell: {
      size_m: [4.8, 2.7, 4.6],
      floor_material: 'wood_planks_dark',
      wall_material: 'plaster_warm',
      wainscot: true,
      baseboard: true,
      crown: true,
      rug: { pos_m: [0.1, 0.2], size_m: [2.2, 1.6] },
      openings: [
        { kind: 'window', wall: 'right', pos_m: -0.35, size_m: [1.1, 1.25], sill_m: 0.92 },
        { kind: 'door', wall: 'left', pos_m: 0.65, size_m: [0.9, 2.0], sill_m: 0 },
      ],
    },
    zones: {
      focal_pos_m: [-0.4, 0, -1.2],
      stage_marks: {
        center: [0, 0, 0.25],
        partner: [1.1, 0, 0.15],
        bed_side: [-0.65, 0, -0.35],
        window_side: [1.35, 0, -0.2],
      },
    },
    dressing: {
      must_have: ['wooden_bed', 'nightstand', 'oil_lamp', 'chair_wood'],
      semantic: ['wall_picture', 'tea_set', 'wooden_chest'],
      decor_count: [6, 9],
      decor_pool: ['ceramic_vase', 'wooden_stool', 'bamboo_basket', 'book_stack', 'lantern_stand'],
      foreground_occluders: ['curtain_right', 'beam_pillar_left'],
    },
    lighting: {
      default_time: 'night',
      key_dir: [0.68, 0.65, 0.34],
      has_practical_lamp: true,
      window_light_pool: true,
    },
    atmosphere: {
      dust_motes: 34,
      vignette: 0.26,
    },
    camera_slots: [
      {
        id: 'bedroom_wide',
        label: 'Toàn cảnh buồng xưa',
        position: [0.35, 1.82, 3.5],
        target: [-0.1, 1.05, -0.5],
        fov: 40,
        shot_size: 'wide',
      },
      {
        id: 'bedside_medium',
        label: 'Trung cảnh bên giường',
        position: [1.55, 1.56, 2.3],
        target: [-0.2, 1.18, -0.35],
        fov: 35,
        shot_size: 'medium',
      },
      {
        id: 'quiet_ots',
        label: 'Góc tâm tình',
        position: [-1.4, 1.55, 2.15],
        target: [0.35, 1.28, 0.05],
        fov: 34,
        shot_size: 'medium',
      },
      {
        id: 'lamp_close',
        label: 'Cận cảnh ánh đèn',
        position: [0.35, 1.52, 1.8],
        target: [0, 1.42, 0.2],
        fov: 29,
        shot_size: 'close',
      },
    ],
  }),
];

export function getSceneSpecById(sceneId: string): SceneSpec {
  const aliasMap: Record<string, string> = {
    village_yard_dusk: 'village_yard',
    market_dawn: 'market_edge',
    old_bedroom: 'bedroom_old',
  };
  const resolved = aliasMap[sceneId] ?? sceneId;
  const found = STORYTELLING_SCENES.find((s) => s.id === resolved);
  if (!found) {
    throw new Error(
      `[ScenePresets] Unknown sceneId "${sceneId}". Available: ${STORYTELLING_SCENES.map((s) => s.id).join(', ')}`
    );
  }
  return found;
}
