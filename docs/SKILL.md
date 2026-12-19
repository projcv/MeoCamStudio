# STUDIO 3D SKILL — v3.1 (Engine Phase 1 & Phase 2 Complete)

> Tài liệu chuẩn hóa năng lực thực thi của **Studio 3D Engine (v3.1)**. Toàn bộ 27 bối cảnh 3D, 41 hành động, 44 động từ IK (gồm `ThrowPhysics3D`), 118 vật thể 3D, thời tiết, ánh sáng, camera nâng cao và quần chúng đều đã được triển khai thực sự trong Three.js (`StudioViewport3D.tsx` + `studio-core/src/engine/`) và kiểm thử tự động.

## 1. Bảng trạng thái tính năng (Capability Matrix)

| Phân hệ | Tính năng | Trạng thái | Ghi chú kỹ thuật |
|---|---|---|---|
| **Animation** | 41 hành động 3D (`action=`) + `blendActorPoses` + fallback `idle` | `SUPPORTED` | Chạy trực tiếp trên `Actor3D` |
| **IK & Interaction** | 44/44 động từ IK (`act=`) gồm locomotion, posture, tool, social, animal, vehicle & `throw`/`catch` | `SUPPORTED` | `evaluateInteractionSequence()` + `ThrowPhysics3D` (parabol, nảy sàn/bàn giảm chấn, xoay trên không, bắt tay không trùng lặp) |
| **3D Objects** | 118 vật thể 3D + 10 chế độ `interact=` (`ride_on`, `drive`, `pet`, `feed`...) | `SUPPORTED` | `StudioViewport3D.tsx` + `to=(x,z) speed=` |
| **Mood & Emotion** | 11 Mood + 17 Biểu cảm khuôn mặt (`expression=`) + điều tốc diễn xuất | `SUPPORTED` | `FaceRig3D` + `evaluateActingModifiers()` |
| **Weather 3D** | `@weather` (7 loại: `clear`, `rain`, `storm`, `fog`, `snow`, `wind`, `cloudy`) | `SUPPORTED` | `WeatherController3D` (InstancedMesh, giới hạn theo tier) |
| **Lighting 3D** | `@lighting` (10 preset + Kelvin `temp=` + chuyển mượt `duration=`) | `SUPPORTED` | `LightingController3D` (V2 & V3 scenes) |
| **Camera 3D** | 9 góc quay + `dolly`, `pan`, `tilt`, `cam_target`, `track`, `cam_duration`, `cam_shake`, `dutch_angle`, `framing` | `SUPPORTED` | `CameraRig3D` + chống xuyên tường + 16:9 / 9:16 riêng |
| **Crowd 3D** | `extras=` (tối đa 12 nhân vật) + `extras_action=` (19 hành vi) + 4 đội hình | `SUPPORTED` | `CrowdController3D` lệch pha tự nhiên theo seed |
| **Scenes 3D** | **27 bối cảnh 3D chuẩn mét thực** (17 bối cảnh v2/v3 + trọn bộ 10 bối cảnh Phase 2: `kitchen_home`, `living_room_modern`, `rice_field_farm`, `workshop_garage`, `hospital_clinic`, `train_station`, `underwater_reef`, `city_street_day`, `park_garden`, `mountain_pass`) | `SUPPORTED` | 7 Theme Packs, vượt chuẩn hình học & mái ngói |
| **Phase 3 Future** | Soft-body cloth/fluid simulation & phoneme viseme track | `PROPOSED` | Lộ trình tương lai — chưa kích hoạt |

## 2. Cú pháp kịch bản v3.1 (100% tương thích ngược v2.0 & v3.0)

### Lệnh cấp cảnh
```markdown
## @scene kitchen_home time=day
@weather rain intensity=0.6 wind=0.4 fog=0.25 duration=2.0
@lighting morning_sun intensity=1.1 temp=5400 duration=1.5
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk interact=pet actor=speaker
```

### Dòng thoại chuẩn
```markdown
{#L001 mood=warm expression=happy speaker=host_meocam partner=ong_giao extras=ba_lao,be_ti extras_action=clap extras_formation=arc cam=readable_action dolly=in pan=right cam_duration=3.0 framing=medium_shot visual=letter action=walk act=walk_to(center);throw(letter,partner) fx=sparkle sfx=footsteps_wood} Mời bác đón lấy bức thư nhé!
```

## 3. Khả năng tương thích ngược
- Toàn bộ kịch bản viết theo **SKILL v2.0** và **v3.0** tiếp tục chạy nguyên vẹn không lỗi và không cần sửa đổi.
