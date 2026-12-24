# Báo cáo Nghiệm thu GĐ1 — Tách kiến trúc, một nguồn sự thật

## 1. Phạm vi & Kiến trúc mục tiêu
- **Giai đoạn**: GĐ1 — Tách kiến trúc, một nguồn sự thật.
- **Đường ống chuẩn hoá**:
  ```
  Kịch bản → parse → compileEpisodeTimeline(WorldTimeline, TextPlan) → evaluateCompiledTimeline(t) → render
                           └─ CompileDiagnostic[] có cấu trúc
  ```
- **Gốc lỗi đã xử lý trong GĐ1**:
  - **R1**: Tách khối monolithic `src/components/StudioViewport3D.tsx` (5,383 dòng → **582 dòng**, giảm 89.2%) thành các module trách nhiệm đơn rõ ràng:
    - `studio-core/src/director/` (`types.ts`, `compileTimeline.ts`, `evaluateFrame.ts`, `index.ts`)
    - `src/viewport/types.ts`
    - `src/viewport/director/StageEngineHost.ts`
    - `src/viewport/camera/viewportCameraControls.ts`
    - `src/viewport/interaction/interactionStageAdapter.ts`
    - `src/viewport/overlay/compositeOverlay2D.ts`
    - `src/viewport/export/episodeVideoExporter.ts`
  - **R2**: Gom toàn bộ mã nguồn `scene/`, `camera/`, `engine/` về một nguồn sự thật duy nhất tại `studio-core/src/`. Xoá sạch các bản trùng lặp (`src/scene`, `src/camera`, `src/engine`, `studio-core/test/scene`, `studio-core/test/camera`), cập nhật toàn bộ 35 file gọi, và làm sạch `exclude` trong `tsconfig.json` (chỉ giữ `["dist"]`).
  - **R9**: Loại bỏ hoàn toàn trạng thái ngầm xuyên khung hình gây sai lệch giữa phát tuần tự và nhảy thẳng đến khung `t`:
    - Bổ sung chế độ `pureDeterministic: true` + neo frame-0 tường minh (`shotAnchorFeetWorld`, `shotAnchorYawRad`, `previousShotDescriptor`) trong `CinematicCameraController`.
    - Loại bỏ lịch sử crossfade pose ngầm phụ thuộc thứ tự gọi (`lastAppliedPose` / `lastAppliedFrame`) trong `Actor3DRig.applyPose` — phát hiện trực tiếp nhờ kiểm thử so khớp pixel 100 khung ngẫu nhiên.
    - Đồng bộ cùng một đường `compileEpisodeTimeline → evaluateCompiledTimeline → evaluateDeterministicStageInteraction → CinematicCameraController({ pureDeterministic: true })` cho preview, still capture, MP4 export và `scripts/render-probe.ts`.

## 2. Số đo Trước (GĐ0) → Sau (GĐ1)

| Chỉ số | GĐ0 (Trước) | GĐ1 (Sau) | Trạng thái |
|---|---:|---:|---|
| Số dòng `src/components/StudioViewport3D.tsx` (R1) | 5,383 | **582** | PASS (< 800) |
| Số thư mục trùng lặp `scene/` + `camera/` + `engine/` (R2) | 5 | **0** | PASS |
| Số mục `exclude` loại trừ `studio-core/src/*` trong `tsconfig.json` (R2) | 2 | **0** | PASS |
| Max `springVsDirectMaxDeltaM` trên 16 lượt benchmark chuẩn (R9) | **16.6441 m** (16/16 lượt > 0) | **0.0000 m** (0/16 lượt > 0) | PASS |
| 100 khung ngẫu nhiên render trực tiếp vs tuần tự (camera/actor delta) | Không đạt (trôi tới 16.64m) | **0.0000 m** | PASS |
| 100 khung ngẫu nhiên render trực tiếp vs tuần tự (sai khác RGBA pixel) | 6,698 bytes trước khi gỡ state ở `Actor3D` | **0 bytes** (khớp tuyệt đối từng bit) | PASS |
| Số metric GĐ2–GĐ5 bị trôi trạng thái ngoài ý muốn so với GĐ0 | — | **0** | PASS |

### Chi tiết `springVsDirectMaxDeltaM` trên 16 lượt chạy chuẩn
| Benchmark | Aspect | GĐ0 (m) | GĐ1 (m) |
|---|---|---:|---:|
| `bench-01-eatery-roles` | 9x16 / 16x9 | 0.0229 / 0.0222 | **0.0000 / 0.0000** |
| `bench-02-classroom` | 9x16 / 16x9 | 1.5192 / 1.8589 | **0.0000 / 0.0000** |
| `bench-03-living-sit-lie` | 9x16 / 16x9 | 7.2121 / 7.2456 | **0.0000 / 0.0000** |
| `bench-04-street-walk-vehicle` | 9x16 / 16x9 | 1.1241 / 0.9420 | **0.0000 / 0.0000** |
| `bench-05-monologue` | 9x16 / 16x9 | 4.3346 / 4.2711 | **0.0000 / 0.0000** |
| `bench-06-group-4` | 9x16 / 16x9 | 2.5188 / 3.0839 | **0.0000 / 0.0000** |
| `bench-07-explainer-charts` | 9x16 / 16x9 | 0.2256 / 1.1940 | **0.0000 / 0.0000** |
| `bench-08-fast-action` | 9x16 / 16x9 | 16.1144 / 16.6441 | **0.0000 / 0.0000** |

## 3. Bộ test mới & trạng thái kiểm tra
- `tests/architecture/g1-architecture.test.ts`: **4/4 PASS** (kiểm tra 0 thư mục trùng, `tsconfig.json` sạch, `StudioViewport3D.tsx < 800 dòng`, `compileEpisodeTimeline → evaluateCompiledTimeline` thuần hàm, và **100 khung ngẫu nhiên** trên 4 kịch bản × 25 khung ở cả 9:16 và 16:9 đạt `0.000m` & `0 bytes` sai khác pixel).
- `tests/baseline/g0-red-baseline.test.ts`: **9/9 PASS** (cập nhật xác nhận R9 `springVsDirectMaxDeltaM <= 0.0001m` đã XANH; toàn bộ lỗi GĐ2–GĐ5 gồm R3/R4, R5/R6, R7, R8, R13/R14, R18/R24, R19 vẫn báo ĐỎ đúng kỳ vọng).
- Toàn bộ test suite (`npm test`): **36/36 file PASS, 219/219 test PASS**.
- Build & Typecheck: `tsc --noEmit` (0 lỗi) và `vite build` (PASS).

## 4. Artefact & Contact sheets
- Báo cáo GĐ1: `docs/architecture/g1-report.md`
- Dữ liệu probe GĐ1 (16 lượt chuẩn): `product/architecture/g1/render-probe-summary.json`
- 16 contact sheets RGB + ID-mask GĐ1: `product/architecture/g1/probe_*_{9x16,16x9}.png`
- Dữ liệu gốc GĐ0 giữ nguyên để đối chiếu: `product/baseline/g0/render-probe-summary.json`

## 5. Còn tồn tại / Chưa kiểm được
- Toàn bộ gốc lỗi thuộc GĐ2–GĐ7 (R3/R4 diễn viên nhảy giữa cảnh, R5/R6 ngồi lơ lửng, R7 đạo cụ lơ lửng, R8 nhịp camera dừng-khởi động, R12 bỏ MediaRecorder, R13/R14 chữ/diagram, R18/R22/R23/R24 camera & OTS, R19 nằm xuyên giường, R27/R28 tương tác) cố ý giữ nguyên hành vi ở GĐ1 để xử lý sạch từng giai đoạn tiếp theo.
- `StageEngineHost.ts` hiện gom toàn bộ host WebGL (Stage + Character Workshop + Scene Studio V3); có thể chia nhỏ tiếp theo từng mode khi nâng cấp WorldState/Director ở GĐ2–GĐ3.
- Workspace chưa khởi tạo `.git`, nên chưa thể tạo nhánh/commit riêng cho GĐ1.
