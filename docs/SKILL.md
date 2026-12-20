# STUDIO 3D SKILL — v3.1 (Engine Phase 1 & Phase 2 Complete)

> Tài liệu chuẩn hóa năng lực thực thi của **Studio 3D Engine (v3.1)**. Toàn bộ 27 bối cảnh 3D V3, 42 hành động, 44 động từ IK (gồm `ThrowPhysics3D`), 38 đạo cụ IK, 118+ vật thể 3D, 15 loại thời tiết, 13 preset ánh sáng, camera nâng cao (8 khung hình `framing=`), quần chúng 19 hành vi, Lip-Sync 9 visemes tiếng Việt và 5 kiểu phụ đề tùy chọn đều đã được triển khai thực sự trong Three.js (`StudioViewport3D.tsx` + `studio-core/src/engine/`) và kiểm thử tự động.

## 1. Bảng trạng thái tính năng (Capability Matrix)

| Phân hệ | Tính năng | Trạng thái | Ghi chú kỹ thuật |
|---|---|---|---|
| **Animation** | 42 hành động 3D (`action=`, gồm `dizzy`) + `blendActorPoses` + fallback `idle` | `SUPPORTED` | Chạy trực tiếp trên `Actor3D` |
| **IK & Interaction** | 44/44 động từ IK (`act=`) & 38 đạo cụ cầm tay gồm locomotion, posture, tool, social, animal, vehicle & `throw`/`catch` | `SUPPORTED` | `evaluateInteractionSequence()` + `ThrowPhysics3D` (parabol, nảy sàn/bàn giảm chấn, xoay trên không, bắt tay không trùng lặp) |
| **3D Objects** | 118+ vật thể 3D + 10 chế độ `interact=` (`ride_on`, `drive`, `pet`, `feed`...) | `SUPPORTED` | `StudioViewport3D.tsx` + `to=(x,z) speed=` |
| **Mood & Emotion** | 11 Mood + 21 Biểu cảm khuôn mặt (`expression=`, gồm `crying`, `dizzy`, `love`, `shocked`) + 17 FX2D/3D + điều tốc diễn xuất | `SUPPORTED` | `FaceRig3D` + `evaluateActingModifiers()` |
| **Weather 3D** | `@weather` (15 loại: `clear`, `cloudy`, `sunny_rays`, `drizzle`, `rain`, `storm`, `fog`, `snow`, `blizzard`, `wind`, `autumn_leaves`, `cherry_blossom`, `fireflies`, `sandstorm`, `ash_embers`) | `SUPPORTED` | `WeatherController3D` (InstancedMesh, giới hạn theo tier) |
| **Lighting 3D** | `@lighting` (13 preset + Kelvin `temp=` + hướng `direction=` + chuyển mượt `duration=`) | `SUPPORTED` | `LightingController3D` (V2 & V3 scenes) |
| **Camera 3D** | 9 góc quay + `dolly`, `pan`, `tilt`, `cam_target`, `track`, `cam_duration`, `cam_shake`, `dutch_angle`, `framing` (8 khung hình) | `SUPPORTED` | `CameraRig3D` + chống xuyên tường + 16:9 / 9:16 riêng |
| **Crowd 3D** | `extras=` (tối đa 12 nhân vật) + `extras_action=` (19 hành vi, hỗ trợ alias `extras_act=`) + 4 đội hình | `SUPPORTED` | `CrowdController3D` lệch pha tự nhiên theo seed |
| **Scenes 3D** | **27 bối cảnh 3D chuẩn mét thực (V3)** (17 bối cảnh cốt lõi + trọn bộ 10 bối cảnh Phase 2: `kitchen_home`, `living_room_modern`, `rice_field_farm`, `workshop_garage`, `hospital_clinic`, `train_station`, `underwater_reef`, `city_street_day`, `park_garden`, `mountain_pass`) | `SUPPORTED` | 7 Theme Packs, vượt chuẩn hình học & mái ngói |
| **Voice & Subtitles** | VieNeu-TTS local + Lip-Sync 9 visemes tiếng Việt + 5 kiểu phụ đề tùy chọn (mặc định `outline_yellow` không nền, viền đen, tô vàng từ đang đọc) | `SUPPORTED` | `src/studio/lipSync.ts` + `src/studio/karaokeCaption.ts` |
| **Phase 3 Future** | Soft-body cloth/fluid simulation & blendshape micro-expressions | `PROPOSED` | Lộ trình tương lai — chưa kích hoạt |

## 2. Cú pháp kịch bản v3.1 (100% tương thích ngược v2.0 & v3.0)

### Lệnh cấp cảnh
```markdown
## @scene kitchen_home time=day
@weather rain intensity=0.6 wind=0.4 fog=0.25 duration=2.0
@lighting sunrise intensity=1.1 temp=5400 direction=left duration=1.5
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk interact=pet actor=speaker
```

### Dòng thoại chuẩn
```markdown
{#L001 mood=warm expression=happy speaker=host_meocam partner=ong_giao extras=ba_lao,be_ti extras_action=clap extras_formation=arc cam=readable_action dolly=in pan=right cam_duration=3.0 framing=medium_shot visual=letter action=walk act=walk_to(center);throw(letter,partner) fx=sparkle sfx=footsteps_wood} Mời bác đón lấy bức thư nhé!
```

## 3. Khả năng tương thích ngược
- Toàn bộ kịch bản viết theo **SKILL v2.0** và **v3.0** tiếp tục chạy nguyên vẹn không lỗi và không cần sửa đổi (kể cả alias cũ `extras_act=` và các lighting preset `cold_indoor`/`cinematic`/`stage`).
