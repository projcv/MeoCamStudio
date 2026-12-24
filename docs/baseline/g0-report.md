# Báo Cáo Baseline GĐ0 — Nền Đo & Lưới An Toàn

## 1. Tổng Quan Bộ Kịch Bản Chuẩn (8 Standard + 3 Hidden)

Tất cả **11/11** kịch bản đều vượt qua parser thật (`parseAndValidateScript`) với **0 lỗi** và sinh đủ shot plan cho cả hai tỉ lệ **9:16** (`buildShortShotPlans`) và **16:9** (`buildFullShotPlan`).

| Split | Slug | Bối cảnh chính | Lỗi gốc mục tiêu |
|---|---|---|---|
| Standard | `bench-01-eatery-roles` | `quan_pho_dem` | R3, R4, R5, R6, R7, R18, R24, R25 |
| Standard | `bench-02-classroom` | `classroom_vn` | R3, R4, R5, R6, R18, R25 |
| Standard | `bench-03-living-sit-lie` | `living_room_modern`, `bedroom_old` | R4, R7, R19, R20 |
| Standard | `bench-04-street-walk-vehicle` | `city_street_day`, `endless_highway` | R4, R27, R28 |
| Standard | `bench-05-monologue` | `old_study` | R8, R9, R10, R22, R23 |
| Standard | `bench-06-group-4` | `village_yard` | R3, R4, R18, R24 |
| Standard | `bench-07-explainer-charts` | `podcast_studio` (6 biểu đồ TV) | R13, R14 |
| Standard | `bench-08-fast-action` | `alley_fog` | R8, R21, R27, R28 |
| Hidden | `hidden-01-hospital-bedside` | `hospital_clinic` | Đánh giá cuối (không dùng để tinh chỉnh) |
| Hidden | `hidden-02-cafe-trio-debate` | `cafe_corner` | Đánh giá cuối (không dùng để tinh chỉnh) |
| Hidden | `hidden-03-office-explainer-rush` | `modern_office` | Đánh giá cuối (không dùng để tinh chỉnh) |

## 2. Kết Quả Probe Trên Đường Render Thật (Chứng Minh Đỏ Trên Lỗi Đã Biết)

Tất cả **7/7** nhóm lỗi mục tiêu của GĐ0 đều **ĐỎ (`FAIL`)** trên mã nguồn hiện hành:

| Metric | Lỗi gốc | Benchmark kích hoạt (9:16) | Giá trị baseline | Ngưỡng đạt | Trạng thái GĐ0 |
|---|---|---|---|---|---|
| `M_SPEAKER_CONTINUITY` | **R3 / R4** | `bench-01-eatery-roles` / `bench-03` | `jumps=10, postureResets=1, maxTeleport=1.56m` (`bench-03`: `2.66m`, `maxFurnPen=0.90m`) | `0` jumps, `0` resets, `≤ 0.35m` | **FAIL (ĐỎ)** |
| `M_SIT_CONTACT` | **R5 / R6** | `bench-01-eatery-roles` / `bench-03` | `sitInAirFrames=6, maxButtSeatGap=0.605m` (`bench-03`: `0.634m`) | `0` sitInAir, `≤ 0.05m` | **FAIL (ĐỎ)** |
| `M_PROP_SUPPORT` | **R7** | `bench-01..06, 08` (14/16 runs) | `maxFloatingPropsInFrame=1` | `0` prop lơ lửng | **FAIL (ĐỎ)** |
| `M_CAMERA_CADENCE` | **R8 / R9** | `bench-05-monologue` / `bench-08` | `stopStart=4`, `springDelta=4.33m` (`bench-08`: `16.11m`) | `0` stop-start, `springDelta ≤ 0.005m` | **FAIL (ĐỎ)** |
| `M_TEXT_LAYOUT` | **R13 / R14** | `bench-07-explainer-charts` | `overflowOrTruncOrOverlap=7`, `unloadedFontWeights=46`, `unboundedFillText=116` | `0` lỗi tràn/cắt/chồng & font | **FAIL (ĐỎ)** |
| `M_IDMASK_OCCLUSION` | **R18 / R24** | `bench-01` / `bench-06` / `bench-03` | `bench-01`: `faceOcc=39.2%`; `bench-06`: `faceOcc=24.0%, otsFgArea=23.6%`; `bench-03`: `faceOcc=100%` | `faceOcc ≤ 10%`, `otsFgArea ≤ 15%` (9:16) | **FAIL (ĐỎ)** |
| `M_LIE_BED_CONTACT` | **R19** | `bench-03-living-sit-lie` | `maxLieBedPenetration=0.394m` | `≤ 0.02m` | **FAIL (ĐỎ)** |

## 3. Tóm Tắt Ma Trận Camera (37 Cảnh × 8 Framing × 9 Intent × 2 Tỉ Lệ)

Nguồn đầy đủ: `product/baseline/g0/camera-matrix.md` và `product/baseline/g0/camera-matrix.json`.

- **R22 (9:16 đứng):** `extreme_close_up` = `0.998`, `close_up` = `0.756` (vẫn thấy gần trọn người tới chân), `medium_close_up` = `0.645`, `medium_shot` = `0.589`, `full_body` = `0.557`, `wide_shot` = `0.534`.
- **R23 (9:16 4s):** 7/9 intent (`establishing_wide`, `readable_action`, `reaction`, `insert`, `ots`, `low_angle`, `high_angle`) chỉ dịch chuyển `0.180–0.204m` trong 4 giây và gom tỉ lệ khung hình `0.511–0.691`.
- **R24 (OTS 9:16):** Contact sheet `camera-matrix-ots-9x16.png` cho thấy 3/4 cảnh xấu nhất bị nhân vật tiền cảnh che 95–100% người nói trên ID-mask.

## 4. Danh Sách Artifact & Contact Sheet Đã Sinh

- Dữ liệu đo:
  - `product/baseline/g0/render-probe-summary.json`
  - `product/baseline/g0/camera-matrix.json`
  - `product/baseline/g0/camera-matrix.md`
- Contact sheet RGB + ID-mask của 8 tập benchmark × 2 tỉ lệ (16 ảnh):
  - `product/baseline/g0/probe_bench-01-eatery-roles_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-02-classroom_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-03-living-sit-lie_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-04-street-walk-vehicle_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-05-monologue_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-06-group-4_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-07-explainer-charts_{9x16,16x9}.png`
  - `product/baseline/g0/probe_bench-08-fast-action_{9x16,16x9}.png`
- Contact sheet ma trận camera (4 ảnh):
  - `product/baseline/g0/camera-matrix-framings-9x16.png`
  - `product/baseline/g0/camera-matrix-framings-16x9.png`
  - `product/baseline/g0/camera-matrix-intents-9x16.png`
  - `product/baseline/g0/camera-matrix-ots-9x16.png`

## 5. Lệnh Kiểm Thử GĐ0

- `npm run probe` — chạy render probe trên 8 tập chuẩn × 2 tỉ lệ, sinh 16 contact sheet + JSON.
- `npm run camera:matrix` — quét 37 cảnh × framing × intent × mode × move × 2 tỉ lệ, sinh 4 contact sheet + JSON/MD.
- `npm run qa:baseline` — chạy `tests/baseline/g0-red-baseline.test.ts` (9/9 test pass, chứng minh mọi lỗi gốc đều đỏ trên code hiện tại).
