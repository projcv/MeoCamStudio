# Mood & Emotion System (11 Moods + 21 Expressions)

## 1. 11 Mood (`mood=`) — `SUPPORTED`
- **5 Mood gốc (v2.0)**: `neutral`, `witty`, `dramatic`, `intense`, `sad`.
- **6 Mood mở rộng (Phase 1)**: `happy`, `scared`, `angry`, `warm`, `mysterious`, `surprised`.

## 2. 21 Biểu cảm khuôn mặt (`expression=`) — `SUPPORTED`
Triển khai tại `studio-core/src/tokens/face.ts` và `studio-core/src/engine/face/FaceRig3D.ts`:

| Biểu cảm | Đặc trưng `FaceRig3D` | Hệ số tốc độ diễn (`motionSpeedMul`) |
|---|---|---|
| `neutral` | Mắt mở cân bằng, lông mày ngang | `1.00` |
| `happy` | Mắt cong vui (`happy_arc`), má ửng nhẹ, miệng cười | `1.12` |
| `laugh` | Mắt cười tít, miệng `laugh_open`, năng lượng cao | `1.25` |
| `sad` | Lông mày nhíu xuôi, mí hơi sụp, dáng vai trĩu | `0.72` |
| `crying` | Mắt rơi lệ 3D (`cry_stream` + `tearFlow`), miệng mở khóc | `0.72` |
| `angry` | Lông mày cau mạnh, mắt nheo gắt (`angry_slant`) | `1.22` |
| `surprised` | Mắt mở to (`wide`), lông mày nhướn cao | `1.18` |
| `shocked` | Mắt mở cực đại (`wide`), lông mày bật cao, miệng `open_big` | `1.38` |
| `scared` | Mắt mở to, lông mày cao, đầu rụt, run nhẹ | `1.32` |
| `thinking` | Lông mày lệch nhẹ, nghiêng đầu suy ngẫm | `0.88` |
| `smug` | Lông mày lệch tự tin (`browAsymmetryDeg`), nheo một bên | `1.02` |
| `suspicious` | Mắt nheo nghi ngờ (`squint`), lông mày lệch bất đối xứng | `0.84` |
| `embarrassed` | Má ửng đậm (`blushBoost`), ánh mắt né nhẹ | `0.92` |
| `confused` | Lông mày lệch cao–thấp rõ rệt, nghiêng đầu | `0.90` |
| `suffering` | Mắt nhíu sâu, lông mày gập mạnh, vai sụp | `0.65` |
| `confident` | Lông mày nâng chắc, cằm ưỡn tự tin | `1.06` |
| `proud` | Lông mày nâng cao, mỉm cười tự hào | `1.04` |
| `tired` | Mí mắt sụp sâu, vai thả lỏng, nhịp chậm | `0.68` |
| `sleepy` | Mí mắt gần khép, nghiêng đầu mơ màng | `0.55` |
| `dizzy` | Mắt xoáy ốc (`spiral_dizzy`), đầu nghiêng lảo đảo kèm `dizzy_stars` | `0.65` |
| `love` | Mắt trái tim (`heart_love`), má hồng đậm (`blushBoost=0.92`) | `1.10` |

## 3. Tách lớp Mood ↔ Expression & Điều tốc diễn xuất
- Nếu chỉ khai báo `mood=`, hệ thống tự ánh xạ sang biểu cảm mặc định qua `FACE_TOKENS.moodToExpression[mood]`.
- Nếu khai báo thêm `expression=<expr>`, `FaceRig3D` và `evaluateActingModifiers()` ưu tiên biểu cảm chỉ định — cho phép diễn xuất phức hợp (vd: `mood=dramatic expression=confident` hoặc `mood=witty expression=smug`).
- Khi có `expression=` hợp lệ đi kèm, cảnh báo lệch `MOOD_ACTION_MISMATCH` được hạ nhẹ thành `info` thay vì chặn render.
