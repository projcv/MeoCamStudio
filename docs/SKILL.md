# STUDIO 3D SKILL — v3.2 (Full 36-Scene & 194-Asset Production Engine)

> Tài liệu chuẩn hóa năng lực thực thi của **Studio 3D Engine (v3.2)**. Toàn bộ **26 nhân vật 3D** (gồm dáng lực sĩ & hình xăm rồng/hổ), **36 bối cảnh 3D chuẩn mét thực (V3)**, **54 hành động (`action=`)**, **44 động từ IK (`act=`, gồm `ThrowPhysics3D`)**, **38 đạo cụ IK**, **194 vật thể 3D** (kèm trạng thái khói bay `smoke_rise`, lửa cháy `fire_burn`, nước chảy `water_flow`), **10 loại biểu đồ `@diagram` + 15 mô phỏng nguyên lý động `orbit`**, **15 loại thời tiết**, **13 preset ánh sáng**, **9 góc quay + 8 khung hình `framing=`**, **19 hành vi quần chúng**, **21 SFX + 10 BGM + 3 chuyển cảnh (`@transition`)**, **Lip-Sync 9 visemes tiếng Việt** và **5 kiểu phụ đề tùy chọn** đều đã được triển khai thực sự trong Three.js (`StudioViewport3D.tsx` + `studio-core/src/engine/`) và kiểm thử tự động 100%.

## 1. Bảng trạng thái tính năng (Capability Matrix)

| Phân hệ | Tính năng | Trạng thái | Ghi chú kỹ thuật |
|---|---|---|---|
| **Characters 3D** | **26 nhân vật 3D** (10 kiểu thân hình gồm `muscular_titan` lực sĩ, nhân vật xăm rồng `vo_si_luc_si` & xăm bạch hổ `dai_ca_ho_xam`, vai/tay tách thân tự nhiên) + `narrator` VO | `SUPPORTED` | `studio-core/src/character/` + `presets.ts` |
| **Animation** | **54 hành động 3D** (`action=`, gồm 12 hành động tương tác/võ thuật/lực sĩ mới & `dizzy`) + `blendActorPoses` + fallback `idle` | `SUPPORTED` | Chạy trực tiếp trên `Actor3D` |
| **IK & Interaction** | **44/44 động từ IK** (`act=`) & **38 đạo cụ cầm tay** gồm locomotion, posture, tool, social, animal, vehicle & `throw`/`catch` | `SUPPORTED` | `evaluateInteractionSequence()` + `ThrowPhysics3D` |
| **3D Objects** | **194 vật thể 3D** thuộc 8 nhóm (gồm 36 mô hình Giải thích Khoa học/Vũ trụ/Tài chính/Công nghệ/Lịch sử, Âm nhạc/DJ, Thể thao, Ẩm thực Việt, Thần thoại...) + **10 chế độ `interact=`** + **20 hoạt ảnh vật thể** (gồm `smoke_rise`, `fire_burn`, `water_flow`, `rotate`...) | `SUPPORTED` | `src/studio/assetLibrary.ts` + `assetMesh3D.ts` + `to=(x,z) speed=` |
| **Explainer Diagrams** | **`@diagram` 10 loại** (`bar`, `line`, `pie`, `compare`, `flow`, `stat`, `orbit`, `ledger`, `gauge`, `timeline`) + **15 preset mô phỏng `orbit`** + 6 định dạng số (`vnd`, `usd`, `percent`, `compact`, `integer`, `raw`) | `SUPPORTED` | `src/studio/explainerDiagram.ts` + render trực tiếp vào MP4 |
| **Mood & Emotion** | **11 Mood** + **21 Biểu cảm khuôn mặt** (`expression=`, gồm `crying`, `dizzy`, `love`, `shocked`) + **17 FX2D/3D** + điều tốc diễn xuất | `SUPPORTED` | `FaceRig3D` + `evaluateActingModifiers()` |
| **Weather 3D** | `@weather` (**15 loại**: `clear`, `cloudy`, `sunny_rays`, `drizzle`, `rain`, `storm`, `fog`, `snow`, `blizzard`, `wind`, `autumn_leaves`, `cherry_blossom`, `fireflies`, `sandstorm`, `ash_embers`) | `SUPPORTED` | `WeatherController3D` (`InstancedMesh`, giới hạn theo tier) |
| **Lighting 3D** | `@lighting` (**13 preset** + Kelvin `temp=` + hướng `direction=` + chuyển mượt `duration=`, ánh sáng tự nhiên 1 shadow caster chuẩn) | `SUPPORTED` | `LightingController3D` (V2 & V3 scenes) |
| **Camera 3D** | **9 góc quay** + `dolly`, `pan`, `tilt`, `cam_target`, `track`, `cam_duration`, `cam_shake`, `dutch_angle`, `framing` (**8 khung hình**) | `SUPPORTED` | `CameraRig3D` + `CinematicCameraController` + 16:9 / 9:16 riêng |
| **Crowd 3D** | `extras=` (tối đa 12 nhân vật) + `extras_action=` (**19 hành vi**, hỗ trợ alias `extras_act=`) + 4 đội hình (`arc`, `line`, `cluster`, `scatter`) | `SUPPORTED` | `CrowdController3D` lệch pha tự nhiên theo seed |
| **Scenes 3D** | **36 bối cảnh 3D chuẩn mét thực (V3)**: 17 cốt lõi + 10 Phase 2 + 5 mở rộng (`rooftop_skyline`, `martial_arts_dojo`, `gym_boxing_ring`, `ancient_palace`, `cyber_lab_sci_fi`) + 4 Việt Nam quen thuộc (`tra_da_via_he` "Trà Đá Méo Cam", `quan_pho_dem`, `tiem_tap_hoa_vn`, `ben_do_que`) | `SUPPORTED` | 7 Theme Packs, vượt chuẩn 9 Scene QA Gates (`B-G1`..`B-G9`) |
| **Audio & Transitions** | **21 SFX** + **10 BGM** (`@bgm`, crossfade + auto-ducking -11dB) + **3 chuyển cảnh** (`@transition cut\|fade\|wipe`) | `SUPPORTED` | `src/studio/audioMixer.ts` + `sceneTransition.ts` |
| **Voice & Subtitles** | VieNeu-TTS local (26 giọng) + Lip-Sync 9 visemes tiếng Việt + **5 kiểu phụ đề tùy chọn** (mặc định `outline_yellow`) | `SUPPORTED` | `src/studio/lipSync.ts` + `src/studio/karaokeCaption.ts` |
| **Phase 3 Future** | Soft-body cloth/fluid simulation & blendshape micro-expressions | `PROPOSED` | Lộ trình tương lai — chưa kích hoạt |

## 2. Cú pháp kịch bản v3.2 (100% tương thích ngược v2.0, v3.0 & v3.1)

### Lệnh cấp cảnh
```markdown
## @scene tra_da_via_he time=day
@transition fade
@weather sunny_rays intensity=0.5 wind=0.2 duration=2.0
@lighting sunrise intensity=1.1 temp=5400 direction=left duration=1.5
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk interact=pet actor=speaker
@diagram stat title="Giá một cốc trà đá" value="5.000đ" subtitle="Hương vị vỉa hè quen thuộc" pos=top
```

### Dòng thoại chuẩn
```markdown
{#L001 mood=warm expression=happy speaker=host_meocam partner=vo_si_luc_si extras=ba_lao,be_ti extras_action=clap extras_formation=arc cam=readable_action dolly=in pan=right cam_duration=3.0 framing=medium_shot visual=letter action=shake_hand act=walk_to(center);throw(letter,partner) fx=sparkle sfx=footsteps_wood} Mời anh em ghé quán Trà Đá Méo Cam nhé!
```

## 3. Đồng bộ Nguồn Chân Lý Duy Nhất (SSOT)
- File SKILL dùng để viết kịch bản video (`studio-3d-director-9x16-SKILL.md` / `16x9`) được sinh động từ `src/studio/agentScriptGuide.ts` dựa trực tiếp trên `src/studio/studioRegistry.ts`, `src/scene/specs/`, `src/studio/assetLibrary.ts`, và `studio-core/src/character/` — đảm bảo liệt kê 100% mã thật của dự án.
- Toàn bộ kịch bản viết theo **SKILL v2.0 / v3.0 / v3.1** tiếp tục chạy nguyên vẹn không lỗi và không cần sửa đổi.

