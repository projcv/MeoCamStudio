# MÉO CAM 3D STUDIO — KẾ HOẠCH XÂY DỰNG TỪ ĐẦU ĐẾN CUỐI (DÀNH CHO AGENT)

> Tài liệu này là **hợp đồng làm việc** giữa chủ dự án và agent. Agent đọc hết tài liệu trước khi viết dòng code đầu tiên, rồi thực hiện tuần tự từng Milestone. Không có phiên bản cũ nào cần tham chiếu.

**Sản phẩm:** chương trình dòng lệnh + thư viện dựng phim hoạt hình lai 3D-2D Toon từ một file kịch bản `script.md`, tự động ra:
- Video **FULL 16:9** (1920×1080, 30fps, 5–8 phút)
- **Shorts 9:16** (1080×1920, 30fps, 35–55 giây), 4–5 clip cắt từ mỗi tập
- Gói đăng tải (tiêu đề, mô tả, thumbnail, báo cáo QA)

**Kênh:** Méo Cam Studio — 5 mảng nội dung: Kể chuyện | Giải thích | Văn học | Lịch sử | Đời thường. Tên kênh/thương hiệu chỉ nằm trong `config/channel.config.json`, không hardcode trong code.

---

## 0. LUẬT VẬN HÀNH CỦA AGENT (BẮT BUỘC)

1. **Một task = một commit.** Thông điệp commit: `M<số>-T<số>: <việc đã làm>`. Không gom nhiều task vào một commit.
2. **Không sang task kế khi lệnh nghiệm thu của task hiện tại chưa pass.** Lệnh nghiệm thu được ghi ngay dưới mỗi task. Nếu fail 3 lần liên tiếp cùng một nguyên nhân: dừng, ghi vào `docs/BLOCKERS.md` (hiện tượng, đã thử gì, đề xuất), rồi báo cho chủ dự án.
3. **Không mở rộng phạm vi.** Chỉ làm đúng thứ có trong tài liệu. Ý tưởng thêm ghi vào `docs/BACKLOG.md`, không làm.
4. **Khi tài liệu chưa nói rõ:** chọn phương án đơn giản nhất phù hợp mục 2 (Mặc định đã chốt), ghi 5 dòng vào `docs/decisions/NNN-<tên>.md` (bối cảnh, lựa chọn, lý do, hệ quả), rồi tiếp tục. Chỉ hỏi chủ dự án ở các **Điểm duyệt (Checkpoint)** ghi trong mục 10.
5. **Giao thức chống mất tiến độ (quan trọng):** ngay sau mỗi commit, cập nhật `docs/PROGRESS.md` theo mẫu ở mục 12. Khi bắt đầu một phiên làm việc mới, việc đầu tiên là đọc `docs/PROGRESS.md` và tài liệu này, rồi làm tiếp từ task `NEXT`. Nếu sắp hết hạn mức (quota), dừng ở ranh giới task, commit, cập nhật PROGRESS, liệt kê rõ việc đã kiểm và việc còn lại.
6. **Tất định (deterministic) là tiêu chí cứng cho mọi thứ được render:** cấm `Math.random()`, `Date.now()`, `new Date()` trong code chạy lúc render. Dùng `seededRandom(seed)` với seed = `characterId + shotId`. Cùng input phải ra cùng khung hình.
7. **Không magic number.** Mọi hằng số hình học/màu/thời lượng nằm trong `studio-core/src/tokens/` (mục 5.1). Component chỉ import token.
8. **TypeScript strict, không `any`.** Mọi file dữ liệu vào/ra đi qua schema Zod (mục 5). Python có type hint và chạy `ruff` + `mypy` (hoặc `pyright`).
9. **Không commit** file nhạy cảm hoặc nặng: token OAuth, API key, `.mp4`, `.wav` lớn, `out/`, `.cache/`. Cấu hình `.gitignore` ở M0.
10. **Ghim phiên bản:** `package.json` dùng version cố định (không `^`, `~`), `requirements.txt` dùng `==`. Mọi gói `@remotion/*` phải cùng một version. Ghi phiên bản đã dùng vào `docs/versions.md` ở M0.
11. **Báo cáo cuối mỗi Milestone** theo mẫu ở mục 12.

---

## 1. PHẠM VI

**Trong phạm vi:** engine 3D Toon, nhân vật Actor3D, diễn xuất, camera/ánh sáng, giọng đọc TTS, phụ đề, SFX/BGM, planner shot, render theo shot có cache, QA tự động, đóng gói đăng tải, pack nội dung Kể chuyện (MVP đầy đủ), khung mở rộng pack, tập Pilot.

**Ngoài phạm vi (đưa vào BACKLOG):** giao diện đồ họa (GUI), AI tự viết kịch bản, nhân bản giọng người thật, render đám mây, nhiều ngôn ngữ, 4 pack còn lại (chỉ làm khung và quy trình thêm pack ở M10).

**Tự động đăng YouTube** là tùy chọn ở M9; mặc định là xuất gói đăng tải để chủ dự án đăng tay.

---

## 2. MẶC ĐỊNH ĐÃ CHỐT (đổi được trong `config/studio.config.json`)

| Hạng mục | Mặc định | Ghi chú |
|---|---|---|
| Nhịp sản xuất | **1 FULL/tuần + 4–5 Shorts**, đăng 1 Short/ngày; chỉ lên 2 Short/ngày khi kho Shorts dựng sẵn ≥ 3 tuần | |
| Mảng Lịch sử | **Top 5** (5 mục × 65–75s ≈ 5,5–6,3 phút) | Top 10 ≈ 11–12 phút, vượt khung FULL |
| Thứ tự pack | 1 Kể chuyện → 2 Giải thích → 3 Đời thường → 4 Lịch sử → 5 Văn học | |
| Máy render chuẩn | Laptop Acer Nitro 5, GPU GTX 1650 (4GB VRAM), Windows | Giả định; agent đo thực tế ở M0 và ghi `docs/render-env.md` |
| Giọng chính | VieNeu-TTS v3 Turbo, 48000 Hz, chạy cục bộ | Phải kiểm giấy phép ở M0 |
| Giọng dự phòng | Một TTS đám mây có giấy phép thương mại rõ ràng và có giọng tiếng Việt, chọn cái chủ dự án đã có API key | Qua interface chung `TtsProvider` |
| Căn thời gian từng từ | WhisperX/faster-whisper (word timestamps); dự phòng: chia theo ký tự trong từng câu | Pipeline không được dừng vì thiếu forced alignment |
| Nhạc nền, SFX | Chỉ nguồn có giấy phép thương mại (CC0 hoặc license rõ); mỗi file có dòng trong catalog kèm `license` và `source_url` | |
| Nhân sự | 1 chủ dự án + agent | |
| Render | Remotion Node API (bundle một lần, render theo shot), `--gl=angle` trên Windows | |

---

## 3. RÀNG BUỘC KỸ THUẬT VÀ NGÂN SÁCH HIỆU NĂNG

### 3.1. Công nghệ
Remotion 4, `@remotion/three`, React Three Fiber, Three.js, `@remotion/captions`, Zod, Vitest, TypeScript strict · Python 3.10+ (voice-engine) · FFmpeg · Node LTS.

### 3.2. Phép toán khung hình
7 phút × 60 × 30 = **12.600 khung**. Mọi ngân sách bên dưới tính từ con số này.

### 3.3. Ngân sách hiệu năng (đặt tạm, **hiệu chỉnh ở M0 theo số đo thật**)
| Hạng mục | Ngân sách | Cách kiểm |
|---|---|---|
| Tốc độ render hiệu dụng bản chính | **≥ 1,0 khung/giây** (video 7 phút ≤ ~3,5 giờ); sàn cứng 0,5 khung/giây (≤ 7 giờ) | `npm run perf` |
| 1 ảnh tĩnh 1080p | ≤ 25 giây | `npm run perf` |
| Preview 1 shot 5 giây (scale 0.5, 15fps) | ≤ 60 giây | `npm run perf` |
| Draw call mỗi cảnh | ≤ 400; đám đông/cỏ/đá dùng `InstancedMesh` | `renderer.info` trong test |
| Đèn có bóng | ≤ 1 directional (shadow map 2048) + 1 phụ (1024) | assert trong `LightingRig3D` |
| Texture trang phục | `CanvasTexture` 512², tạo **một lần**, cache theo `characterId+outfit` | test |
| Geometry | `useMemo`; viền Inverted-Hull dùng chung geometry với mesh chính | review |

### 3.4. Ba mức chất lượng (`quality tier`) — cơ chế cứu hiệu năng
| Tier | Bóng | Viền | Dùng khi |
|---|---|---|---|
| `high` | shadow map thật | Inverted-Hull | bản chính nếu đạt ngân sách |
| `mid` | **bóng tiếp xúc giả** (blob shadow dưới chân/prop) | Inverted-Hull | **mặc định dự kiến cho GTX 1650** |
| `low` | blob shadow | viền hậu kỳ đơn giản hoặc bỏ | preview nhanh |

M0 chọn tier mặc định bằng số đo: tier cao nhất đạt ngân sách 3.3. Ghi ADR.

### 3.5. Chiến lược render (chống lãng phí)
1. **Bundle một lần**, dùng API `selectComposition` + `renderMedia` cho từng shot trong cùng một tiến trình (không gọi CLI mới cho mỗi shot).
2. **Mỗi shot là một chunk video không tiếng** (`H.264`, cùng tham số cho mọi chunk) lưu ở `episodes/<slug>/.cache/chunks/<shot_id>_<hash>.mp4`.
3. `hash = sha256(shot JSON + line text + version asset trong manifest + hash thư mục engine + hash tokens + quality tier)`. Hash không đổi → dùng lại chunk.
4. Ghép chunk bằng FFmpeg concat (`-c copy`). Nếu có lỗi chuyển cảnh/màu, dự phòng: mã hóa lại `crf 18` toàn bộ.
5. **Âm thanh trộn một lần cho cả tập** (không nhét tiếng vào chunk, tránh tiếng "tách" ở mối nối), rồi mux vào video đã ghép.
6. Preview 3 bậc: (a) contact sheet ảnh tĩnh → (b) preview scale 0.5/15fps → (c) bản chính. Chỉ lên bậc sau khi bậc trước pass.
7. `--concurrency` không hardcode: đo 1/2/3/4 ở M0, ghi kết quả vào `render-env.md`. Với WebGL trên GPU 4GB, nhiều tab Chromium dễ tranh VRAM làm chậm hơn.

---

## 4. CẤU TRÚC KHO MÃ NGUỒN

```text
meocam-3d-studio/
├── config/
│   ├── channel.config.json        # tên kênh, màu thương hiệu, handle, hashtag mặc định
│   └── studio.config.json         # quality tier mặc định, concurrency, đường dẫn, TTS provider
├── studio-core/
│   ├── src/
│   │   ├── tokens/                # tokens.ts, palettes.ts  (NGUỒN SỰ THẬT DUY NHẤT)
│   │   ├── schemas/               # Zod: Script, Timings, ShotPlan, PackManifest, Catalog, Config
│   │   ├── engine/
│   │   │   ├── ToonMesh.tsx
│   │   │   ├── Actor3D.tsx
│   │   │   ├── actions/           # 1 file / hành động, hàm thuần (frame, params) → pose
│   │   │   ├── CameraRig3D.tsx
│   │   │   ├── LightingRig3D.tsx
│   │   │   ├── WordPopCaptions.tsx
│   │   │   ├── ShotRunner.tsx     # đọc shot-plan.json → dựng Sequence theo shot
│   │   │   └── random.ts          # seededRandom
│   │   ├── packs/<pack-id>/       # manifest.json + environments/ + props/ + crowd/
│   │   ├── templates/             # LongForm16x9.tsx, HighlightShort9x16.tsx
│   │   └── Root.tsx               # đăng ký composition
│   ├── public/audio/{sfx,bgm}/    # + sfx-catalog.json, bgm-catalog.json
│   └── test/                      # vitest + ảnh tĩnh chuẩn (golden stills)
├── voice-engine/
│   ├── providers/                 # vieneu.py, cloud_fallback.py, base.py (TtsProvider)
│   ├── generate_voice.py
│   ├── align.py                   # forced alignment + fallback chia theo ký tự
│   ├── profiles.json
│   ├── pronunciation-map.json
│   └── tests/
├── pipeline/                      # TypeScript: các bước ep:* (mục 7), mix, concat, qa, package
├── episodes/<slug>/
│   ├── script.md
│   ├── timings.json               # sinh tự động
│   ├── shot-plan.json             # sinh tự động, sửa tay được (xem `locked`)
│   ├── audio/                     # line WAV, mix.wav (cache, không commit)
│   ├── .cache/chunks/
│   └── qa/                        # contact-sheet, muted-preview, qa-report.md, qa-report.json
├── product/<slug>/                # đầu ra cuối (không commit mp4)
├── automation/                    # M9, tùy chọn; secrets/ nằm trong .gitignore
├── docs/                          # PROGRESS.md, BLOCKERS.md, BACKLOG.md, decisions/, versions.md,
│                                  # render-env.md, style-bible.md, spike-report.md, pilot-retro.md
└── .agents/skills/meocam-studio/SKILL.md   # chỉ tham chiếu TÊN token, không chép giá trị
```

Lệnh chuẩn (agent không gõ lệnh Remotion rời, luôn qua npm script):
```
npm run validate                      # mọi schema + catalog + manifest
npm run still   -- <CompId> <frame>
npm run studio
npm run perf                          # đo ngân sách mục 3.3
npm run verify  -- M<n>               # chạy toàn bộ nghiệm thu của Milestone
npm run ep:new     -- <slug> --pack <id>
npm run ep:voice   -- <slug>
npm run ep:plan    -- <slug>
npm run ep:sheet   -- <slug>          # contact sheet
npm run ep:preview -- <slug> [--shot S012]
npm run ep:render  -- <slug> [--shot S012] [--tier mid]
npm run ep:qa      -- <slug>
npm run ep:package -- <slug>
npm run ep:build   -- <slug>          # voice → plan → validate → sheet → render → mix → qa → package
```

---

## 5. HỢP ĐỒNG DỮ LIỆU VÀ TOKEN

### 5.1. Design Tokens (giá trị khởi tạo; mọi nơi import tên token)
| Token | Giá trị khởi tạo |
|---|---|
| `H` | 1.0 (đường kính dọc đầu), bán kính 0.50 |
| `colors.head` | `#f8f7f2` |
| `colors.angry` | `#7b3fe4` |
| `colors.outline` | `#1f1a18` (≈ 4% chiều rộng đầu) |
| `colors.captionAccent` | `#ffd84a` |
| `body.standard` | 1.22H × 0.78H; biến thể `belly_chief` 1.08H, `elder` 1.12H lean 0.08, `woman_tuthan` |
| `limb.armRadius` / `limb.legRadius` | 0.029 / 0.035 |
| `camera.pullBackFrames` | 15–32 |
| `camera.crossDissolveFrames` | 6–10 |
| `caption.yRatio` | 0.68 chiều cao khung; 1–2 từ/nhịp; tối thiểu hiển thị 6 khung/nhóm |
| `mix.vo` / `mix.sfx` / `mix.bgm` | 1.0 / 0.35–0.55 / 0.35 (đã duck 6–10 dB khi có VO) |
| `loudness.targetLUFS` | −15 (dung sai ±1); `truePeakMax` −1 dBTP |
| `safeArea.short9x16` | chừa ≈ 20% đáy và 15% cạnh phải cho giao diện Shorts |
| `shot.minSec` / `shot.maxSec` | 2.5 / 8 |

### 5.2. `script.md`
```markdown
---
slug: lao-hac-pilot
title: "..."
pack: storytelling
formats: [long_16x9, short_9x16]
rights: public_domain        # public_domain | licensed | original
sources: ["..."]             # bắt buộc với Lịch sử / Giải thích
target_duration_sec: 420
highlights:                  # đoạn cắt Shorts
  - { id: h1, from: L010, to: L024 }
---
## @scene corridor_night
{#L001 mood=dramatic speaker=narrator visual=oil_lamp,wooden_door action=walk} Câu thoại hiển thị...
{#L002 mood=sad visual=letter action=hold} Câu tiếp theo, [thở dài] có thể kèm thẻ cảm xúc.
```
Quy tắc phân tích:
- `{#Lxxx ...}` bắt buộc ở đầu mỗi câu; `id` duy nhất, **không đánh lại số khi chèn**.
- `mood` thuộc `dramatic | intense | sad | witty | neutral`, kế thừa từ câu trước nếu bỏ trống; `speaker` mặc định `narrator`.
- `visual` (danh sách id asset trong manifest pack) là **bắt buộc** (hoặc `visual=host`).
- `@scene <env_id>` đặt bối cảnh cho các câu bên dưới.
- Thẻ cảm xúc inline chỉ hợp lệ nếu có trong `voice-engine/profiles.json → supported_tags`; thẻ lạ làm `validate` fail (tránh TTS đọc to chữ trong ngoặc).
- Phụ đề lấy từ văn bản hiển thị gốc, **không** lấy từ chuỗi đã qua `pronunciation-map`.

### 5.3. `timings.json`
```json
{ "version": 1, "audio_sr": 48000, "total_sec": 418.2,
  "lines": [ { "id":"L001", "wav":"audio/L001.wav", "start":0.40, "end":3.12,
     "words":[ {"w":"Câu","s":0.40,"e":0.62} ], "align":"forced|proportional" } ] }
```

### 5.4. `shot-plan.json`
| Trường | Ý nghĩa |
|---|---|
| `shot_id` | `S001`…; ổn định, không đánh lại |
| `time` | `{ start_sec, end_sec, start_frame, end_frame }` (giữ cả hai để tránh sai số làm tròn) |
| `line_ids` | liên kết `script.md`, không chép lời |
| `env`, `required_visual`, `assets` | id trong manifest pack |
| `camera_intent` | enum: `establishing_wide | readable_action | reaction | insert | reveal_pullback | orbit | ots | low_angle | high_angle` |
| `mood`, `action` | `action` thuộc bộ cho phép của `mood` (bảng ở 6.2) |
| `sfx` | danh sách `{ id, at_frame }` |
| `locked` | `true` thì `ep:plan` **không bao giờ ghi đè** shot này |
| `status` | `Pending | Pass | Fix` |
| `gates` | `{ g1..g9: pass|fix|pending|n/a }` |
| `fix_note`, `fixed_in_commit` | truy vết |

### 5.5. `manifest.json` của pack
```json
{ "id":"storytelling","status":"mvp|complete","palette":"...","lighting_preset":"...",
  "environments":[{"id":"corridor_night","version":1}],
  "hero_props":[{"id":"oil_lamp","version":1,"grip":"hand_r"}],
  "crowd":["passerby_a"], "sfx_tags":["door_creak","wind"] }
```
Định nghĩa trạng thái: **MVP** ≥ 3 bối cảnh, ≥ 5 hero prop, ≥ 3 nhân vật nền, 1 preset ánh sáng, vượt Gate 4 bằng 3 ảnh tĩnh cỡ điện thoại. **Complete** ≥ 6 bối cảnh, ≥ 12 hero prop, ≥ 8 nhân vật nền, ≥ 2 preset ánh sáng, đủ prop cho 3 tập mẫu.

### 5.6. Catalog âm thanh
`sfx-catalog.json` / `bgm-catalog.json`: mỗi mục `{ id, file, tags[], duration_sec, loudness_lufs, source_url, license, license_proof }`. `validate` fail nếu thiếu `license` hoặc file không tồn tại.

---

## 6. ĐẶC TẢ ENGINE

### 6.1. `ToonMesh.tsx`
- `MeshToonMaterial` + gradient map 3 dải (`DataTexture`, `NearestFilter`) tạo **một lần**, dùng chung.
- Viền Inverted-Hull (`BackSide`, `colors.outline`): độ dày bù theo khoảng cách camera để nét viền ổn định khi Pull-Back/Orbit. Test bằng 3 ảnh tĩnh ở 3 khoảng cách, độ dày viền trên màn hình lệch ≤ 25%.
- Cờ shadow/viền theo `quality tier` (mục 3.4); blob shadow là component riêng.

### 6.2. `Actor3D.tsx` và hành động
- Hình khối: đầu ellipsoid `scale [1.08, 1.0, 0.96]`, decal mặt cong, thân `LatheGeometry`, tay/chân `TubeGeometry`, kích thước lấy từ tokens.
- Trạng thái hành động: `idle | talk | walk | push_cart | eat | shock_jump | wave | laugh_bounce | point | cry | neutral | hold | carry`. Mỗi hành động là **hàm thuần** `(frame, params) → pose`, mỗi hành động một file, mỗi file có test ảnh tĩnh ở frame mẫu.
- `assertGrounded(pose)`: điểm thấp nhất của chân ≈ `y=0` (± `groundTolerance` trong tokens) tại các frame mẫu.
- Chớp mắt: seeded theo `characterId`. Khẩu hình: `isTalking` suy ra từ `timings.json`, mở miệng 5 nhịp/giây, im lặng thì đóng miệng.
- Prop cầm tay: API `<Actor3D holding="oil_lamp">` gắn vào `handGroup`; cấm đặt prop độc lập trùng vị trí tay (assert).
- Bảng `mood → hành động được phép` nằm trong tokens; `ep:plan` chỉ chọn trong bộ này, `validate` fail nếu vi phạm. Ví dụ `sad ∈ {cry, neutral, idle, hold, walk(chậm)}`.
- **Host Méo Cam:** nhận diện cố định (màu, phụ kiện, tỷ lệ) mô tả trong `docs/style-bible.md` ở M1; mỗi tập có still tham chiếu để so khớp.

### 6.3. `CameraRig3D.tsx` và `LightingRig3D.tsx`
- Mỗi preset camera là dữ liệu `{ position, target, fov, duration, easing }` trong tokens, kèm bản 9:16 riêng (framing riêng, **không** cắt từ 16:9).
- Chuyển cảnh: Pull-Back, Cross-Dissolve, Orbit, OTS.
- Ánh sáng: preset theo pack và thời điểm; tuân thủ giới hạn đèn có bóng (3.3).

### 6.4. `WordPopCaptions.tsx`
- Dữ liệu từ `timings.json` qua `@remotion/captions`; nhóm 1–2 từ, **không tách** cụm cố định (tên riêng, "Méo Cam", số kèm đơn vị).
- Chữ trắng/vàng, viền đen dày; ở 9:16 nằm trong safe area.
- Kiểm tra tương phản bằng ảnh tĩnh trên nền sáng nhất của pack.

### 6.5. `ShotRunner.tsx`
Đọc `shot-plan.json`, dựng mỗi shot thành `Sequence` với: env, actor(s), action, camera, lighting, caption, hiển thị lỗi vi phạm mood↔action dưới dạng cảnh báo build.

### 6.6. Planner (`ep:plan`)
Quy tắc xác định (cùng input → cùng output):
1. Gom câu thành shot: mỗi shot 2.5–8s; ngắt khi đổi `@scene`, đổi `mood`, hoặc vượt `shot.maxSec`.
2. `camera_intent`: shot đầu mỗi scene là `establishing_wide`; các shot sau xoay vòng trong enum, bảo đảm Gate 3.
3. `action`: lấy từ `action=` của câu; thiếu thì chọn theo bảng mood.
4. `required_visual`: hợp của `visual=` các câu trong shot.
5. Shot có `locked:true` giữ nguyên; khi chèn câu mới, tạo `shot_id` mới, không đánh lại số.
6. Với Shorts: sinh `shot-plan.short-<id>.json` từ `highlights`, dùng camera 9:16 và safe area.

---

## 7. PIPELINE TỪ ĐẦU ĐẾN CUỐI (cho mỗi tập)

| Bước | Lệnh | Đầu vào → Đầu ra | Cache |
|---|---|---|---|
| 1 | `ep:new` | pack + slug → khung thư mục, `script.md` mẫu hợp lệ | |
| 2 | (người) | viết `script.md` | |
| 3 | `validate` | schema, id câu, visual tồn tại, thẻ cảm xúc, `rights`, catalog | |
| 4 | `ep:voice` | script → `audio/Lxxx.wav` + `timings.json` | hash `text+mood+profile+version` |
| 5 | `ep:plan` | script + timings → `shot-plan.json` (+ bản Shorts) | |
| 6 | `ep:sheet` | shot-plan → contact sheet ảnh tĩnh cỡ điện thoại; Gate 3, 4 (auto phần đo được) | |
| 7 | `ep:preview` | shot → mp4 scale 0.5/15fps | |
| 8 | `ep:render` | shot-plan → chunks → concat | hash chunk (3.5) |
| 9 | (nội bộ) | trộn âm thanh: VO + SFX theo `sfx` + BGM duck → `mix.wav` (loudnorm 2 lượt) → mux | |
| 10 | `ep:qa` | chạy Gate 1–9 → `qa-report.md/json` | |
| 11 | `ep:package` | `product/<slug>/` đặt tên theo quy ước, thumbnail, tiêu đề/mô tả/tag, `release-note.md` | |

**Quy trình sửa lỗi:** `qa-report` liệt kê shot `Fix` kèm lý do và timestamp → sửa → `ep:render --shot Sxxx` → `ep:qa` chạy lại gate liên quan → shot thành `Pass`. Chỉ shot đổi hash mới render lại.

**Quy ước đặt tên:** `product/<slug>/<slug>_full_16x9_v<N>.mp4`, `<slug>_short<k>_9x16_v<N>.mp4`, `<slug>_thumb_1280x720.png`. Mỗi bản phát hành gắn tag git `ep-<slug>-v<N>`; `release-note.md` ghi commit hash, phiên bản engine, thời gian render.

---

## 8. VOICE ENGINE

1. `TtsProvider` (Python ABC): `synthesize(text, profile) -> wav_path`. Provider chính `vieneu`, dự phòng `cloud_fallback`. Chọn qua `studio.config.json`.
2. `profiles.json`: 4 hồ sơ `meocam_dramatic | intense | sad | witty`, chứa `temp, top_k=40, top_p=0.95, silence_p=0.08, seed` và `supported_tags`. Seed cố định để tái lập.
3. `generate_voice.py`: tách câu theo `{#Lxxx}` → áp `pronunciation-map.json` vào **bản sao** chuỗi TTS → sinh từng câu → cache theo hash → chuẩn hóa (peak ≤ −1 dBFS, mức câu nhất quán) → ghép với khoảng lặng theo dấu câu/mood → `timings.json`. Chỉ sinh lại câu đã đổi.
4. `align.py`: forced alignment cấp từ; nếu thất bại thì `align:"proportional"` (chia theo số ký tự trong khoảng của câu) và cảnh báo. Tổng thời lượng sau ghép khớp `timings.json` ± 50 ms.
5. `pronunciation-map.json`: `{ "pattern": "Méo Cam", "tts": "...", "scope": "tts_only", "case": "insensitive" }`. `tests/pronunciation_cases.json` ghi câu → cách đọc kỳ vọng; thêm mục mới mỗi khi gặp từ đọc sai.
6. Giọng dự phòng đám mây là lối thoát chính thống. Dịch vụ không chính thức/không rõ điều khoản **cấm dùng** cho video công khai.

---

## 9. 9 CỔNG QA — PHẦN LỚN TỰ ĐỘNG

| Gate | Loại | Kiểm tra | Ngưỡng Pass |
|---|---|---|---|
| G1 Hợp đồng hình ảnh | Auto + duyệt still | Mỗi `line_id` có `required_visual` hiện diện trong shot; shot `talk` liên tiếp > 8s phải có ghi chú lý do | 100% câu có visual |
| G2 Chất lượng Toon | Manual (checklist, chỉ khi có prop/nhân vật **mới**) | Ở cỡ ~390px: ≥ 3 lớp hình khối, silhouette đọc được, có viền | 100% hero prop mới đạt |
| G3 Đa dạng góc máy | **Auto** | So shot liền kề (loại, fov, cao độ, hướng) | không có 2 shot liền kề trùng cả 4 yếu tố; không quá 2 shot liên tiếp cùng loại |
| G4 Still cỡ điện thoại | Auto + duyệt | Contact sheet; đo tương phản vùng sau đầu so với mặt; checklist nét viền, hướng sáng, bóng tiếp xúc | mọi shot Pass; tương phản ≥ ngưỡng trong tokens |
| G5 Xem tắt tiếng | Manual lấy mẫu | Preview tắt tiếng các shot hành động | ghi `muted_ok:true` |
| G6 Xuyên vật thể + bám sàn | **Auto** + duyệt | `assertGrounded`, giao bounding box nhân vật/prop tại frame mẫu | 0 clipping, 0 chân trôi |
| G7 Lời ↔ thời lượng | **Auto** | `timings.json` so `shot-plan` | 0 shot cắt lời; lệch ≤ 100 ms/shot; không khoảng chết > 1.5s ngoài chủ đích |
| G8 Âm thanh | **Auto** | `ffmpeg loudnorm`/`ebur128` trên mix cuối | −15 ± 1 LUFS, true peak ≤ −1 dBTP, không clipping |
| G9 Tuân thủ & dữ liệu | **Auto** | `rights` hợp lệ, `sources` có với Lịch sử/Giải thích, mọi SFX/BGM dùng đều có `license` | 0 vi phạm |

Báo cáo `qa-report.md` gồm: số shot, tỷ lệ `Fix` lượt đầu, thời gian từng bước, thời gian render, danh sách shot cần sửa.

---

## 10. LỘ TRÌNH (MILESTONE) — MỖI TASK CÓ LỆNH NGHIỆM THU

Quy ước: `Txx` đánh số trong từng Milestone. **Task đầu tiên của mỗi Milestone luôn là viết test/nghiệm thu `verify` cho Milestone đó.** **CP = Checkpoint:** agent dừng, trình bày kết quả, chờ chủ dự án duyệt.

### M0 — Nền móng, đo đạc, thử nghiệm rủi ro
- T01 Khởi tạo repo, `.gitignore`, ghim phiên bản (`docs/versions.md`), lint/type-check, Vitest, CI cục bộ (`npm run verify -- M0`). *Nghiệm thu:* `npm ci && npm run typecheck && npm test` xanh.
- T02 `tokens/`, `schemas/` (Script, Timings, ShotPlan, PackManifest, Catalog, Config), `validate`. *Nghiệm thu:* test schema cho dữ liệu đúng/sai.
- T03 Parser `script.md` + `ep:new`. *Nghiệm thu:* tập mẫu sinh ra qua `validate`.
- T04 **Spike hiệu năng:** cảnh thử (1 nhân vật ellipsoid + 1 bối cảnh + viền + bóng), đo 3 tier × concurrency 1–4. *Nghiệm thu:* `docs/render-env.md` có bảng số đo; ADR chốt tier và concurrency mặc định.
- T05 **Spike TTS:** chạy VieNeu-TTS cục bộ 4 câu mẫu, kiểm giấy phép model/giọng; dựng `TtsProvider` + provider dự phòng. *Nghiệm thu:* 4 file WAV 48 kHz; ADR về giấy phép.
- T06 **Spike căn thời gian:** WhisperX/faster-whisper trên 1 đoạn, đo sai số; dựng fallback `proportional`. *Nghiệm thu:* `timings.json` hợp lệ cho cả hai chế độ.
- T07 Kiểm FFmpeg: concat `-c copy` hai chunk, `loudnorm` hai lượt. *Nghiệm thu:* script thử chạy được.
- T08 `docs/spike-report.md` tổng hợp: ngân sách hiệu năng đã hiệu chỉnh, rủi ro còn lại.
- **Exit M0:** `npm run verify -- M0` xanh; `npm run still` ổn định trên Windows với `--gl=angle`. **CP0:** chủ dự án xem spike-report.

### M1 — Lõi đồ họa Toon
- T01 `verify M1`.
- T02 `ToonMesh` (gradient 3 dải, viền ổn định theo khoảng cách, blob shadow).
- T03 `Actor3D` tư thế tĩnh + `CanvasTexture` 512² có cache; Host Méo Cam; `docs/style-bible.md`.
- T04 Ảnh tĩnh nhân vật ở nhiều góc, sáng/tối. *Nghiệm thu:* golden stills; draw call trong ngân sách.
- **Exit M1:** `product/_dev/character-sheet.png`. **CP1:** chủ dự án duyệt hình khối Host.

### M2 — Diễn xuất
- T01 `verify M2`.
- T02 Khung hành động + `assertGrounded`; viết lần lượt `idle, talk, walk, neutral, hold, point`, sau đó `wave, laugh_bounce, shock_jump, cry, eat, carry, push_cart`. Mỗi hành động có test ảnh tĩnh.
- T03 Chớp mắt seeded, khẩu hình từ `timings.json`, `handGroup` + assert prop tay.
- T04 Bảng mood ↔ action, kiểm bằng `validate`.
- **Exit M2:** mọi hành động pass `assertGrounded`; cùng input render hai lần cho ảnh giống hệt (kiểm tất định).

### M3 — Camera, ánh sáng, bối cảnh nền tảng
- T01 `verify M3`.
- T02 `CameraRig3D` (preset dữ liệu, bản 9:16), `LightingRig3D` (giới hạn đèn có bóng).
- T03 Primitive bối cảnh (sàn, tường, cửa, đèn) + `InstancedMesh` cho vật lặp.
- T04 `ep:sheet` (contact sheet) + Gate 3, 4 (phần đo).
- **Exit M3:** `CameraTransitionDemo.mp4` (parallax ≥ 3 lớp, không trôi chân, không prop lơ lửng). **CP2:** chủ dự án duyệt demo camera.

### M4 — Giọng đọc
- T01 `verify M4`.
- T02 `generate_voice.py` đầy đủ (mục 8): cache, chuẩn hóa, ghép, `timings.json`.
- T03 `pronunciation-map` + test đọc.
- T04 Căn thời gian từng từ + fallback.
- **Exit M4:** từ `script.md` 30 giây ra `timings.json` hợp lệ; tổng thời lượng khớp ± 50 ms; sửa 1 câu chỉ sinh lại đúng câu đó. **CP3:** chủ dự án nghe 4 mẫu giọng.

### M5 — Phụ đề, SFX, BGM, mix
- T01 `verify M5`.
- T02 `WordPopCaptions` (+ safe area 9:16).
- T03 Chuẩn hóa catalog SFX/BGM + license; `validate` kiểm.
- T04 Bộ trộn: VO + SFX + BGM ducking (side-chain), loudnorm hai lượt; Gate 8.
- **Exit M5:** mix mẫu −15 ± 1 LUFS, true peak ≤ −1 dBTP; phụ đề khớp ≤ 100 ms.

### M6 — Vertical Slice A: từ `script.md` ra video trôi chảy
- T01 `verify M6`.
- T02 Planner (6.6) + `ShotRunner`.
- T03 Render theo shot, cache hash, concat, mux (3.5).
- T04 `ep:qa` đủ Gate 1–9 (G2, G5 ghi trạng thái "cần người duyệt"); `ep:package`.
- T05 Tập mẫu `demo-30s` dùng primitive của M3.
- **Exit M6:** `npm run ep:build -- demo-30s` ra MP4 16:9 với `qa-report.md`; sửa 1 shot rồi render lại **chỉ chunk đó** (kiểm bằng log cache hit). **CP4:** chủ dự án xem clip.

### M7 — Pack Kể chuyện (MVP) + Shorts 9:16
- T01 `verify M7`.
- T02 Pack `storytelling` mức MVP (5.5): bối cảnh, hero prop, nhân vật nền, ánh sáng; qua Gate 2 và Gate 4.
- T03 `HighlightShort9x16` + sinh Shorts từ `highlights`.
- T04 Tập ngắn ~2 phút chạy hết pipeline, ra 1 FULL + 2 Shorts.
- **Exit M7:** pack `status: mvp` được `validate` xác nhận; 3 ảnh tĩnh cỡ điện thoại qua G4.

### M8 — Tập Pilot
- T01 `verify M8`.
- T02 Sản xuất 1 FULL (5–8 phút) + 4–5 Shorts từ pack Kể chuyện.
- T03 Đo KPI (mục 11), viết `docs/pilot-retro.md`; cập nhật `SKILL.md` và checklist Gate.
- **Exit M8:** Pilot qua 9 gate. **CP5:** chủ dự án duyệt Pilot và quyết định tiếp tục/điều chỉnh theo KPI mục 11.

### M9 — Gói đăng tải (tự động đăng là tùy chọn)
- T01 `verify M9`.
- T02 Sinh thumbnail 1280×720 (≤ 2 MB), tiêu đề < 100 ký tự, mô tả, tag, checklist khai báo nội dung AI/tổng hợp theo chính sách hiện hành.
- T03 *(Tùy chọn, chỉ khi chủ dự án yêu cầu)* `automation/upload_youtube.py`: upload resumable + retry, lịch đăng, thumbnail; `audit_analytics.py` chạy bằng Task Scheduler. Token OAuth trong `automation/secrets/` (đã ignore). Lưu ý: dự án API chưa được kiểm định có thể bị khóa ở chế độ riêng tư, xin kiểm định sớm.
- **Exit M9:** `ep:package` cho Pilot ra đủ file; nếu làm T03, upload thử 1 video riêng tư thành công.

### M10 — Khung mở rộng pack
- T01 `verify M10`.
- T02 Viết `docs/ADD_A_PACK.md` và lệnh `npm run pack:new -- <id>` sinh khung manifest + checklist MVP.
- T03 Quy trình: mỗi pack phải đạt MVP + qua G4 trước khi sản xuất tập thật. Thứ tự: Giải thích → Đời thường → Lịch sử → Văn học.
- **Exit M10:** pack mẫu sinh ra từ lệnh qua `validate`.

---

## 11. KPI VÀ ĐIỀU KIỆN DỪNG

| Chỉ số | Mục tiêu sau Pilot | Sau 3 tháng vận hành |
|---|---|---|
| `script.md` → MP4 FULL | ≤ 3 ngày công | ≤ 1,5 ngày công |
| Thời gian render 1 FULL | ghi baseline | giảm ≥ 40% so baseline |
| Shot `Fix` ở lượt QA đầu | ≤ 30% | ≤ 12% |
| Tái sử dụng asset | ≥ 40% | ≥ 70% |

Kênh (để ra quyết định, không phải cam kết): theo dõi CTR thumbnail, Average View Duration, tỷ lệ Shorts → FULL, sub/ngày ở mốc 30/60/90 ngày sau Pilot. Ngưỡng cụ thể do chủ dự án điền vào `docs/decisions/channel-kpi.md` sau 5 video đầu.

**Quy tắc dừng/xoay:** nếu một Milestone trễ > 30% thời gian dự kiến, dừng, cắt phạm vi (đưa phần thừa vào BACKLOG) thay vì dồn sang Milestone sau. Nếu sau M0 tier thấp nhất vẫn không đạt sàn 0,5 khung/giây: dừng và báo chủ dự án để quyết định đổi phong cách hoặc phần cứng.

---

## 12. MẪU TÀI LIỆU CỦA AGENT

**`docs/PROGRESS.md`**
```markdown
# PROGRESS
- Milestone hiện tại: M<n>
- Task đã xong gần nhất: M<n>-T<xx> (commit <hash>)
- NEXT: M<n>-T<yy> — <mô tả một dòng>
- Lệnh nghiệm thu vừa chạy: <lệnh> → <kết quả>
- Việc đã kiểm / chưa kiểm: ...
- Quyết định mới (ADR): ...
- Vướng mắc (BLOCKERS): ...
```

**Báo cáo cuối Milestone (gửi chủ dự án)**
```markdown
## M<n> — <tên>
- Đã làm: <danh sách task + commit>
- Nghiệm thu: <lệnh> → xanh/đỏ (dán kết quả chính)
- Số đo hiệu năng mới (nếu có)
- Ảnh/video cần duyệt (nếu là Checkpoint): <đường dẫn>
- Rủi ro/ADR mới
- Bước kế tiếp: M<n+1>-T01
```

---

## 13. TUÂN THỦ VÀ RỦI RO (TÓM GỌN)

| Hạng mục | Việc phải làm |
|---|---|
| Văn học | Chỉ chuyển thể tác phẩm hết bảo hộ hoặc có giấy phép; ghi `rights`; bản dịch kiểm tra riêng |
| Lịch sử/Giải thích | ≥ 2 nguồn, ghi `sources`; tiết chế cảnh bạo lực/bi kịch, không mô tả đồ họa |
| Nhạc/SFX | Chỉ nguồn có giấy phép thương mại, lưu bằng chứng trong catalog |
| Giọng TTS | Kiểm giấy phép model và giọng; không dùng giọng người thật khi chưa có đồng ý |
| Remotion | Kiểm điều kiện giấy phép theo quy mô sử dụng, ghi ADR |
| YouTube | Mỗi tập cần góc nhìn, dựng và cấu trúc riêng (tránh bị coi là nội dung lặp/hàng loạt); khai báo nội dung tổng hợp/AI khi chính sách yêu cầu |
| Bảo mật | Token ở `automation/secrets/`, không commit, xoay vòng khi nghi lộ |
| Sao lưu | Hằng tuần sao lưu `episodes/`, `voice-engine/` dữ liệu giọng, `public/audio/` ra ngoài repo |

| Rủi ro | Giảm thiểu |
|---|---|
| Render quá chậm trên GTX 1650 | Tier `mid` (blob shadow), chunk + cache, instancing, spike ở M0 |
| `--gl=angle` khác biệt giữa máy/driver | `render-env.md` + golden stills để so sánh sau khi nâng cấp |
| Phạm vi 5 pack quá lớn | Chỉ làm 1 pack MVP trước Pilot; thêm pack bằng M10 |
| TTS đọc sai/không ổn định | Seed cố định, cache câu, test phát âm, provider dự phòng |
| Mất tiến độ giữa các phiên làm việc | `PROGRESS.md` cập nhật sau mỗi commit, task nhỏ, commit nhỏ |
| Lệch giữa code và tài liệu | Token một nguồn; SKILL.md chỉ tham chiếu tên |

---

## 14. PROMPT KHỞI ĐỘNG (dán cho agent ở phiên đầu tiên)

```text
Bạn là agent xây dựng dự án meocam-3d-studio. Hãy:
1. Đọc toàn bộ KE_HOACH_MEOCAM_3D_STUDIO.md ở thư mục gốc repo. Luật ở mục 0 là bắt buộc.
2. Nếu docs/PROGRESS.md đã tồn tại, đọc nó và làm tiếp từ task NEXT. Nếu chưa, bắt đầu từ M0-T01.
3. Làm tuần tự từng task; mỗi task chạy lệnh nghiệm thu, commit riêng, cập nhật docs/PROGRESS.md.
4. Chỉ dừng hỏi tôi ở các Checkpoint CP0–CP5 hoặc khi ghi vào docs/BLOCKERS.md.
5. Khi sắp hết hạn mức: dừng ở ranh giới task, commit, cập nhật PROGRESS.md và liệt kê việc đã kiểm/còn lại.
```
