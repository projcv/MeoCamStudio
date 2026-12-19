# STUDIO 3D SKILL — v3.0 (Engine Phase 1)

> Tài liệu chuẩn hóa năng lực thực thi của **Studio 3D Engine (Phase 1)**. Mọi tính năng đánh dấu `SUPPORTED` đều đã được triển khai thực sự trong renderer Three.js (`StudioViewport3D.tsx` + `studio-core/src/engine/`) và có kiểm thử tự động đi kèm.

## 1. Bảng trạng thái tính năng (Capability Matrix)

| Phân hệ | Tính năng | Trạng thái | Ghi chú kỹ thuật |
|---|---|---|---|
| **Animation** | 41 hành động 3D (`action=`) + `blendActorPoses` + fallback `idle` | `SUPPORTED` | Chạy trực tiếp trên `Actor3D` |
| **IK & Interaction** | 42/44 động từ IK (`act=`) gồm locomotion, posture, tool, social, animal, vehicle | `SUPPORTED` | `evaluateInteractionSequence()` + `Actor3D` |
| **IK & Interaction** | `throw` / `catch` (ném parabol & đón tay) | `PARTIALLY_SUPPORTED` | Quỹ đạo parabol xác định; chưa có rigid-body physics |
| **3D Objects** | 118 vật thể 3D + 10 chế độ `interact=` (`ride_on`, `drive`, `pet`, `feed`...) | `SUPPORTED` | `StudioViewport3D.tsx` + `to=(x,z) speed=` |
| **Mood & Emotion** | 11 Mood + 17 Biểu cảm khuôn mặt (`expression=`) + điều tốc diễn xuất | `SUPPORTED` | `FaceRig3D` + `evaluateActingModifiers()` |
| **Weather 3D** | `@weather` (7 loại: `clear`, `rain`, `storm`, `fog`, `snow`, `wind`, `cloudy`) | `SUPPORTED` | `WeatherController3D` (InstancedMesh, giới hạn theo tier) |
| **Lighting 3D** | `@lighting` (10 preset + Kelvin `temp=` + chuyển mượt `duration=`) | `SUPPORTED` | `LightingController3D` (V2 & V3 scenes) |
| **Camera 3D** | 9 góc quay + `dolly`, `pan`, `tilt`, `cam_target`, `track`, `cam_duration`, `cam_shake`, `dutch_angle`, `framing` | `SUPPORTED` | `CameraRig3D` + chống xuyên tường + 16:9 / 9:16 riêng |
| **Crowd 3D** | `extras=` (tối đa 12 nhân vật) + `extras_action=` (19 hành vi) + 4 đội hình | `SUPPORTED` | `CrowdController3D` lệch pha tự nhiên theo seed |
| **Scenes** | 17 bối cảnh 3D hiện có (6 V2 + 11 V3) | `SUPPORTED` | Tương thích ngược 100% SKILL v2.0 |
| **Scenes Phase 2** | `kitchen_home`, `living_room_modern`, `rice_field_farm`, `workshop_garage`, `hospital_clinic`, `train_station`, `underwater_reef`, `city_street_day`, `park_garden`, `mountain_pass` | `PROPOSED` | **Chưa có trong engine — AI không được sinh vào kịch bản** |

## 2. Cú pháp kịch bản v3.0 (100% tương thích ngược v2.0)

### Lệnh cấp cảnh
```markdown
## @scene village_yard time=dusk
@weather rain intensity=0.7 wind=0.5 fog=0.3 duration=2.0
@lighting storm_dark intensity=0.9 temp=6200 duration=1.5
@bgm bgm_storytelling_lantern
@object animal_corgi_dog x=1.2 z=0.4 scale=0.95 anim=walk interact=pet actor=speaker
@object vehicle_motorbike x=-2.0 z=-1.0 scale=1.0 anim=move interact=ride_on actor=speaker to=(1.2,-1.0) speed=1.4
```

### Dòng thoại chuẩn
```markdown
{#L001 mood=warm expression=happy speaker=host_meocam partner=ong_giao extras=ba_lao,be_ti extras_action=clap extras_formation=arc cam=readable_action dolly=in pan=right cam_duration=3.0 framing=medium_shot visual=tea_cup action=walk act=walk_to(chair_spot);sit(chair_spot);pick_up(tea_cup);drink(tea_cup) fx=sparkle sfx=footsteps_wood} Mời bác thưởng trà giữa chiều mưa nhé!
```

## 3. Khả năng tương thích ngược
- Toàn bộ kịch bản viết theo **SKILL v2.0** (13 `action=`, 13 `act=` verbs, 6 `interact=`, 5 `mood=`, 9 `cam=`, 17 `@scene`, 24 nhân vật, 36 đạo cụ IK, 118 vật thể 3D) tiếp tục chạy nguyên vẹn không cần sửa đổi.
