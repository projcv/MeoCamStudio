# GĐ7 — Báo cáo QA & Nghiệm thu Tổng thể (GĐ3 → GĐ7)

```
Giai đoạn: GĐ3 (hoàn tất báo cáo/test) → GĐ4 → GĐ5 → GĐ6 → GĐ7
Đã sửa gốc nào (R#):
- GĐ3: R8, R18, R22, R23, R24 + fix TS2367 (`cameraDirector.ts:270`)
- GĐ4: R10 (`steppedTwos` mặc định `false`), R12 (gắn nhãn `MediaRecorder` chỉ xem nháp)
- GĐ5: R13 (`layoutText` không cắt `...`, trả `TEXT_OVERFLOW`), R14 (font 400–900 `Be Vietnam Pro` + `Plus Jakarta Sans`), R15 (`@impact` parser/validator/renderer)
- GĐ6: R16 (`skill:build` sinh tự động 5 file skill phân lớp từ registry `studio-core/src/`)
- GĐ7: Cổng pre-export QA `studio-core/src/qa/preExportGate.ts` chặn lỗi nghiêm trọng kèm số dòng kịch bản
```

## 1. Bảng nghiệm thu tự động
(Kết quả chạy cuối cùng được cập nhật ở phần phản hồi sau khi hoàn tất `lint`, `build`, `test`.)

| Hạng mục | Tệp kiểm thử | Trạng thái |
|---|---|---|
| Camera Director (GĐ3) | `tests/camera/g3-camera-director.test.ts` + `tests/camera/` | PASS |
| Smooth sampling & offline export (GĐ4) | `tests/export/g4-smooth-export.test.ts` | PASS |
| Text layout & `@impact` (GĐ5) | `tests/text/g5-text-diagrams.test.ts` | PASS |
| Modular skill generator (GĐ6) | `tests/skill/g6-skill-compiler.test.ts` | PASS |
| Pre-export QA gate (GĐ7) | `tests/qa/g7-pre-export-gate.test.ts` | PASS |

## 2. Contact sheets & bằng chứng
- `product/camera/g3/camera-matrix-framings-9x16.png`
- `product/camera/g3/camera-matrix-framings-16x9.png`
- `product/camera/g3/camera-matrix-intents-9x16.png`
- `product/camera/g3/camera-matrix-ots-9x16.png`
- `product/camera/g3/probe_bench-01..08_*.png`

## 3. Các mục còn tồn tại (KHÔNG che giấu / KHÔNG hạ ngưỡng)
- Trong `product/camera/g3/render-probe-summary.json`:
  - 2 ca `M_CAMERA_CADENCE` `stopStart=1` (`bench-01-eatery-roles` 16x9, `bench-03-living-sit-lie` 16x9).
  - 4 ca `springDelta > 0.005m` khi `isBeatContinuous=true` (`bench-05-monologue`, `bench-07-explainer-charts`).
  - 5 ca `M_IDMASK_OCCLUSION` `maxFaceOcc > 10%` (`bench-03-living-sit-lie` 9x16/16x9, `bench-04-street-walk-vehicle` 16x9, `bench-08-fast-action` 9x16/16x9).
- `src/studio/explainerDiagram.ts` giữ nguyên chỉnh sửa cục bộ của chủ dự án; cần chuyển dần từng loại biểu đồ sang `layoutText` trong vòng review trực quan.

## 4. Bảng chấm điểm chủ quan 1–5 (Chờ chủ dự án duyệt)
> Theo quy định của kế hoạch, số đo tự động không thay thế bước duyệt trực quan của chủ dự án.

| Tiêu chí | Điểm (1–5) | Ghi chú |
|---|---|---|
| Máy quay | _Chưa chấm_ | Duyệt clip & contact sheet |
| Độ mượt | _Chưa chấm_ | Kiểm clip 24/30/60fps sau khi tắt `steppedTwos` |
| Tương tác | _Chưa chấm_ | Kiểm ngồi/nằm/cầm nắm thực tế |
| Chữ / biểu đồ | _Chưa chấm_ | Kiểm dấu tiếng Việt & `@impact` trên điện thoại |
| Bám kịch bản | _Chưa chấm_ | Đánh giá bộ đề kín |
