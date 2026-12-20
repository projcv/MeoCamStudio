# Méo Cam Studio — Kiểm toán Kỹ thuật (AUDIT)

> **Lưu ý kiến trúc**: Dự án hiện dùng **React 19 + Three.js thuần + Vite + Express + VieNeu-TTS v3turbo + WebCodecs (`mp4-muxer`) / `ffmpegService.ts`** với vòng lặp khung hình tất định (`renderDeterministicFrame(frame)`), **không** dùng Remotion/R3F. Toàn bộ hợp đồng kỹ thuật được áp trực tiếp lên kiến trúc Three.js thuần để không phá demo đang chạy.

## 1. Nguyên nhân gốc của 6 lỗi đã quan sát

| # | Lỗi quan sát | Nguyên nhân gốc | Cách khắc phục ở tầng hệ thống |
|---|---|---|---|
| 1 | Mất mặt nhân vật (1/21 khung thấy mặt, icon cảm xúc lơ lửng) | `StudioViewport3D` từng bám `primaryActor.root.position.y` và `getHeadTopWorldPos()` động; camera `ots`/solo lệch yaw (`postDot < 0.78`), hoặc nhân vật ngồi/xoay không hướng về camera. | Ghim tripod `stableFeetY = 0` + `stableHeadTopY` cố định; siết frontal safeguard solo lên `postDot >= 0.97`; neo FX2D theo anchor đầu nhân vật; validate `headTop`/framing qua `qa.config.ts` + Framing Solver. |
| 2 | Camera đứng yên 91%, shot dài 21s hoặc cắt dồn >3 lần/giây | `pipeline/planner.ts` gom nhiều dòng thoại thành 1 shot tới `8.0s` mà không tự tách câu dài tại ranh giới từ (`timings.lines[].words`); một số camera preset không có chuyển động push-in/dolly nhẹ. | Bổ sung bộ tách shot tự động theo timestamp từ trong `pipeline/planner.ts` + kiểm tra tự động trong `pipeline/qaPreRender.ts` (`maxStaticShotSec: 4.0`, `maxMovingShotSec: 7.0`, `maxCutsPer1s: 3`, `maxCutsPer5s: 6`, `maxStaticCameraRatio: 0.35`). |
| 3 | Outro 9s đứng yên, mascot bị cắt đầu | Câu kết dài bị gộp 1 shot tĩnh duy nhất; `reaction` thiếu headroom margin ở tỷ lệ `9:16`. | Đảm bảo outro/CTA có tối thiểu 2 shot + push-in nhẹ và mascot nhìn thẳng ống kính (`postDot >= 0.97`). |
| 4 | Loudness `-11.3 LUFS`, LRA `2.0`, true peak `+0.7 dBFS` | Bản cũ xuất audio trực tiếp bằng `MediaRecorder` / `OfflineAudioContext` chưa qua soft limiter & chuẩn hóa LUFS. | Dự án đã có `src/studio/audioMixer.ts` (3-track: voice `-14 LUFS`, SFX `-8 dB`, BGM ducking `-11 dB`, soft limiter ceiling `0.891` = `-1.0 dBFS`). Đưa ngưỡng chuẩn hóa vào `qa.config.ts` và thêm test hồi quy. |
| 5 | Răng cưa viền áo, moiré thảm, mèo lộ khối trụ khi cận cảnh | Một số asset low-poly chưa có ràng buộc cỡ shot tối thiểu (`allowedShotSizes`); độ phân giải xuất cũ chỉ `720×1280`. | Nâng xuất mặc định lên **Full HD `1080×1920` @ `30fps`**, bitrate `8 Mbps`; khai báo ngưỡng `allowedShotSizes` cho asset low-poly trong `qa.config.ts`. |
| 6 | Phụ đề đè lên chủ thể | Vị trí phụ đề dọc `9:16` cố định ở một vùng mà chưa kiểm tra vùng UI nền tảng (`đáy 20%`, `đỉnh 10%`) và bounding box mặt. | Khai báo vùng an toàn phụ đề trong `qa.config.ts` (`topSafePct`, `bottomSafePct`, `maxLines: 2`) và kiểm tra tự động trong Pre-Render Validator / Karaoke Caption. |

## 2. Những phần đã chạy tốt (giữ nguyên, không viết lại)
- Schema Zod cho kịch bản, manifest, shot plan (`studio-core/src/schemas/`).
- Hệ bối cảnh V3 thống nhất (**27/27 cảnh PASS** `scene.test.ts` B-G1…B-G9).
- Camera Solver (`src/camera/solveShot.ts`, `camera.test.ts` K-G1…K-G12).
- 3-track audio mixer tất định (`src/studio/audioMixer.ts`, `export-audio-transitions.test.ts`).
- VieNeu-TTS v3turbo 48kHz (26 giọng + auto-assign theo giới tính ưu tiên `★` → Bắc/Nam/Trung).
- WebCodecs H.264 + AAC 48kHz MP4 exporter (`src/studio/mp4Exporter.ts`, `fastStart: 'in-memory'`).
- Karaoke captions tùy biến (`src/studio/karaokeCaption.ts`).
