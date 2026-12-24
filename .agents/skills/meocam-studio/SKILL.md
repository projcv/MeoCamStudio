---
name: meocam-studio
description: Reference rules and architecture tokens for Méo Cam 3D Studio (V3 scenes, VieNeu-TTS, Karaoke TikTok captions, FFmpeg export, camera framing & FX2D limits).
---

# Méo Cam 3D Studio — Agent Skill Reference

> Chỉ tham chiếu TÊN token từ `studio-core/src/tokens/tokens.ts`; không chép giá trị cứng.

- Hình học nhân vật: `TOKENS.H`, `TOKENS.head`, `TOKENS.body`, `TOKENS.limb`, `TOKENS.ground`.
- Màu sắc & Toon: `TOKENS.colors`, `TOKENS.toon`, `PACK_PALETTES`.
- Camera & Shorts: `TOKENS.camera.presets16x9`, `TOKENS.camera.presets9x16`, `TOKENS.safeArea.short9x16`.
- Phụ đề & Âm thanh: `TOKENS.caption`, `TOKENS.mix`, `TOKENS.loudness`.
- Hợp đồng hành động: `TOKENS.moodActions`, `assertGrounded`, `seededRandom`.
- Hệ bối cảnh (Scene): **100% V3** (`src/scene/specs/index.ts` — `ALL_SCENE_SPECS_V3`, 37 cảnh chuẩn trong `CANONICAL_SCENE_IDS`).
- Hệ nhân vật (Rig): **`puppet_2d5`** (`src/puppet/`, `src/stage/`; `capsule_noodle` được map tường minh sang `puppet_2d5` kèm warning qua `resolveRigStyle` trong `studio-core/src/registry/enums.ts`).
- Giao diện Studio mới: `src/app/AppShell.tsx` (`#/script`, `#/voice`, `#/stage`, `#/qa`, `#/publish`, `#/library`, `#/dev/ui`); giao diện cũ giữ ở `?ui=old` cho đến khi duyệt P8-2.
- TTS & Giọng nói: `voice-engine/vieneu_voices.json` (26 mục `VieNeu-TTS-v3-Turbo` 48kHz); auto-assign **cố định không random** theo giới tính qua `src/studio/voiceAssigner.ts` (`randomize = false`, ưu tiên `★ featured 1→10` trên→dưới, hết `★` ưu tiên **Bắc → Nam → Trung**).
- Lip-Sync, Caption & Xuất Video: `src/studio/lipSync.ts` (9 visemes tiếng Việt + RMS envelope 30fps từ WAV thật, check `scriptSlug` + `text` chống dùng lại TTS cũ, tự thêm khoảng nghỉ đầu cảnh/đổi người/đổi shot); **Karaoke TikTok** trong `StudioViewport3D.tsx`; ưu tiên xuất MP4 qua **FFmpeg** (`src/server/ffmpegService.ts`, `h264_nvenc`/`libx264` + 48kHz AAC), mặc định bỏ watermark và tự xóa file tạm sau khi tải.
- Quy tắc Camera & FX2D:
  - **Không quay vào lưng người nói**: luôn giữ camera trong bán cầu trước mặt speaker (`dotFront >= 0.45`); với cảnh kết/độc thoại/livestream **không gắn `partner=`** để nhân vật không liên quan không lọt khung và MC luôn nhìn thẳng khán giả.
  - **`cam=reaction`**: ưu tiên biểu cảm khuôn mặt (`partnerBlend = 0`, khoảng cách gọn hơn, `targetY = 1.08`).
  - **Cảnh đông người (`extras=`, `partner=`)**: tự lùi máy theo `actorCount` và dùng `cam=establishing_wide` / `cam=readable_action`.
  - **FX2D trên đầu**: tối đa **1 icon duy nhất** mỗi lần (`STYLE.fx2d.maxConcurrentByTier = 1` ở mọi tier); **không dùng `dust_puff` dưới chân**.
  - **Hook 3 giây đầu (Shorts)**: câu `L001` ≤ 12 từ (< 3 giây), vào thẳng mâu thuẫn/câu hỏi gây tò mò.
  - **Đạo cụ đúng ngữ cảnh**: không tự ý chèn `drink(tea_cup)` / `drink(coffee_mug)` khi nhân vật đang đứng nói chuyện hoặc bối cảnh không có bàn/quán nước; chỉ dùng đạo cụ khi khớp trực tiếp lời thoại.
  - **Đoạn kết bắt buộc (Outro CTA)**: câu cuối cùng (`host_meocam`, không gắn `partner=`) phải đặt **câu hỏi tương tác theo chủ đề video** và **kêu gọi đăng ký kênh Méo Cam Studio để nhận thông báo video mới nhất**.
