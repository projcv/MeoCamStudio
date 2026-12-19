# Studio 3D Engine Architecture (v3.1 — Phase 1 & Phase 2 Complete)

## 1. Luồng dữ liệu tổng thể (Script → Renderer 3D)

```text
script.md
  │
  ▼
pipeline/scriptParser.ts (Parser + Linter + EngineStateManager)
  │  ├─ Validates syntax, 27 scenes, 118 3D objects, mood/action, postures, props, weather, lighting, camera, crowd
  │  └─ Produces Script + LinterIssue[] (error | warning | info)
  ▼
pipeline/timingsGenerator.ts → pipeline/planner.ts
  │  └─ Splits shots cleanly on scene, speaker, camera_params, expression, weather, lighting, crowd
  ▼
src/components/StudioViewport3D.tsx (Deterministic Frame Renderer)
  ├─ Scene Layer: BuiltSceneV2 (6 V2 scenes) | BuiltSceneV3 (27 real-meter V3 scenes across 7 Theme Packs)
  ├─ Lighting Layer: LightingController3D (10 presets + Kelvin + smooth blend)
  ├─ Weather Layer: WeatherController3D (InstancedMesh particles + lightning + fog)
  ├─ Actor Layer: Actor3DRig + Actions (41) + FaceRig3D (17) + Acting Layer + IK Verbs (44)
  ├─ Physics Layer: ThrowPhysics3D (ballistic parabola, damped surface bounces, spin, atomic partner catch + stageThrownPropSlot)
  ├─ 3D Asset Layer: buildAssetMesh3D + 10 interact modes + to=(x,z) path interpolation
  ├─ Crowd Layer: CrowdController3D (up to 12 extras, 19 actions, 4 formations)
  ├─ Camera Layer: CameraRig3D (9 intents + advanced params + room bounds + 16:9/9:16)
  └─ FX2D Layer: Fx2dLayer (11 procedural 2D stylized effects)
```

## 2. Các module lõi Engine v3.1

| Module | Đường dẫn | Vai trò |
|---|---|---|
| **CommandRegistry** | `studio-core/src/engine/core/CommandRegistry.ts` | Nguồn chân lý tập trung cho toàn bộ năng lực được hỗ trợ + 7 Theme Packs bao phủ 27 bối cảnh 3D. |
| **StateManager** | `studio-core/src/engine/core/StateManager.ts` | Theo dõi trạng thái liên tục xuyên dòng: tư thế nhân vật (`standing/sitting/kneeling/lying/riding/driving`), đạo cụ đang cầm, trạng thái cửa/hộp, thời tiết/ánh sáng, và reset sạch khi đổi `@scene`. |
| **Actions Engine** | `studio-core/src/engine/actions/index.ts` | 41 hành động 3D thủ tục (`evaluateActionPose`) + metadata + hòa trộn pose mượt (`blendActorPoses`). |
| **IK Verbs Engine** | `studio-core/src/engine/interaction/verbs.ts` | 44 động từ IK (`evaluateInteractionSequence`) hỗ trợ locomotion, posture blends, partner reciprocity, animal crouch/stroke, vehicle saddle/steering, và `ThrowPhysics3D`. |
| **ThrowPhysics3D** | `studio-core/src/engine/physics/ThrowPhysics3D.ts` | Mô phỏng quỹ đạo ném parabol xác định, va chạm & nảy giảm chấn trên sàn/bàn, góc xoay lộn vòng trên không, phát hiệu ứng bụi khi chạm đất và trao vật thể vào tay partner không trùng lặp. |
| **Scene V3 Library** | `src/scene/specs/` + `buildShell.ts` + `dress.ts` | 27 bối cảnh 3D chuẩn mét thực (nội thất, đô thị, làng quê, công xưởng, bệnh viện, nhà ga, đại dương, tiền sử, chiến trường, đèo núi) với hơn 75 loại đạo cụ kiến trúc 3D thủ tục. |
| **WeatherController3D** | `studio-core/src/engine/environment/WeatherController3D.ts` | 7 loại thời tiết dùng `InstancedMesh`, giới hạn hạt theo `QualityTier`, sấm chớp bão xác định, đồng bộ sương mù. |
| **LightingController3D** | `studio-core/src/engine/environment/LightingController3D.ts` | 10 preset ánh sáng, đường cong nhiệt độ màu Kelvin (`kelvinToColor`), hoạt động trên cả V2 và V3 scenes. |
| **CrowdController3D** | `studio-core/src/engine/crowd/CrowdController3D.ts` | 19 hành vi quần chúng, lệch pha xác định theo seed, stagger/delay, 4 đội hình, giới hạn `MAX_CROWD_ACTORS = 12`. |

## 3. Tính xác định (Determinism) & Quản lý bộ nhớ
- Mọi bộ điều khiển (kể cả `ThrowPhysics3D`) đánh giá thuần xác định theo khung hình → tua timeline (scrub), chụp contact sheet và xuất video WebM cho kết quả giống hệt nhau từng khung hình.
- `WeatherController3D.dispose()`, `stageThrownPropSlot`, và `BuiltSceneV3.dispose()` giải phóng sạch toàn bộ GPU geometry/material/InstancedMesh khi unmount.
