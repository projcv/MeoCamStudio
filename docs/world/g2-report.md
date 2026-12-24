# Báo Cáo Nghiệm Thu GĐ2 — Thế Giới Có Trạng Thái, Hệ Tương Tác Tổng Quát & Bối Cảnh / Đạo Cụ (GĐ2 + GĐ2B)

## 1. Tóm Tắt Các Lỗi Gốc Đã Xử Lý (R3–R7, R19–R21, R25–R29)

- **R3 / R4 (Nhân vật nhảy vị trí & reset tư thế qua ranh giới shot):** Xây dựng `studio-core/src/world/worldTimeline.ts` biên dịch `WorldTimeline` có trạng thái liên tục xuyên suốt toàn tập (`pos`, `yaw`, `posture`, `occupiedSlotId`, `seatSurfaceY`, `bedSurfaceY`, `rightHandPropId`, `leftHandPropId`, `blanketCoverage01`, `eyesClosed`) và đánh giá thuần hàm `O(log N)` tại mọi khung hình (`evaluateWorldTimeline`). Cả đường viewport (`StageEngineHost.ts`), `compileTimeline.ts`/`evaluateFrame.ts` và `scripts/render-probe.ts` đều dùng chung `evaluated.worldFrame` + `evaluated.shotStartWorldFrame`.
- **R5 / R6 / R25 (Ngồi giữa không khí, sai chiều cao ghế, đè chỗ):** Xây dựng nguồn sự thật duy nhất `studio-core/src/world/affordances.ts` trích xuất `AffordanceSlot` từ hình học thực (`posM`, `dimsM`, `yawDeg`) cho toàn bộ **37/37 bối cảnh V3** (ghế đơn, sofa nhiều chỗ, bàn ghế ăn inox, bàn học sinh đôi, băng ghế gỗ/tre, giường ngủ/giường bệnh, mặt bàn/quầy/xe đẩy). Nối `studio-core/src/scene/marks.ts` và `studio-core/src/qa/baselineMetrics.ts` trực tiếp vào `affordances.ts`. Cấm đăng ký trùng slot đã có người chiếm (`SLOT_OCCUPIED` + trả danh sách `validOptions`). Chuẩn hoá độ cao xương chậu khi ngồi trong `Actor3D.ts` có bù `squashScale.y` & `root.scale.y` để khe hở mông–mặt ghế luôn cố định ở `+0.020m` (dưới ngưỡng `0.05m`).
- **R7 (Đạo cụ lơ lửng tại `Y = 0.72m`):** Gỡ hoàn toàn toạ độ `Y = 0.72m` cứng ở `StageEngineHost.ts` và `scripts/render-probe.ts`. Mọi đạo cụ không cầm tay được đặt lên bề mặt đỡ thật (`surface` slot) hoặc sàn `Y = 0.0m` thông qua `placePropOnRealSurface` trong `worldTimeline.ts`.
- **R19 / R20 (Nằm xuyên nệm, chuyển đứng ↔ nằm trực tiếp, thiếu chăn & nhắm mắt bền vững):** Xây dựng máy trạng thái tư thế `studio-core/src/world/postureStateMachine.ts` (14 tư thế chuẩn + lập kế hoạch đường đi BFS `planPosturePath` luôn chèn bước trung gian `seated_edge` giữa `standing` và `lying_*`, không bao giờ nội suy trực tiếp). Bổ sung hệ thống nằm bám đúng cao độ mặt nệm (`0.000m` xuyên nệm), xoay tư thế nằm (`supine` / `side` / `prone`), lưới chăn biến dạng `blanketCoverGroup` (chỉ gắn vào `pelvisGroup` khi `blanketCoverage01 > 0.02` nên không làm nhiễu AABB tiếp đất), và trạng thái `eyesClosed` bền vững xuyên shot trong `Actor3D.ts`.
- **R21 / R26 / R29 (Mở rộng tương tác tổng quát & hệ dữ liệu):** Mở rộng `ACT_VERBS` lên **77 động từ chuẩn** (+17 động từ sinh hoạt/giường/hộp/mí mắt), xây dựng `studio-core/src/world/interactionRegistry.ts` định nghĩa khai báo cho **77/77 động từ** + cơ chế plugin mở rộng không sửa lõi (`registerInteraction`, `registerPropAffordanceProfile`).
- **R27 (Vận tốc đi bộ lệ thuộc thời lượng thoại):** `computeNaturalTravelTiming` khoá tốc độ đi bộ vào `[0.85..1.85] m/s` và chạy vào `[2.0..4.2] m/s`, độc lập hoàn toàn với độ dài câu thoại.
- **R28 (Rơi thầm lặng khi thiếu đích & luật vai trò):** Triển khai chỉ thị `@cast` và `@rule` xuyên suốt `pipeline/scriptParser.ts → pipeline/planner.ts → compileWorldTimeline` (hỗ trợ cả `forbid=verb` lẫn `forbid=verb(target)`). Khi thiếu mục tiêu/slot hoặc vi phạm luật vai trò, hệ thống phát chẩn đoán cấu trúc (`MISSING_TARGET`, `SLOT_OCCUPIED`, `ROLE_RULE_VIOLATION`) kèm `validOptions`, tuyệt đối không tự teleport thầm lặng.

---

## 2. Đối Chiếu Chỉ Số Thực Tế Trên Đường Render Thật (GĐ0 Baseline → GĐ2)

Nguồn dữ liệu: `product/world/g2/render-probe-summary.json` (8 kịch bản chuẩn × 2 tỉ lệ 9:16 & 16:9 = **16 lượt chạy**). Không nới lỏng bất kỳ ngưỡng đo nào từ GĐ0.

| Chỉ số | Lỗi gốc | Trước (GĐ0 / GĐ1) | Sau (GĐ2 — 16/16 lượt) | Ngưỡng đạt | Trạng thái |
|---|---|---|---|---|---|
| `M_SPEAKER_CONTINUITY` | **R3 / R4** | FAIL (`bench-01`: 10 jumps, 1.56m; `bench-03`: 2.66m) | **16/16 PASS** (`0` jumps, `0` postureResets, maxTeleport `0.00m–0.06m`) | `0` jumps, `0` resets, `≤ 0.35m` | **PASS (XANH)** |
| `M_SIT_CONTACT` | **R5 / R6** | FAIL (`bench-01`: 6 sitInAir, `0.605m`; `bench-03`: `0.634m`) | **16/16 PASS** (`0` sitInAir, maxButtSeatGap `0.020m–0.040m`) | `0` sitInAir, `≤ 0.05m` | **PASS (XANH)** |
| `M_PROP_SUPPORT` | **R7** | FAIL (14/16 runs có prop lơ lửng ở `Y=0.72m`) | **16/16 PASS** (`0` floating props trên toàn bộ 16 lượt) | `0` prop lơ lửng | **PASS (XANH)** |
| `M_LIE_BED_CONTACT` | **R19** | FAIL (`bench-03`: xuyên nệm `0.394m`) | **16/16 PASS** (`0.000m` xuyên nệm trên toàn bộ 16 lượt) | `≤ 0.02m` | **PASS (XANH)** |
| `springVsDirectMaxDeltaM` | **R9 (GĐ1)** | GĐ0: `16.6441m` → GĐ1: `0.0000m` | **16/16 = `0.0000m`** (bảo toàn tuyệt đối tính tất định GĐ1) | `≤ 0.005m` | **PASS (XANH)** |
| `M_CAMERA_CADENCE` | **R8 (GĐ3)** | FAIL (16/16) | FAIL (16/16 — kế hoạch GĐ3) | `0` stop-start | Giữ nguyên ĐỎ (GĐ3) |
| `M_IDMASK_OCCLUSION` | **R18/R24 (GĐ3)** | FAIL (10/16) | FAIL (10/16 — kế hoạch GĐ3) | `faceOcc ≤ 10%` | Giữ nguyên ĐỎ (GĐ3) |
| `M_TEXT_LAYOUT` | **R13/R14 (GĐ5)** | FAIL (`bench-07`) | FAIL (`bench-07` — kế hoạch GĐ5) | `0` tràn/cắt/font | Giữ nguyên ĐỎ (GĐ5) |

### Chi Tiết 8 Kịch Bản Chuẩn (GĐ2)

| Benchmark | Tỉ lệ | `M_SPEAKER_CONTINUITY` | `M_SIT_CONTACT` | `M_PROP_SUPPORT` | `M_LIE_BED_CONTACT` | `springDelta` |
|---|---|---|---|---|---|---|
| `bench-01-eatery-roles` | 9:16 / 16:9 | PASS (`0` jumps, `0.00m`) | PASS (`0` air, `0.020m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-02-classroom` | 9:16 / 16:9 | PASS (`0` jumps, `0.01m`) | PASS (`0` air, `0.020m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-03-living-sit-lie` | 9:16 / 16:9 | PASS (`0` jumps, `0.00m`) | PASS (`0` air, `0.040m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-04-street-walk-vehicle` | 9:16 / 16:9 | PASS (`0` jumps, `0.06m`) | PASS (`0` air, `0.000m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-05-monologue` | 9:16 / 16:9 | PASS (`0` jumps, `0.00m`) | PASS (`0` air, `0.000m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-06-group-4` | 9:16 / 16:9 | PASS (`0` jumps, `0.00m`) | PASS (`0` air, `0.000m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-07-explainer-charts` | 9:16 / 16:9 | PASS (`0` jumps, `0.00m`) | PASS (`0` air, `0.000m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |
| `bench-08-fast-action` | 9:16 / 16:9 | PASS (`0` jumps, `0.01m`) | PASS (`0` air, `0.000m`) | PASS (`0`) | PASS (`0.000m`) | `0.0000m` |

---

## 3. Kiểm Chứng Tổng Quát Hoá & Mở Rộng Dữ Liệu (Mục 2.11)

Tất cả được kiểm chứng tự động trong `tests/world/g2-world-interaction.test.ts` (11/11 test PASS):

1. **Phủ 37/37 bối cảnh V3:** Trích xuất slot từ hình học thực trên toàn bộ 37 bối cảnh mà không có nhánh `if (sceneId === ...)` hay hardcode.
2. **Phủ 77/77 động từ chuẩn:** Mọi `ACT_VERBS` đều có `InteractionDefinition` khai báo đầy đủ trong `INTERACTION_REGISTRY`.
3. **10 chuỗi tương tác mới đa bối cảnh:** Chạy trơn tru không lỗi trên 10 bối cảnh khác nhau (`quan_pho_dem`, `living_room_modern`, `bedroom_old`, `classroom_vn`, `old_study`, `cafe_corner`, `modern_office`, `village_yard_dusk`, `market_dawn`).
4. **Thử nghiệm mở rộng plugin không sửa code lõi:** Đăng ký động `custom_hammock_bench` (`registerPropAffordanceProfile`), bối cảnh mới `zen_garden_plugin_test`, và động từ mới `meditate_lotus` (`registerInteraction`) — nhân vật tự ngồi đúng cao độ mặt võng (`0.9 × 0.52m`), nhắm mắt bền vững, và chén trà tự hạ cánh đúng cao độ khay đỡ (`0.9 × 0.72m`) với **0 dòng sửa engine**.
5. **100 khung ngẫu nhiên trực tiếp vs tuần tự:** Độ lệch vị trí & trạng thái = **`0.000m`**.

---

## 4. Artifact & Contact Sheet Đã Sinh

- Báo cáo JSON tổng hợp: `product/world/g2/render-probe-summary.json`
- 16 ảnh contact sheet RGB + ID-mask (`9x16` & `16x9`):
  - `product/world/g2/probe_bench-01-eatery-roles_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-02-classroom_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-03-living-sit-lie_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-04-street-walk-vehicle_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-05-monologue_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-06-group-4_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-07-explainer-charts_{9x16,16x9}.png`
  - `product/world/g2/probe_bench-08-fast-action_{9x16,16x9}.png`

## 5. Lệnh Kiểm Thử Đã Chạy & Đều Đạt

- `npm run probe -- --out-dir product/world/g2` — 16/16 PASS trên toàn bộ 4 nhóm chỉ số GĐ2 + bảo toàn `springDelta = 0m`.
- `npm test` — **37/37 file test PASS (230/230 test case PASS, 0 lỗi)**.
- `npm run lint && npm run build` — 0 lỗi TypeScript/ESLint, biên dịch sạch.
