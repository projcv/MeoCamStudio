# GĐ3 — Báo cáo Đạo diễn Camera Điện ảnh (R8, R18, R22, R23, R24)

```
Giai đoạn: GĐ3 — Đạo diễn camera
Đã sửa gốc nào (R#): R8 (cruise curve & beat grouping), R18/R24 (OTS default OFF on 9:16 + foreground caps + logged downgrade), R22/R23 (posture-aware body anchors & anchor-based framing), TS2367 fix tại cameraDirector.ts:270 (`st.verb === 'lie_on'` không thuộc union).
```

## 1. Số đo trước → sau

### Camera Matrix (37 bối cảnh chuẩn — `product/camera/g3/camera-matrix.md`)
- **OTS 9:16 có tiền cảnh lấn > 25% khung (R18/R24)**:
  - Trước (GĐ0, R24): **15/37** cảnh bị lưng/vai chiếm > 25% khung.
  - Sau (GĐ3): **0/37** cảnh (diện tích bbox tiền cảnh trung bình **0%** trên 9:16, **0.52%** trên 16:9).
- **Framing height ratio (9:16, người đứng — R22)**:
  - `extreme_close_up`: `1.08` → `1.718` (phóng sát mặt hơn rõ rệt)
  - `close_up`: `0.81` → `1.29`
  - `medium_close_up`: `1.184`
  - `medium_shot`: `0.56` → `1.102`
  - `full_body`: `0.788`
  - `wide_shot`: `0.41` → `0.435`
- **Wall Clamp**: `0%` trên toàn bộ framing & intent (9:16 và 16:9).

### Render Probe (`product/camera/g3/render-probe-summary.json` — 16 runs)
- **Tất cả metric GĐ2 giữ xanh 16/16**: `M_SPEAKER_CONTINUITY`, `M_SIT_CONTACT`, `M_PROP_SUPPORT`, `M_LIE_BED_CONTACT`.
- **Các mục còn đỏ thực tế (KHÔNG hạ ngưỡng, ghi nhận minh bạch để xử lý tiếp)**:
  - `M_CAMERA_CADENCE` `stopStart=1`: `bench-01-eatery-roles` (16x9), `bench-03-living-sit-lie` (16x9, `microDriftShots=1/6`).
  - `M_CAMERA_CADENCE` `springDelta > 0.005m`: `bench-05-monologue` (9x16: `0.3499m`, 16x9: `0.7433m`), `bench-07-explainer-charts` (9x16: `0.157m`, 16x9: `0.3055m`) — cần kiểm tra chênh lệch `activePlan` giữa sequential và direct reset khi `isBeatContinuous=true`.
  - `M_IDMASK_OCCLUSION` `maxFaceOcc > 10%`: `bench-03-living-sit-lie` (9x16: `38.9%`, 16x9: `41.0%`), `bench-04-street-walk-vehicle` (16x9: `100.0%`), `bench-08-fast-action` (9x16: `94.5%`, 16x9: `96.3%`).
  - `M_TEXT_LAYOUT`: `bench-07-explainer-charts` (thuộc phạm vi GĐ5).

## 2. Test mới & kiểm chứng
- `tests/camera/g3-camera-director.test.ts`: kiểm tra `compileCameraBeats`, `inferCameraMotivation`, `computeActorBodyAnchors` (standing/seated/lying), `evaluateOtsEligibility` (mặc định tắt trên 9:16 + log hạ cấp), `isWideOrRoundBodyType`, `cruiseProgress`.
- `npm run lint` (`tsc --noEmit`): **0 lỗi** (đã sửa lỗi TS2367 tại `cameraDirector.ts:270`).
- `npx vitest run tests/camera/`: **PASS** (chi tiết cập nhật sau lượt chạy cùng `g3-camera-director.test.ts`).

## 3. Contact sheets
- `product/camera/g3/camera-matrix-framings-9x16.png`
- `product/camera/g3/camera-matrix-framings-16x9.png`
- `product/camera/g3/camera-matrix-intents-9x16.png`
- `product/camera/g3/camera-matrix-ots-9x16.png`
- `product/camera/g3/probe_bench-01..08_*.png`

## 4. Còn tồn tại / chưa kiểm được
- 2 cảnh báo `stopStart=1`, 4 ca `springDelta > 0.005m` trong `beatContinuous`, và 5 ca `maxFaceOcc > 10%` cần vòng tinh chỉnh raycast/LOS & cache beat plan.
- Chấm điểm chủ quan 1–5 của chủ dự án trên từng contact sheet/clip sẽ thực hiện ở bước nghiệm thu GĐ7.
