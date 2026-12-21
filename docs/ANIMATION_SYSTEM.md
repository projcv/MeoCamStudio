# Animation System (54 Procedural 3D Actions)

## 1. Tổng quan
Hệ thống hoạt ảnh nằm tại `studio-core/src/engine/actions/index.ts` và `studio-core/src/engine/actions/types.ts`, chạy trực tiếp trên khung xương `Actor3DRig` (`studio-core/src/engine/Actor3D.ts`).

## 2. Danh sách đầy đủ 54 hành động (`SUPPORTED`)

### 2.1. 13 hành động gốc (SKILL v2.0 — 100% tương thích ngược)
`idle`, `talk`, `walk`, `push_cart`, `eat`, `shock_jump`, `wave`, `laugh_bounce`, `point`, `cry`, `neutral`, `hold`, `carry`.

### 2.2. 11 hành động di chuyển & tư thế mới (Phase 1)
- `run`: chạy nhanh độ sải lớn, nghiêng thân trước, tay đánh mạnh.
- `jump`: co gối tạo đà rồi bật nhảy rời sàn, hạ cánh mềm.
- `crouch`: hạ thấp hông, gối gập sâu, thân cúi quan sát.
- `crawl`: bò sát mặt đất thận trọng tránh chướng ngại.
- `walk_back`: bước lùi chậm phòng thủ hoặc né tránh.
- `kneel`: quỳ một gối cân bằng, hạ pelvis sát gối.
- `lie_down`: xoay trục `pelvisPitchX` về tư thế nằm ngang trên sàn/giường kèm nhịp thở.
- `bow`: cúi gập người chào lễ phép hoặc cảm ơn.
- `stand`: đứng thẳng ngay ngắn vững chãi tại chỗ.
- `sit`: ngồi giữ thăng bằng với đùi ngang và gối gập ~90°.
- `stand_up`: chuyển tiếp nâng hông từ tư thế ngồi/thấp lên đứng thẳng.

### 2.3. 8 hành động biểu cảm & giao tiếp xã hội (Phase 1 & Phase 2+)
`nod`, `clap`, `hug`, `laugh`, `dance`, `celebrate`, `shrug`, `dizzy` (xây xẩm lảo đảo ôm đầu).

### 2.4. 10 hành động lao động & tương tác đạo cụ mới (Phase 1)
`push`, `pull`, `throw`, `catch`, `sweep`, `dig`, `cut`, `write`, `photograph`, `play`.

### 2.5. 12 hành động tương tác, xã giao, võ thuật & lực sĩ (Phase 2+)
`shake_hand` (bắt tay), `high_five` (đập tay ăn mừng), `salute` (giơ tay chào nghiêm trang), `arms_crossed` (khoanh tay tự tin), `thinking_chin` (chống cằm suy tư), `pray_namaste` (chắp tay cảm ơn/cầu nguyện), `flex_muscles` (gồng cơ bắp lực sĩ), `boxing_punch` (đấm boxing), `martial_stance` (hạ tấn thủ thế võ thuật), `kick_strike` (tung cú đá cao), `check_phone` (cầm điện thoại lướt xem), `stretch_yawn` (vươn vai thư giãn).

## 3. Hòa trộn & Bám sàn (Blending & Grounding)
- **Blending**: `blendActorPoses(poseA, poseB, alpha)` nội suy tuyến tính toàn bộ góc khớp, vị trí hông, dáng bàn tay (`leftHandPose`/`rightHandPose`) giúp chuyển đổi trạng thái không giật cục.
- **Actor3D Posture Blends**: `Actor3D.applyPose()` hỗ trợ đồng thời 5 lớp tư thế hòa trộn độc lập: `sitBlend`, `kneelBlend`, `crouchBlend`, `lieBlend`, `rideBlend` (kèm dạng chân `leftHipRotZ`/`rightHipRotZ` khi cưỡi).
- **Grounding**: Tất cả hành động đứng/ngồi/quỳ/sinh hoạt vượt qua kiểm tra `assertGrounded(pose)` (`minFootY >= -0.02`).
- **Fallback an toàn**: Nếu nhận `action` không hợp lệ, `evaluateActionPose` tự động fallback về `idle` (không crash renderer).
