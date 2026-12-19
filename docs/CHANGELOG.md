# Changelog — Studio 3D Engine

## v3.0.0 — Engine Phase 1 Upgrade (Real 3D Renderer & Core Pipeline)

### Added
- **Animation System (`studio-core/src/engine/actions/`)**: Mở rộng từ 13 → **41 hành động 3D** (`run`, `jump`, `crouch`, `kneel`, `sit`, `stand_up`, `lie_down`, `sneak`, `clap`, `bow`, `nod`, `shake_head`, `shrug`, `think`, `angry_stomp`, `scared_cower`, `celebrate`, `dance`, `hug`, `write`, `read`, `drink`, `cook`, `sweep`, `dig`, `cut`, `photograph`, `use_phone`), bổ sung `blendActorPoses()`, metadata từng hành động, và fallback an toàn về `idle`.
- **Advanced IK & Object Interaction (`studio-core/src/engine/interaction/verbs.ts`, `Actor3D.ts`, `StudioViewport3D.tsx`)**: Mở rộng từ 13 → **44 động từ IK** và 6 → **10 chế độ `interact=`** (`ride_on`, `drive`, `pet`, `feed`), hỗ trợ nội suy đường đi `to=(x,z) speed=` cho `@object`, tư thế `kneelBlend`/`lieBlend`/`crouchBlend`/`rideBlend` trên `Actor3D`, và quỹ đạo ném parabol `throw`/`catch` (`PARTIALLY_SUPPORTED`).
- **Mood & Emotion (`studio-core/src/tokens/face.ts`, `FaceRig3D.ts`, `acting.ts`)**: Mở rộng 5 → **11 Mood** và 8 → **17 biểu cảm khuôn mặt (`expression=`)** với lông mày bất đối xứng, ửng má, và điều tốc diễn xuất theo năng lượng cảm xúc.
- **Weather & Lighting Engine (`WeatherController3D.ts`, `LightingController3D.ts`)**: Thêm `@weather` (7 loại thời tiết InstancedMesh 3D, sấm chớp bão xác định, sương mù, giới hạn hạt theo `QualityTier`) và `@lighting` (10 preset, đường cong Kelvin `kelvinToColor`, chuyển mượt theo `duration_sec`, hỗ trợ cả V2 và V3 scene).
- **Advanced Camera (`CameraRig3D.ts`)**: Thêm `dolly`, `pan`, `tilt`, `cam_target`, `track`, `cam_duration`, `cam_shake`, `dutch_angle`, `close_up`, `two_shot`, `framing`, chống xuyên tường `roomBounds`, bảo toàn góc quay trên cảnh V3 và giữ bố cục riêng 16:9 / 9:16.
- **Crowd Engine (`CrowdController3D.ts`)**: Nâng hỗ trợ từ 4 → tối đa **12 diễn viên quần chúng**, 19 hành vi (`extras_action=`), 4 đội hình (`arc|line|cluster|scatter`), độ trễ & lệch pha xác định theo seed.
- **Core Pipeline (`CommandRegistry.ts`, `StateManager.ts`, `scriptParser.ts`, `planner.ts`)**: Thêm sổ đăng ký năng lực tập trung, quản lý trạng thái xuyên dòng + reset theo cảnh, mức `info` trên linter, 11 mã kiểm duyệt Phase 1, và chia shot theo weather/lighting/expression/camera_params/crowd.
- **Automated Tests & Docs**: Bổ sung bộ 10 kịch bản kiểm thử Phase 1 (`studio-core/test/engine-phase1.test.ts`), cập nhật `src/studio/agentScriptGuide.ts` (v3.0) và 9 tài liệu kỹ thuật trong `/docs/`.

### Backward Compatibility
- 100% kịch bản SKILL v2.0 (24 nhân vật, 17 cảnh 3D, 9 camera intents, 118 vật thể 3D, 36 đạo cụ IK, 13 actions/verbs gốc, 5 moods gốc, 11 FX2D, 21 SFX, 10 BGM) tiếp tục hoạt động nguyên vẹn không cần sửa đổi.
