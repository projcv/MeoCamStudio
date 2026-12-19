# Validation & Linter Rules (`pipeline/scriptParser.ts`)

Bộ kiểm duyệt phân loại 3 mức độ:
- **`error`**: Chặn hợp lệ kịch bản (cần sửa trước khi render).
- **`warning`**: Cảnh báo logic/đạo diễn (vẫn cho render nhưng nên chỉnh).
- **`info`**: Gợi ý nhẹ / thông báo ghi đè chủ đích (hiển thị trung tính trong UI).

## 1. Mã kiểm duyệt kế thừa (SKILL v2.0 — 100% tương thích)
| Mã | Mức độ | Ý nghĩa |
|---|---|---|
| `UNKNOWN_CHAR` | `error` | `speaker=`, `partner=`, hoặc `extras=` không có trong thư viện nhân vật |
| `UNKNOWN_SCENE` | `error` | `@scene` không thuộc 17 bối cảnh 3D (kể cả cảnh `PROPOSED` Phase 2) |
| `UNKNOWN_OBJECT_3D` | `error` | `@object` / `obj=` không tồn tại trong 118 vật thể 3D |
| `UNKNOWN_VISUAL` / `MISSING_VISUAL` | `error` | Thiếu `visual=` hoặc mã không hợp lệ |
| `DUPLICATE_LINE_ID` | `error` | Trùng `#Lxxx` giữa hai dòng thoại |
| `MOOD_ACTION_MISMATCH` | `error` / `info` | `action=` không thuộc bảng `TOKENS.moodActions[mood]` (hạ xuống `info` khi có `expression=` tường minh) |
| `INVALID_ACT_VERB` | `error` | Động từ trong `act=` không thuộc 44 động từ được hỗ trợ |
| `BAD_PROP_VERB` | `error` | Đạo cụ không hỗ trợ động từ IK chỉ định |
| `BAD_ANIM_FOR_ASSET` | `error` | `anim=` không thuộc danh sách hoạt ảnh của vật thể 3D |
| `INVALID_FX2D` / `UNKNOWN_SFX` / `UNKNOWN_BGM` | `error` | Mã FX2D / SFX / BGM không có trong thư viện |
| `MISSING_ACT_VISUAL` | `warning` | `act=` thao tác đạo cụ chưa xuất hiện trong `visual=` |
| `INVALID_STAND_UP` | `warning` | Gọi `stand_up` khi chưa `sit`/`kneel`/`lie_down` trong cùng cảnh |
| `BAD_CAM_FOR_CONTEXT` / `CAM_REPEAT_3X` | `warning` | `cam=ots` thiếu `partner=`, `cam=insert` chỉ có `visual=host`, hoặc lặp `cam=` 3 lần liên tiếp |
| `TOO_MANY_OBJECTS` / `OUT_OF_BOUNDS` / `ANACHRONISM` | `warning` | Quá 6 `@object`, tọa độ vượt biên an toàn, hoặc lệch thời đại |

## 2. Mã kiểm duyệt mới (Phase 1)
| Mã | Mức độ | Ý nghĩa |
|---|---|---|
| `UNKNOWN_ACTION` | `error` | `action=` không thuộc 41 hành động 3D hợp lệ |
| `INVALID_WEATHER` | `error` | `@weather` dùng loại thời tiết không thuộc 7 loại hỗ trợ |
| `INVALID_LIGHTING` | `error` | `@lighting` dùng preset không thuộc 10 preset hỗ trợ |
| `INVALID_EXPRESSION` | `error` | `expression=` không thuộc 17 biểu cảm khuôn mặt |
| `INVALID_CAMERA_PARAMETER` | `warning` | Tham số `dolly`/`pan`/`tilt`/`cam_shake`/`dutch_angle`/`framing` sai định dạng hoặc ngoài dải |
| `CAMERA_TARGET_NOT_FOUND` | `warning` | `cam_target=` hoặc `track=` tham chiếu tới ID không có trong cảnh hiện tại |
| `INVALID_CROWD_ACTION` | `error` | `extras_action=` không thuộc 19 hành vi quần chúng |
| `INVALID_ANIMATION_TRANSITION` | `warning` | Chuyển đổi tư thế thiếu hợp lý theo `EngineStateManager` (vd: `dismount` khi chưa cưỡi/lái) |
| `INVALID_OBJECT_STATE` | `warning` | Đóng/mở container hoặc thao tác trạng thái vật thể lặp/không hợp lệ |
| `INVALID_CHARACTER_STATE` | `warning` | Xung đột trạng thái nhân vật (vd: đặt xuống vật không cầm trên tay) |
| `MISSING_REQUIRED_ATTACHMENT` | `warning` | Gọi tương tác đối tác (`hand_over`, `hug`, `shake_hand`) nhưng dòng thiếu `partner=` |
