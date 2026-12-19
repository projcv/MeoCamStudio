# IK & Object Interaction System (44 Verbs + 10 3D Object Modes)

## 1. Động từ tương tác IK (`act=` — 44 động từ)

Được xử lý bởi `evaluateInteractionSequence()` tại `studio-core/src/engine/interaction/verbs.ts` kết hợp profile thời lượng tại `studio-core/src/tokens/timing.ts`.

| Nhóm | Động từ | Trạng thái | Mô tả thực thi 3D |
|---|---|---|---|
| **Gốc (13)** | `walk_to`, `sit`, `stand_up`, `pick_up`, `drink`, `put_down`, `read`, `hold`, `carry`, `open_door`, `point_at`, `hand_over`, `look_at` | `SUPPORTED` | Bảo toàn 100% logic v2.0 |
| **Di chuyển & Tư thế (8)** | `run_to`, `turn_to`, `kneel`, `lie_down`, `bow`, `stand`, `crouch`, `jump` | `SUPPORTED` | Điều khiển tốc độ bước, xoay yaw mượt và `kneelBlend`/`lieBlend`/`crouchBlend` |
| **Xã hội & Đối tác (6)** | `wave`, `nod`, `clap`, `hug`, `shake_hand`, `high_five` | `SUPPORTED` | Hỗ trợ tương tác 2 chiều với `partnerState` (`hug`, `shake_hand`, `high_five`) |
| **Động vật & Phương tiện (5)** | `pet`, `feed`, `ride_on`, `drive`, `dismount` | `SUPPORTED` | Tự động cúi theo chiều cao thú cưng (`crouchBlend`), ngồi dạng chân yên (`rideBlend`), cầm vô lăng 2 tay (`sitBlend`) |
| **Vật lý & Đạo cụ (10)** | `push`, `pull`, `receive`, `eat`, `play`, `write`, `sweep`, `dig`, `cut`, `photograph` | `SUPPORTED` | IK 2 tay tì đẩy/kéo, đón nhận đạo cụ, thao tác dụng cụ đồng bộ |
| **Ném & Bắt (2)** | `throw`, `catch` | `PARTIALLY_SUPPORTED` | Tính quỹ đạo ném parabol `thrownPropWorldPos` xác định & tư thế tay đón; chưa có rigid-body collision |

## 2. 10 chế độ tương tác vật thể 3D (`@object ... interact=`)

Thực thi trực tiếp trong `StudioViewport3D.tsx`:
1. `none` — đặt tĩnh tại tọa độ `(x, y, z)` (hỗ trợ trượt mượt nếu có `to=(x,z) speed=`).
2. `hold_in_hand` — gắn vật thể trực tiếp vào `rightHandGroup` của nhân vật.
3. `sit_on` — căn chiều cao `seatHeight` để nhân vật ngồi trực tiếp trên vật thể.
4. `walk_and_interact` — bước tới gần, xoay mặt và vươn tay kích hoạt vật thể.
5. `look_at` — xoay đầu và ánh mắt nhìn về vật thể.
6. `follow_character` — vật thể/thú cưng di chuyển bám sát bên cạnh nhân vật.
7. `ride_on` *(Mới)* — nhân vật ngồi dạng chân lên yên (`rideBlend = 1`), hai tay cầm dây cương/tay lái, di chuyển đồng bộ cùng vật thể nếu có `to=(x,z)`.
8. `drive` *(Mới)* — nhân vật ngồi trong khoang lái (`sitBlend = 1`), hai tay đánh vô lăng, tự động kích hoạt hoạt ảnh `move` và đi theo đường `to=(x,z)`.
9. `pet` *(Mới)* — nhân vật bước tới gần động vật, tự cúi (`crouchBlend = 0.72`) nếu động vật thấp (`interactHeight < 0.78m`) và đưa tay vuốt ve, kích hoạt `anim=interact` trên động vật.
10. `feed` *(Mới)* — nhân vật bước tới gần động vật, đưa tay cho ăn và kích hoạt phản hồi `anim=interact`.

## 3. Liên tục trạng thái (State Continuity)
`EngineStateManager` kiểm tra và duy trì trạng thái xuyên suốt trong cùng `@scene`:
- Đứng dậy (`stand_up`) chỉ hợp lệ khi nhân vật đang `sitting` / `kneeling` / `lying`.
- Xuống xe (`dismount`) cảnh báo nếu nhân vật chưa `riding` / `driving`.
- Đổi `## @scene` tự động reset tư thế về `standing`, giải phóng đạo cụ cầm tay và danh sách `@object`.
