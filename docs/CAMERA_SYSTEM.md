# Camera System (9 Intents + Phase 1 Cinematic Controls)

## 1. 9 góc quay chuẩn (`cam=`) — Tương thích ngược 100%
`establishing_wide`, `readable_action`, `reaction`, `insert`, `reveal_pullback`, `orbit`, `ots`, `low_angle`, `high_angle`.

## 2. Tham số Camera nâng cao Phase 1 (`SUPPORTED`)

Triển khai trực tiếp tại `studio-core/src/engine/CameraRig3D.ts` và gắn vào `StudioViewport3D.tsx`:

| Tham số | Giá trị hợp lệ | Mô tả thực thi 3D |
|---|---|---|
| `dolly=` | `in`, `out`, `zoom_in`, `zoom_out`, `slow`, `fast`, hoặc số thực `[-3..3]` | Dịch máy tiến/lùi dọc trục ngắm theo tiến trình shot |
| `pan=` | `left`, `right`, `slow`, `fast`, hoặc biên độ ngang `[-3..3]` | Quay ngang hướng nhìn mượt theo easing |
| `tilt=` | `up`, `down`, `slow`, `fast`, hoặc biên độ dọc `[-2..2]` | Ngước lên / cúi xuống góc nhìn mượt |
| `cam_target=` | `speaker`, `partner`, `<char_id>`, `<asset_id>`, `<stage_mark>` | Ghim tâm nhìn vào nhân vật, vật thể 3D hoặc Stage Mark |
| `track=` | `true`, `false`, hoặc `<id>` | Bám mượt theo chủ thể đang di chuyển |
| `cam_duration=` | Số giây `[0.1..15]` (vd `2.5`) | Thời lượng hoàn tất chuyển động dolly/pan/tilt |
| `cam_shake=` | `0..1` (vd `0.4`) | Rung máy cầm tay xác định theo sóng điều hòa đa tần |
| `dutch_angle=` | `-35..35` độ | Nghiêng đường chân trời điện ảnh quanh trục viewDir |
| `framing=` | `extreme_close_up`, `close_up`, `medium_close_up`, `medium_shot`, `full_body`, `two_shot`, `group_shot`, `wide_shot` | Điều chỉnh khoảng cách & FOV chuẩn điện ảnh (8 khung hình) |
| `close_up` / `two_shot` | Cờ boolean (`close_up=true` hoặc `two_shot=true`) | Rút gọn cho `framing=close_up` / `framing=two_shot` |
| `slow` / `dynamic` | Cờ boolean (`slow=true`, `dynamic=true`) | Làm chậm mượt hoặc tăng độ năng động nhịp chuyển máy |

## 3. Bố cục riêng 16:9 vs 9:16 & Chống xuyên tường
- **16:9 & 9:16 độc lập**: `CameraRig3D` dùng 2 bảng preset riêng (`presets16x9` và `presets9x16`) + hiệu chỉnh framing riêng cho khung dọc (`short_9x16`), **không cắt xén thô từ 16:9**.
- **Anti-Clipping**: Khi có `roomBounds`, vị trí máy quay được kẹp chặt trong biên phòng (`minX..maxX`, `minY..maxY`, `minZ..maxZ`) để không xuyên tường hoặc tụt dưới sàn.
- **V3 Scene Scale Preservation**: Trên các cảnh V3 dùng hệ mét thực (`meterScale`), `StudioViewport3D` bảo toàn quaternion đã tính của `CameraRig3D` khi có `camera_params` (giữ trọn `dutch_angle`, `pan`, `tilt`).
