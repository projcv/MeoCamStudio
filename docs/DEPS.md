# Méo Cam Studio — Dependencies & Giả định

> Nguyên tắc: chỉ cài thư viện khi module dùng trực tiếp và tương thích với stack hiện tại (**React 19 + Three.js 0.187 + Vite 8 + Express + Vitest 5 + Zod 4**).

## Thư viện đang dùng trực tiếp
| Thư viện | Lý do | Trạng thái |
|---|---|---|
| `three` (`^0.187.0`) | Render 3D toon thuần tất định (có sẵn `OutlineEffect`, `CCDIKSolver`, `SkeletonUtils` trong `three/examples/jsm`) | Đã cài |
| `zod` (`^4.6.7`) | Validate schema kịch bản, ShotPlan, manifest, cấu hình QA | Đã cài |
| `vitest` (`^5.1.2`) | Unit test & full-library audit | Đã cài |
| `mp4-muxer` (`^5.2.2`) | Mux H.264 + AAC 48kHz MP4 (`fastStart: 'in-memory'`, tua mượt) từ WebCodecs | Đã cài |

## Các gói được đề xuất nhưng KHÔNG cài dư (lý do)
- `@remotion/*`, `@react-three/postprocessing`: dự án không dùng Remotion hay React Three Fiber (R3F); chuyển sang R3F/Remotion sẽ phải viết lại toàn bộ `StudioViewport3D.tsx` và phá demo đang chạy.
- `maath`: các hàm damping/easing thuần toán đã có sẵn trong `src/camera/ease.ts` và `studio-core/src/engine/CameraRig3D.ts`.
- `Rhubarb Lip Sync`: dự án đã dùng Vietnamese phoneme-to-viseme + RMS envelope 30fps từ WAV thật (`src/studio/lipSync.ts`) chạy offline, tất định, chính xác với tiếng Việt hơn Rhubarb (vốn tối ưu cho tiếng Anh).
- `ffmpeg` / `ffprobe`: tùy chọn cho pipeline video dài (`src/server/ffmpegService.ts`); trên máy hiện chưa cài binary `ffmpeg`, nên mặc định dùng WebCodecs MP4 + `src/studio/audioMixer.ts` (3-track -14 LUFS / -1.0 dBTP limiter).
