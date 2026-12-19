# Méo Cam 3D Studio — Agent Skill Reference

> Chỉ tham chiếu TÊN token từ `studio-core/src/tokens/tokens.ts`; không chép giá trị cứng.

- Hình học nhân vật: `TOKENS.H`, `TOKENS.head`, `TOKENS.body`, `TOKENS.limb`, `TOKENS.ground`.
- Màu sắc & Toon: `TOKENS.colors`, `TOKENS.toon`, `PACK_PALETTES`.
- Camera & Shorts: `TOKENS.camera.presets16x9`, `TOKENS.camera.presets9x16`, `TOKENS.safeArea.short9x16`.
- Phụ đề & Âm thanh: `TOKENS.caption`, `TOKENS.mix`, `TOKENS.loudness`.
- Hợp đồng hành động: `TOKENS.moodActions`, `assertGrounded`, `seededRandom`.
- Hệ bối cảnh (Scene): **100% V3** (`src/scene/specs/index.ts` — `ALL_SCENE_SPECS_V3`, 17 cảnh chuẩn; đã bỏ V2).
- TTS & Giọng nói: `voice-engine/vieneu_voices.json` (26 mục `VieNeu-TTS-v3-Turbo` 48kHz); auto-assign theo giới tính qua `src/studio/voiceAssigner.ts` (ưu tiên `★ featured 1→10` trên→dưới, hết `★` ưu tiên **Bắc → Nam → Trung**).
- Lip-Sync & Xuất Video: `src/studio/lipSync.ts` (9 visemes tiếng Việt + RMS envelope 30fps từ WAV thật), trộn audio trực tiếp trong `StudioViewport3D.renderEpisodeVideo`.
