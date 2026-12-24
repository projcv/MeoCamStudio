# GĐ4 — Báo cáo Mượt & Xuất video Offline (R10, R12)

```
Giai đoạn: GĐ4 — Mượt và xuất video
Đã sửa gốc nào (R#): R10 (tắt `steppedTwos` mặc định), R12 (ghi rõ `MediaRecorder` chỉ xem nháp; xuất chính thức offline từng frame qua FFmpeg/WebCodecs).
```

## 1. Thay đổi chính
- `src/App.tsx`: đổi mặc định `lookDev.steppedTwos` từ `true` → `false` (vẫn giữ nút `Twos` làm tùy chọn phong cách).
- `studio-core/src/export/sampling.ts`: module thuần `DEFAULT_STEPPED_TWOS = false`, `computeExactTotalFrames`, `sampleExportFrame` (tách `cameraTimeSec` luôn liên tục theo `t` giây và `poseTimeSec`), `analyzeCameraStepSmoothness`.
- `src/viewport/export/episodeVideoExporter.ts`: gắn nhãn rõ `[CHỈ XEM NHÁP / DRAFT PREVIEW ONLY]` cho đường dự phòng `MediaRecorder`.

## 2. Test mới & kết quả
- `tests/export/g4-smooth-export.test.ts`:
  - `steppedTwos` mặc định `false`.
  - Khi bật `steppedTwos: true` thủ công, `cameraTimeSec` vẫn liên tục.
  - Xuất 24/30/60fps đủ đúng số frame (`durationSec * fps`), `stalledPairs === 0`, tỷ lệ `maxStep/minStep < 1.5`.
  - Direct-seek trùng tuyệt đối với sequential sampling.

## 3. Còn tồn tại / chưa kiểm được
- Kiểm tra đồng bộ audio–video thực tế ≤ 1 frame và chấm điểm độ mượt bằng mắt sẽ thực hiện trên clip xuất FFmpeg ở GĐ7.
