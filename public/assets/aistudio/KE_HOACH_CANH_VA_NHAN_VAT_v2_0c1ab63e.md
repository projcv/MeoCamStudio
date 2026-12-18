# MÉO CAM STUDIO — KẾ HOẠCH NÂNG CẤP CẢNH, NHÂN VẬT VÀ TƯƠNG TÁC (DÀNH CHO AGENT) — v2, PHONG CÁCH LAI 3D–2D TOON

> Áp dụng lên repo `meocam-3d-studio` **đang chạy được** (đã có Demo 30s, ShotRunner, QA, đóng gói). Kế hoạch này **không viết lại từ đầu**: nó nâng cấp các phần hình ảnh và thêm hệ thống mới. **TTS/giọng đọc nằm ngoài phạm vi**: giữ nguyên, không sửa, không đo, không tối ưu.

> **Bản v2 (tối ưu phong cách).** Thay đổi chính so với bản trước: (1) **Style Bible "Hoạt hình lai 3D–2D Toon"** (mục 2A) với toàn bộ thông số nằm trong `tokens/style.ts` và `tokens/timing.ts`; (2) giai đoạn mới **V1B — Style Lock** làm sớm để khóa diện mạo trước khi xây hàng loạt; (3) **lớp diễn xuất** cho nhân vật `Actor3D` (mục 5.5) và **mặt 2D trên đầu 3D** (mục 5.2); (4) **hậu kỳ phong cách** và nền painterly (mục 7.3, 7.8); (5) cổng mới **G18–G21** và **sửa G10, G12, G16** cho hợp phong cách toon (mục 9). Mục nào không nhắc tới giữ nguyên.

Các luật vận hành (mục 0 của `KE_HOACH_MEOCAM_3D_STUDIO.md`) vẫn có hiệu lực; bản rút gọn ở mục 1 bên dưới để tài liệu này tự đứng được.

---

## A. CHẨN ĐOÁN HIỆN TRẠNG (từ ảnh chụp shot S003 `old_study`, `high_angle`, `hold`)

| # | Quan sát | Nguyên nhân kỹ thuật nhiều khả năng | Giải pháp (mục) |
|---|---|---|---|
| 1 | Đầu trắng trơn, **không mắt, mũi, miệng** | Chưa có hệ thống khuôn mặt (chỉ có đầu + mũ + khăn) | Face System (V2, mục 5) |
| 2 | Vật cầm tay nhỏ, đặt sát ngực/cằm, **không rõ cầm gì**, đèn dầu vẫn nằm trên bàn | Prop gắn vào `handGroup` bằng offset tay, chưa có điểm bám (grip) và chưa có IK | Interaction Core (V3, mục 6) |
| 3 | Tay/chân là que mảnh, không bàn tay, không giày; chân không có khối | Tay/chân chỉ là `TubeGeometry` đều | Skeleton + Hands + Shoes (V2) |
| 4 | Phòng là các **mặt phẳng phẳng**: tường lớn trơn, nền nâu một màu, **mép phòng hở** (thấy khoảng tối sau tường) | Không có vỏ phòng (shell) khép kín, không vật liệu, không đồ trang trí | Scene Builder (V5, mục 7) |
| 5 | Tủ là một **khối hộp đen**, bàn thấp so với nhân vật | Prop dựng bằng box, không theo bảng tỷ lệ | Scale Standard (V1) + Asset CC0 (V4) |
| 6 | Bóng nhân vật trên thảm lệch trái, dài, không khớp nguồn sáng | Hướng sáng và bóng không thống nhất | Lighting có động cơ (V5) |
| 7 | Chỉ ~89 draw call; còn dư rất nhiều ngân sách (≤ 400) | Cảnh quá thưa | Dressing Engine (V5) |
| 8 | *(giả thuyết, xác nhận ở V0)* Viền có thể dày/mỏng không đều theo khoảng cách camera, một màu đen cho mọi vật | Inverted-Hull với độ dày cố định theo đơn vị thế giới | Outline System (V1B, mục 2A.3) |
| 9 | *(giả thuyết)* Chuyển động nội suy mượt từng khung nên trông "3D rối", không giống hoạt hình vẽ tay | Pose lấy mẫu ở mọi khung hình | Stepped Timing (V1B, mục 2A.4) |
| 10 | *(giả thuyết)* Nền và nhân vật cùng độ chi tiết/độ bão hòa nên nhân vật không "bật" khỏi nền | Chưa có quy tắc phân cấp giá trị, chưa có hậu kỳ | Value Hierarchy + Post FX (V1B, V5; mục 2A.8, 7.8) |
| 11 | *(giả thuyết)* Không có hiệu ứng 2D vẽ tay (bụi, khói, sao va chạm, giọt mồ hôi, icon cảm xúc) | Chưa có lớp FX 2D | FX2D (V1B, mục 2A.6) |

> Các dòng 8–11 là giả thuyết từ cách engine đang dựng (vật liệu, viền, lấy mẫu pose); **V0-T02 phải xác nhận hoặc bác bỏ từng dòng** bằng cách đọc code và ghi vị trí vào `docs/audit-visual.md`.

**Mục tiêu hình ảnh:** mỗi shot đọc được ở cỡ điện thoại (~390px), có **ít nhất 3 lớp chiều sâu**, ánh sáng có nguồn hợp lý, nhân vật có biểu cảm đọc được, và mọi hành động với vật thể **chạm đúng chỗ** (tay tới vật, vật theo tay, chân bám sàn).

---

## 1. LUẬT VẬN HÀNH (BẢN RÚT GỌN)

1. Một task = một commit: `V<số>-T<số>: <việc>`. Task chỉ xong khi **lệnh nghiệm thu pass**. Fail 3 lần cùng nguyên nhân → ghi `docs/BLOCKERS.md` rồi báo.
2. Sau mỗi commit cập nhật `docs/PROGRESS.md` (milestone, task xong, `NEXT`, lệnh đã chạy, việc đã kiểm/chưa kiểm). Phiên mới: đọc `PROGRESS.md` rồi làm tiếp. Sắp hết hạn mức thì dừng ở ranh giới task, commit, liệt kê việc đã kiểm và còn lại.
3. Tất định: cấm `Math.random()`, `Date.now()`, `new Date()` trong code render; dùng `seededRandom(seed)`. Cùng dữ liệu → cùng khung hình.
4. Không magic number: hằng số nằm trong `studio-core/src/tokens/`. Dữ liệu vào/ra qua schema Zod. TypeScript strict, không `any`.
5. Không mở rộng phạm vi; ý tưởng thêm vào `docs/BACKLOG.md`. Chỗ chưa rõ: chọn phương án đơn giản nhất, ghi ADR 5 dòng trong `docs/decisions/`.
6. Mỗi giai đoạn bắt đầu bằng task viết `npm run verify -- V<n>`. Có **Checkpoint (CP)** thì dừng và trình bày ảnh/clip cho chủ dự án.
7. **Không phá hỏng cái đang chạy:** trước khi sửa engine, lưu bộ ảnh tĩnh chuẩn hiện tại (V0). Mọi thay đổi phải qua `npm run verify -- V0` (hồi quy không có ngoài ý muốn). **Ngoại lệ có kiểm soát:** thay đổi *phong cách* ở V1B được phép làm golden V0 đổi; sau CP-V1B tạo golden mới `golden-v1b/` và từ đó hồi quy so với golden mới.
8. Ngân sách hiệu năng giữ nguyên: draw call ≤ 400, đèn có bóng ≤ 1 + 1, VRAM cảnh ≤ 256 MB, tốc độ render hiệu dụng bản chính ≥ 0,5 khung/giây trên máy chuẩn (đo lại bằng `npm run perf`).

---

## 2. NGUYÊN TẮC THIẾT KẾ

1. **Dữ liệu điều khiển mọi thứ:** cảnh = `SceneSpec.json`, nhân vật = `CharacterSpec.json`. Code chỉ là bộ dựng; thêm cảnh/nhân vật mới không cần sửa code.
2. **Lai hai nguồn:** khối dựng thủ tục (vỏ phòng, vật liệu, khuôn mặt) + bộ asset **CC0** nhập qua importer rồi **đổi sang vật liệu Toon** để cùng phong cách.
3. **Tỷ lệ thật trước, cách điệu sau:** mọi vật có kích thước thật (mét) trong sidecar; engine nhân với một hệ số thế giới duy nhất. Không đặt kích thước tay.
4. **Mọi tương tác đi qua điểm neo (anchor):** tay không "đặt đại" vào vật; tay đi tới `grip anchor` bằng IK, vật có `grip` định nghĩa sẵn.
5. **Mỗi lỗi hình ảnh phải có cổng kiểm tự động** (mục 9) nếu đo được bằng máy; chỉ phần thẩm mỹ mới dành cho người duyệt.
6. **Ngân sách chiều sâu:** thà ít vật nhưng đặt có chủ ý (lớp tiền cảnh/trung cảnh/hậu cảnh) hơn là rải ngẫu nhiên.

---

## 2A. STYLE BIBLE — HOẠT HÌNH LAI 3D–2D TOON

Nhân vật và đạo cụ vẫn là mesh 3D (`Actor3D`, `ToonMesh`), nhưng **người xem phải đọc khung hình như tranh vẽ**: mảng màu phẳng, viền mực, bóng cứng, chuyển động theo nhịp "twos", chi tiết 2D (mặt, hiệu ứng) đặt lên khối 3D.

> **Lưu ý trung thực về tham chiếu:** các con số dưới đây là **giá trị khởi tạo** theo đặc trưng chung của phong cách toon lai 3D–2D. Chưa đối chiếu trực tiếp được với kênh `@RicksClips3000`. Vì vậy **CP-V1B bắt buộc** chủ dự án đưa 3–6 khung hình hoặc clip tham chiếu vào `docs/style-refs/`; agent hiệu chỉnh `tokens/style.ts` theo đó rồi khóa.

### 2A.1. Bảy luật nhìn
1. Mỗi nhân vật tối đa **3 dải sáng** (sáng / trung / tối) và 1 điểm sáng cứng (tùy chọn); không gradient mượt trên da hay áo.
2. Bóng là **màu tô lệch tông** (lạnh hơn, tối hơn), không phải đen hay xám trong suốt.
3. Viền mực dày ở silhouette ngoài, mảnh ở đường trong; màu viền là màu gốc tối đi (không đen tuyền, trừ hero prop).
4. Nhân vật **bão hòa và tương phản cao hơn nền** ít nhất một bậc; nền trung tính hơn, ít viền, có texture cọ nhẹ.
5. Nhân vật chuyển động theo nhịp **twos** (12 pose/giây ở 24 khung/giây); camera và nền vẫn mượt.
6. Hình khối cách điệu: đầu lớn, tay chân đơn giản; **silhouette và biểu cảm quan trọng hơn giải phẫu**.
7. Chi tiết 2D chồng lên 3D (mặt, FX, icon) được "gian lận" phối cảnh miễn là đọc đẹp.

### 2A.2. Thông số khởi tạo (`tokens/style.ts`, `tokens/timing.ts`)
```ts
export const STYLE = {
  celBands: 3, bandThresholds: [0.32, 0.68], terminatorSoftness: 0.012, // mép bóng cứng
  shadowTint: { hueShiftDeg: -12, satMul: 0.9, valMul: 0.62 },
  rim:  { width: 0.08, intensity: 0.6, nightOnly: true },
  spec: { threshold: 0.92, glossyOnly: true },             // chỉ mắt, kim loại, kính, mũ bóng
  characterLight: { maxYawOffsetDeg: 25 },                  // đèn riêng cho nhân vật, lệch nhẹ khỏi sáng cảnh
  outline: {
    charPxAt1920: 4.5, propPxAt1920: 3.0, envPxAt1920: 1.5,  // độ dày theo pixel màn hình
    weightRange: [0.6, 1.0],                                  // biến thiên nét theo hướng sáng
    colorValMul: 0.4, heroColor: "#14100e", innerLines: true,
  },
  valueHierarchy: { char: { satMul: 1.25 }, mid: { satMul: 0.8 }, back: { satMul: 0.6 } },
  minCharHeightFrac: { wide: 0.15, medium: 0.35, close: 0.55 }, // khung dọc 9:16
  lineBoil: { px: 0.4, everyFrames: 2 },
  post: { grainOpacity: 0.05, grainEveryFrames: 2,
          halation: { threshold: 0.85, intensity: 0.25, highTierOnly: true }, perfOverheadMax: 0.30 },
} as const;

export const TIMING = {
  fps: 24, posesPerSecond: 12, step: 2,                     // twos
  fastAction: { maxWindowFrames: 8, maxShareOfShot: 0.15 }, // cửa sổ "on ones"
  followThroughStagger: 1,                                  // khăn/đuôi lệch +1 khung cho cảm giác lỏng
} as const;
```
Giả định xuất hình **1080×1920, 24 khung/giây**; V0 xác nhận lại với cấu hình render hiện tại.

### 2A.3. Hệ thống viền (`engine/style/outline.ts`)
- **Nhân vật và hero prop:** Inverted-Hull, độ dày tính theo **pixel màn hình** (`thickness_world = px × khoảng_cách × k / chiều_cao_khung`) nên nét không phình hay teo khi camera đổi. Độ dày biến thiên theo `weightRange` (dày hơn ở phía khuất sáng) bằng vertex color hoặc attribute.
- **Trung cảnh và hậu cảnh:** **không dùng hull** (tốn draw call). Dùng **một pass hậu kỳ** dò cạnh theo depth + normal (Sobel), độ dày `envPx`, màu là tông tối của palette, alpha 0.55. Ngân sách: +1 pass, 0 draw call.
- **Viền trong (crease):** bật bằng `innerLines`, lấy từ cạnh normal trong pass hậu kỳ cho vùng nhân vật.
- Khi mesh bị squash & stretch (mục 5.5), độ dày viền được **bù ngược** để nét không đổi.

### 2A.4. Nhịp chuyển động (`TIMING`, `quantizeFrame`)
- `quantizeFrame(f, step) = f − (f % step)`. Áp cho **pose nhân vật và vật đang cầm**; **không** áp cho camera, nền, hạt khí quyển.
- Tất định: `pose(2k) == pose(2k+1)`. Quantize thực hiện **trước** IK và trước khi gắn prop vào tay, để tay và vật luôn cùng nhịp và `assertContact` kiểm trên khung đã quantize.
- Ngoại lệ "on ones" cho động tác nhanh gắn thẻ `fast_action` (quay đầu gấp, ném, giật mình), tối đa `maxWindowFrames` mỗi cửa sổ và `maxShareOfShot` của shot.
- Follow-through (khăn, đuôi, tai) lấy mẫu từ khung đã quantize, lệch `followThroughStagger`.
- **Line boil:** viền rung nhẹ ±`px`, đổi mỗi 2 khung theo `seededRandom(characterId, floor(f/2))`; bật cho nhân vật, tắt cho nền.

### 2A.5. Mặt và diễn xuất
Xem mục 5.2 (mặt 2D trên đầu 3D) và 5.5 (lớp diễn xuất).

### 2A.6. FX 2D (`engine/fx2d/`)
- Sprite vẽ **thủ tục** bằng canvas (không cần ảnh ngoài): `dust_puff, smoke_curl, impact_star, speed_lines, sweat_drop, anger_vein, heart, question, exclaim, sparkle, zzz`.
- Billboard luôn quay về camera, chạy theo nhịp twos (mỗi hình giữ 2–3 khung), kích thước theo CH, gắn vào neo (`head_top, foot_l, foot_r, hand_r`, điểm va chạm), tất định theo seed.
- Kích hoạt từ `mood` (ví dụ `scared → sweat_drop`, `surprised → exclaim`, `thinking → question`) và từ động từ (`put_down → dust_puff`, đi nhanh → `dust_puff` ở gót).
- Kịch bản có thể thêm `fx=` tùy chọn, ví dụ `fx=sweat_drop,exclaim` (tương thích ngược). Tối đa 3 FX đồng thời mỗi shot, mỗi loại ≤ 1 draw call (instanced).

### 2A.7. Hậu kỳ
Xem mục 7.8.

### 2A.8. Phân cấp giá trị và màu
Dùng `valueHierarchy`: nhân vật bão hòa nhất, trung cảnh ×0.8, hậu cảnh ×0.6 (vẫn trong palette 5 màu của cảnh). Điểm nhấn sáng/bão hòa chỉ ở vùng focal (đã có ở 7.3). Gate G19 và G21 đo điều này.

### 2A.9. Tier chất lượng
| Tính năng | low | mid | high |
|---|---|---|---|
| Cel 3 dải + shadow tint | có | có | có |
| Viền hull nhân vật | có | có | có |
| Pass viền môi trường | tắt | 1,5 px | 1,5 px |
| Line boil | tắt | bật | bật |
| Paper grain | tắt | bật | bật |
| Halation | tắt | tắt | bật nhẹ |
| FX2D đồng thời | 1 | 2 | 3 |

(Tên tier theo repo hiện có; V0 đối chiếu và sửa bảng này cho đúng.)

---


## 3. CẤU TRÚC MỚI (thêm vào repo hiện có)

```text
studio-core/src/
├── tokens/
│   ├── scale.ts              # bảng tỷ lệ thế giới (mục V1)
│   ├── face.ts               # thông số khuôn mặt
│   ├── materials.ts          # vật liệu Toon dùng chung, palette theo pack
│   ├── style.ts              # STYLE: cel, viền, giá trị, hậu kỳ (mục 2A.2)
│   └── timing.ts             # TIMING: twos, fast_action, follow-through
├── schemas/                  # + SceneSpec, CharacterSpec, AssetSidecar, InteractionPlan
├── engine/
│   ├── face/                 # Eyes, Brows, Nose, Mouth(visemes), FaceRig, gaze.ts, expressions.ts
│   ├── rig/                  # Skeleton, ik.ts (2-bone), handPoses.ts, footPlant.ts, followThrough.ts
│   ├── interaction/          # verbs/*.ts, anchors.ts, contact.ts (assertContact), nav.ts
│   ├── scene/                # buildShell.ts, dress.ts, lighting.ts, atmosphere.ts, validateScene.ts
│   ├── assets/               # loadAsset.ts (delayRender), toonify.ts, merge.ts
│   ├── creator/              # partsLibrary, randomizeCharacter.ts, turnaround.ts
│   ├── style/                # ToonMaterialFactory, outline.ts, quantize.ts, lineBoil.ts, post.ts
│   └── fx2d/                 # sprite thủ tục, billboard, lịch twos
├── content/
│   ├── scenes/<scene_id>.scene.json
│   ├── characters/<char_id>.character.json
│   └── assets/<category>/<asset_id>.glb + <asset_id>.asset.json
tools/
├── asset-import/             # CLI: nhập GLB CC0, chuẩn hóa, tối ưu, sinh sidecar + catalog
└── visual-metrics/           # đo: ô chết, tương phản mặt, silhouette, void, độ dày viền, cụm màu, nhịp pose
docs/
├── audit-visual.md           # V0
├── style-refs/               # ảnh tham chiếu phong cách do chủ dự án cung cấp
└── ASSET_LICENSES/           # bản chụp trang license từng bộ CC0
```

UI hiện có (tab Sân khấu 3D / Kịch bản / Kiểm duyệt QA / Đóng gói): thêm 2 tab **Nhân vật** và **Bối cảnh** ở V7 và V6 (xem task tương ứng), không đổi bố cục các tab đang có.

---

## 4. LỆNH MỚI

```
npm run verify -- V<n>
npm run scene:build   -- <scene_id> [--seed N] [--time day|dusk|night]   # dựng + ảnh tĩnh các camera slot
npm run scene:check   -- <scene_id>                                      # Gate 10, 11 và đo vùng phẳng
npm run char:sheet    -- <char_id>                                       # turnaround + biểu cảm + khẩu hình
npm run char:new      -- <char_id> [--seed N] [--from <archetype>]
npm run char:check    -- <char_id>                                       # Gate 12, 14
npm run asset:import  -- <đường_dẫn_glb_hoặc_thư_mục> --category <c> --license CC0-1.0 --source-url <url>
npm run asset:check                                                      # license, ngân sách tam giác/texture, sidecar
npm run interact:demo -- <verb>                                          # clip ngắn kiểm tra 1 động từ
npm run style:lookdev -- <char_id> <scene_id>                            # contact sheet 1 nhân vật × 1 cảnh × 3 tier, bật/tắt từng lớp phong cách (A/B)
npm run style:check   -- <scene_id|shot_id>                              # Gate 18–21
```

---

## 5. HỆ THỐNG NHÂN VẬT

### 5.1. `CharacterSpec.json`
```json
{
  "id": "host_meocam", "archetype": "cat_host", "seed": 101,
  "height_ch": 1.0,
  "head":   { "shape": "round_cat", "ears": "cat_pointed" },
  "face":   { "eyes": "oval_big", "brows": "thin", "nose": "cat_tri", "mouth": "small_smile", "cheeks": false },
  "hair_or_hat": { "id": "beanie_orange", "color": "primary" },
  "body":   { "type": "standard", "scale": [1.0, 1.0, 1.0] },
  "outfit": { "top": "jacket_stripes", "bottom": "pants_dark", "shoes": "boots_dark", "neck": "scarf_orange" },
  "accessories": ["satchel_back"],
  "palette": { "skin": "#f8f7f2", "primary": "#ff7a1a", "secondary": "#2a2420", "accent": "#ffd84a" },
  "style":  { "proportion": "toon_big_head", "outline": "char_default", "celBands": 3, "lineBoil": true, "innerLines": true },
  "acting": { "idle": "cat_host_idle", "blinkProfile": "normal", "posture": "upright" },
  "voice_profile": null
}
```
`voice_profile` để `null`: chưa dùng. Schema Zod bắt buộc mọi id (`shape`, `eyes`, `outfit.*`…) phải tồn tại trong thư viện bộ phận; `validate` fail nếu không.

### 5.2. Face System (`engine/face/`)
Khuôn mặt gồm các **mesh nhỏ gắn lên bề mặt đầu theo tọa độ cầu (θ, φ)** để ôm sát ellipsoid, không dùng canvas vẽ lại mỗi khung hình.

| Bộ phận | Cách làm | Điều khiển |
|---|---|---|
| Mắt | Lòng trắng (đĩa dẹt) + mống mắt + đồng tử + **điểm sáng**; 4–6 kiểu (`dot, oval, oval_big, sleepy, glasses_round`) | `gaze` (hướng nhìn, giới hạn góc), `blink` (mi trên/dưới thu phóng), `squint`, `wide` |
| Lông mày | Capsule mảnh, 3 thông số vị trí/góc/độ cong | theo biểu cảm |
| Mũi | `cat_tri` (tam giác nhỏ), `round_dot`, `human_bump`, `none` | cố định theo loài |
| Miệng | **Atlas 8 hình miệng** (đóng, A, E/I, O/U, M/B/P, cười, mếu, cười há); chuyển bằng UV offset | khẩu hình + biểu cảm |
| Má/chi tiết | tùy chọn (má hồng, râu mèo, nếp nhăn người già) | theo spec |

**Biểu cảm** (`expressions.ts`): `neutral, happy, sad, angry, surprised, scared, thinking, smug`; mỗi biểu cảm = bộ `{ brow, eyeShape, mouthShape, headTilt }`. Bảng `mood → biểu cảm` nằm trong tokens (ví dụ `sad → sad`, `witty → smug`, `intense → angry/surprised`, `dramatic → thinking/neutral`).

**Ánh nhìn (`gaze.ts`):** mỗi shot có `look_at` (id nhân vật, id prop, hoặc `camera`). Mắt quay trước 3–5 khung, rồi đầu theo sau. Mặc định nhìn người đối thoại hoặc vật đang tương tác, không nhìn vô định.

**Chớp mắt:** seeded theo `characterId`, 3–5 giây một lần, kéo dài 4–6 khung; không chớp trong khung đang `wide`.

**Giá trị khởi tạo (tokens, chỉnh ở CP-V2):** tâm mắt thấp hơn tâm đầu 0.05H; khoảng cách hai tâm mắt = 0.40 × bề rộng đầu; lòng trắng rộng 0.20H, cao 0.26H; đồng tử = 55% lòng trắng; điểm sáng = 18%; mũi ở −0.20H; miệng ở −0.30H, rộng 0.16H.

**Mặt 2D trên đầu 3D (face cheat):**
- Khi đầu quay (yaw) quá 35°, bộ phận mặt **trượt thêm về phía hướng quay** tối đa 12° so với đầu (kiểu "đẩy mặt ra cạnh" của hoạt hình 2D); mắt xa camera co 15%; từ yaw 70° mắt xa ẩn đi và mũi nhô ra khỏi silhouette.
- Kiểu mắt toon: đồng tử phẳng lệch tâm, **2 điểm sáng** (lớn + nhỏ), mi trên là dải màu đậm; `happy` dùng mắt cười hình vòng cung, `angry` dùng mắt vát.
- Chớp mắt = squash trục Y của mắt `1 → 0.1` trong 2 khung (theo nhịp twos), không nội suy mượt.
- Miệng: ngoài atlas 8 hình thêm `open_big` (có lưỡi); khi nói lớn cho phép phóng 1.2× (cheat). Khẩu hình lấy từ dữ liệu đã có của pipeline; **không sửa, không đo TTS** (nếu thiếu dữ liệu thì dùng nhịp mở/đóng tất định theo văn bản câu thoại).
- Bộ phận mặt **không có hull**; mỗi bộ phận có viền riêng 1 px (mesh mỏng) để giữ nét vẽ tay.

**Yêu cầu đọc được ở cỡ điện thoại:** ở ảnh 390px chiều ngang, hai mắt phải tách khỏi da bằng tương phản ≥ 4.5:1 và mỗi mắt ≥ 4 px (Gate 12).

### 5.3. Khung xương và cơ thể (`engine/rig/`)
- Cây khớp rõ ràng: `root → hips → spine → neck → head`; `shoulder → elbow → wrist(hand)`; `hip → knee → ankle(foot)`. Mọi hành động hiện có (hàm thuần `(frame, params) → pose`) được **giữ nguyên chữ ký**, chỉ đổi cách áp pose lên xương.
- **Tay/chân có thể tích:** thân tay/chân thon dần (taper), khuỷu và đầu gối có khối; **bàn tay dạng găng (mitten)** với 5 tư thế: `open, relaxed, grip_small, grip_handle, point`; **giày** có đế phẳng (đế là điểm tiếp đất cho `assertGrounded`).
- **Quần áo theo lớp** (`top, bottom, shoes, neck`, phụ kiện): mỗi lớp là mesh Toon riêng lấy màu từ `palette`.
- **Chuyển động phụ (follow-through) tất định:** khăn, đuôi, tai, mũ lấy mẫu **pose chính ở khung `f − k`** (k theo từng phần) rồi nội suy, không mô phỏng vật lý có trạng thái → render lại vẫn giống hệt.
- **Foot planting (`footPlant.ts`):** khi đứng, vị trí thế giới của hai bàn chân bị khóa; khi đi, bước chân theo **quãng đường** (stride length) chứ không theo thời gian, để không trượt chân. Chỉ số: độ trượt chân ≤ `footSlideMax` trong tokens.

### 5.4. Character Creator (CLI + tab "Nhân vật")
- Chọn bộ phận từ thư viện, đổi màu theo ô palette (`skin/primary/secondary/accent`), nút **Ngẫu nhiên theo seed**, xem trước xoay 360°.
- Xuất `characters/<id>.character.json` và bộ ảnh `char:sheet`: **turnaround** (trước, 3/4, bên, sau), **bảng biểu cảm** (8), **bảng khẩu hình** (8 hình miệng), chiều cao so với cửa/bàn (kiểm tỷ lệ).
- Thư viện bộ phận mục tiêu (tối thiểu): 6 kiểu đầu/tai, 8 kiểu mắt, 4 mũi, 5 miệng nền, 12 kiểu tóc/mũ, 5 thân hình, 20 món trang phục, 12 phụ kiện.
- **Dàn nhân vật** (V7): Host + 8 kiểu — trẻ em, ông già, bà già, trưởng làng bụng to, thương nhân, học trò, thư sinh/ học giả, dân làng — mỗi kiểu nhận ra bằng **silhouette** (Gate 14).

### 5.5. Lớp diễn xuất và biến dạng (`engine/rig/acting/`)
- **Tỷ lệ cách điệu** (`tokens/scale.ts`, mục `proportion`): đầu = 0.38 chiều cao nhân vật (Host); trẻ em 0.42; ông/bà già 0.32; trưởng làng 0.34. Tay chân dày 0.09–0.12 bề rộng đầu. Chỉ co dãn **nhân vật**, không co dãn vật. Với prop cầm tay hoặc hero cần đọc rõ ở 390px, sidecar được khai `readability_scale` ∈ [1.0, 1.25] (G10 tính theo hệ số này).
- **Squash & stretch:** thang tỷ lệ theo nhóm xương/mesh, bảo toàn thể tích (`sx = sz = 1/√sy`), pivot ở chân hoặc đáy vật; biên độ tối đa `squash.max = 0.18`. Dùng cho đáp đất, nhảy, giật mình, va chạm; không dùng skinning theo đỉnh.
- **Anticipation / overshoot / settle:** mỗi động từ (mục 6.3) khai profile `{ anticipation: n khung, overshoot: %, settle: n khung }` và easing trong tokens (`easeOutBack`, `easeInOutCubic`…). Lấy mẫu theo twos.
- **Hold sống (moving hold):** khi `hold` hoặc đứng nghe, thêm lớp idle tất định theo `characterId`: thở (thân ±1.5%, chu kỳ ~48 khung), dồn trọng tâm (hông ±0.01 CH mỗi 2–3 giây), đầu trôi nhẹ. Không có khung nào nhân vật "đóng băng".
- **Mắt dẫn trước:** mắt quay 3–5 khung trước đầu (đã có ở `gaze.ts`); chớp mắt ngay trước cú quay đầu lớn.
- **Smear (tùy chọn, chỉ `fast_action`):** 1 khung kéo giãn mesh ×1.4 theo hướng chuyển động, kèm `speed_lines`.
- **Tư thế theo mood** (`tokens`): `sad` đầu cúi 8° vai sụp; `angry` thân nghiêng tới, cằm hạ; `smug` ngực ưỡn, đầu ngửa nhẹ; `scared` co vai, trọng tâm lùi. Mood quyết định cả `expression`, `posture` lẫn FX2D.
- **Key pose đọc bằng silhouette:** mỗi hành động có 2–3 key pose; silhouette của hai key pose liên tiếp phải khác nhau (IoU < 0.90), nếu không thì thêm biên độ.


---

## 6. HỆ THỐNG TƯƠNG TÁC VỚI VẬT THỂ (`engine/interaction/`)

### 6.1. Điểm neo và sidecar
Mỗi asset có `*.asset.json`:
```json
{ "id": "oil_lamp", "category": "prop", "real_size_m": [0.14, 0.24, 0.14],
  "tags": ["light_source", "carryable"],
  "anchors": {
    "grip_r":   { "pos": [0.0, 0.10, 0.07], "rot": [0, 0, 0], "hand_pose": "grip_handle" },
    "place_bottom": { "pos": [0, 0, 0] },
    "light_point": { "pos": [0, 0.16, 0] }
  },
  "interact": ["pick_up", "put_down", "hold", "carry"],
  "budget": { "tris": 1200 },
  "license": "CC0-1.0", "source_url": "..." }
```
Cảnh có thêm các điểm neo: `table_top_center`, `door_handle`, `door_swing`, `chair_seat`, `shelf_slot_N`, `stage_mark_*` (vị trí đứng định sẵn cho nhân vật).

### 6.2. IK và tay
- **IK hai xương giải tích** (vai–khuỷu–cổ tay) có vector cực (pole) để khuỷu không gập ngược; tương tự cho chân khi ngồi/leo bậc.
- **Giới hạn tầm với:** tại khung nắm, khoảng cách vai → neo ≤ 0.95 × chiều dài tay. Nếu vượt, planner dịch nhân vật tới `stage_mark` gần nhất đạt điều kiện.
- Tay chuyển tư thế (`open → grip_handle`) trong 4–6 khung khi gần neo.

### 6.3. Động từ (mỗi động từ một file, hàm thuần trả về lịch trình theo khung)
| Động từ | Neo cần | Các pha | Kiểm tiếp xúc (`assertContact`) |
|---|---|---|---|
| `walk_to(mark)` | `stage_mark`, vùng đi được | quay → đi theo đường dẫn → dừng, quay theo hướng chỉ định | không giao khối cản; trượt chân ≤ ngưỡng |
| `look_at(target)` | — | mắt → đầu → thân (nếu góc lớn) | — |
| `pick_up(prop)` | `grip_*`, `place_bottom` | tiến → với tay → nắm → nâng | tại khung nắm: cổ tay cách `grip` ≤ ε; từ đó prop gắn vào tay |
| `put_down(prop, target)` | `place_bottom`, neo đích | mang tới → hạ → thả | tại khung thả: đáy prop chạm mặt đích (≤ ε); prop thành vật của cảnh |
| `hold(prop)` | `grip_*` | giữ ở tư thế đọc được (cách cơ thể, thấy rõ prop từ camera) | prop không chạm mặt/ngực nhân vật |
| `carry(prop)` | `grip_*` | đi + lắc nhẹ | prop theo tay đúng; không xuyên thân |
| `open_door(door)` | `door_handle`, `door_swing` | với tay → nắm → xoay cánh theo bản lề → bước qua | cánh cửa quay đúng trục; nhân vật không xuyên cánh |
| `sit(seat)` | `chair_seat` | tới → quay lưng → hạ hông → chân đặt sàn | hông chạm mặt ghế (≤ ε); chân chạm sàn |
| `point_at(target)` | — | tay duỗi tới hướng mục tiêu, mắt nhìn mục tiêu | tia tay đi qua mục tiêu (sai số góc ≤ 10°) |
| `hand_over(prop, to)` | `grip_*` | hai nhân vật tới điểm gặp, tay trao | khoảng cách hai tay ≤ ε tại khung trao |
| `read(book)`, `write`, `drink/eat` | neo riêng | giữ ở vị trí đọc được, mắt nhìn vật | prop ở khoảng cách đọc, không xuyên mặt |

### 6.4. Ràng buộc chung
- Vật được cầm chỉ **đổi chủ** (cảnh ↔ tay) tại đúng khung `grasp` / `release` của động từ; ngoài ra vị trí vật là hàm của tay hoặc của cảnh, không bao giờ trôi tự do.
- Nhân vật–nhân vật: quay mặt nhau theo `look_at`; khoảng cách đối thoại mặc định 0.9–1.4 CH; không chồng khối nhau.
- Đường đi (`nav.ts`): lưới 0.1 đơn vị, A* tất định + làm mượt; vùng đi được và vật cản (AABB) lấy từ `SceneSpec`.

### 6.5. Cú pháp kịch bản mở rộng (tương thích ngược)
```
{#L012 mood=sad visual=oil_lamp,old_desk act=walk_to(table_front);look_at(oil_lamp);pick_up(oil_lamp);hold(oil_lamp)} Câu thoại...
```
`act=` là chuỗi động từ chạy tuần tự, mỗi động từ nhận số khung từ planner (mặc định chia theo thời lượng câu, động từ chuyển động chiếm trước, `hold` chiếm phần còn lại). Cú pháp cũ `action=hold` vẫn hợp lệ và được ánh xạ sang `hold` không prop.

---

## 7. HỆ THỐNG CẢNH

### 7.1. `SceneSpec.json`
```json
{
  "id": "old_study", "type": "interior_room", "pack": "storytelling",
  "world_scale": "from_tokens",
  "shell": { "size_m": [4.2, 2.7, 3.6],
             "floor":  { "material": "wood_planks_dark", "rug": [{ "id": "rug_worn", "pos": [0, 0.1], "size_m": [1.6, 1.1] }] },
             "walls":  { "material": "wallpaper_stripe_faded", "wainscot": "wood_panel", "baseboard": true, "crown": true },
             "openings": [ { "kind": "window", "wall": "left", "pos": 1.4, "size_m": [1.1, 1.3], "sill_m": 0.9 },
                           { "kind": "door",   "wall": "back", "pos": -1.2, "size_m": [0.9, 2.0] } ] },
  "zones": { "focal": "desk_area", "walkable": "poly:...", "stage_marks": { "table_front": [0.5, 0, 0.3] } },
  "dressing": { "must_have": ["desk_wood", "oil_lamp", "bookshelf_tall"],
                "semantic": ["chair_wood", "scroll_pile", "inkwell"],
                "decor": { "count": [8, 14], "pool": ["book_stack", "candle", "cup_ceramic", "paper_loose", "plant_pot"] },
                "foreground_occluders": ["curtain_edge_left"] },
  "lighting": { "time": "night", "key": { "kind": "window_moon", "dir": [0.5, -0.8, -0.3], "color": "#9fb8ff", "intensity": 0.6 },
                "practicals": [ { "anchor": "light_point:oil_lamp", "color": "#ffb45a", "radius_m": 1.6, "intensity": 1.0 } ],
                "ambient": { "color": "#2b2f45", "intensity": 0.35 } },
  "atmosphere": { "dust_motes": 40, "fog": 0.0, "vignette": 0.25 },
  "camera_slots": { "wide": {}, "desk_medium": {}, "door_ots": {}, "insert_lamp": {}, "high": {} }
}
```
Ngoài `interior_room` có `exterior_street` (nền đất, mặt tiền nhà, vỉa hè, trời gradient, hậu cảnh silhouette xa) và `exterior_open` (sân, đồng, bến) — mỗi loại một bộ dựng, cùng cơ chế `zones/dressing/lighting/camera_slots`.

### 7.2. Dựng vỏ phòng (`buildShell.ts`)
- Vỏ **kín**: sàn, 4 tường có **độ dày**, trần (có thể ẩn khi camera `high_angle` nhưng tường vẫn khép kín), phào chân tường, phào trần, ốp lambri; lỗ cửa/cửa sổ khoét thật (khung + kính + cánh).
- Camera luôn nằm trong vỏ hoặc nhìn qua một tường được **ẩn có chủ đích** (tường thứ tư). Gate 11 kiểm không để lộ khoảng trống.

### 7.3. Vật liệu Toon thủ tục (`materials.ts`)
- Sàn ván gỗ (CanvasTexture 512², lặp, biến thiên theo seed), giấy dán tường họa tiết sọc/hoa, gỗ, vải, kim loại, gạch, đá, cỏ, đất. Tạo **một lần**, cache theo `materialId+paletteId`.
- Mỗi cảnh dùng một **palette 5 màu** theo pack và thời điểm; quy tắc giá trị: hậu cảnh tối/trung tính, trung cảnh trung bình, **điểm nhấn sáng/bão hòa chỉ ở vùng focal**.

**Painterly cho nền (phần "2D" của phong cách lai):**
- Texture nền sinh thủ tục kiểu **nét cọ** (noise nhiều octave + sọc ngang/dọc, 512²), dao động giá trị ≤ 8% để nền không "phẳng chết" mà vẫn không tranh chú ý với nhân vật.
- Hậu cảnh (tường, trời, xa): gradient màu theo độ sâu + texture cọ, **không viền**. Trung cảnh: viền hậu kỳ mảnh. Focal: viền rõ.
- **Bóng hình khối cứng** từ nguồn sáng chính (ví dụ ô cửa sổ đổ xuống sàn thành hình thang sáng có mép cứng) dùng decal; đây là chi tiết thể hiện ánh sáng rẻ và đọc rõ nhất ở cỡ điện thoại.
- Áp `valueHierarchy` (mục 2A.8) khi tạo vật liệu: cùng một `materialId` có biến thể `back/mid/char` theo lớp độ sâu.

### 7.4. Dressing Engine (`dress.ts`, tất định theo seed)
1. Đặt vật `must_have` vào vị trí chuẩn của bố cục (focal theo quy tắc một phần ba).
2. Đặt vật `semantic` quanh focal theo luật gần-gũi (ghế cạnh bàn, đèn trên bàn, cuộn giấy gần ghế).
3. Rải vật `decor` bằng Poisson-disc có kiểm va chạm AABB và luật **dựa tường / đặt trên mặt bàn kệ / đặt sàn**.
4. Thêm **lớp tiền cảnh** (rèm, cột, chậu cây) che nhẹ mép khung ở camera tương ứng.
5. Hệ số xoay nhẹ, lệch nhẹ (±3–6°) để cảnh đỡ "bày sẵn"; không vật nào lơ lửng (đáy chạm mặt đỡ).
6. Mật độ mục tiêu cho mỗi camera slot: **1 vật focal + 3–5 vật ngữ nghĩa + 6–12 vật trang trí** nhìn thấy trong khung.

### 7.5. Ánh sáng có động cơ (`lighting.ts`)
- Một **nguồn sáng chính** có lý do (cửa sổ, trăng, mặt trời, cửa mở); một đèn phụ có bóng tối đa; đèn thực tế (đèn dầu, nến) là **point light không bóng + vầng sáng phát quang (billboard/emissive) + vệt sáng dưới sàn (decal)**.
- **Bóng khớp nguồn sáng:** hướng bóng nhân vật/prop tính từ nguồn sáng chính. Tier `mid`: blob shadow nhưng **xoay và kéo giãn theo hướng sáng**.
- AO giả: decal tối nhẹ dưới đồ nội thất, ở góc tường–sàn, dưới thảm.
- Rim light nhẹ cho nhân vật ở cảnh tối để tách khỏi nền.
- **Đèn riêng cho nhân vật (`characterLight`):** hướng lệch tối đa `STYLE.characterLight.maxYawOffsetDeg` so với sáng cảnh để mặt luôn có bóng cel đẹp; bóng đổ trên sàn vẫn tính theo nguồn sáng chính của cảnh.
- Vùng tối của vật liệu dùng `shadowTint` (lệch lạnh), không dùng đen; ánh sáng practical (đèn dầu, nến) đổi màu bóng sang ấm/đỏ cam trong bán kính của nó.

### 7.6. Khí quyển
Hạt bụi trong chùm sáng (instanced), sương nền (gradient theo độ sâu), vignette (lớp phủ gradient trong composition). Tất cả tất định theo khung và seed.

### 7.7. Camera slot
Mỗi `camera_slots` là preset có tên kèm **khung hợp lệ** (phải thấy focal, không thấy ngoài vỏ, có ≥ 3 lớp sâu). Planner chỉ chọn camera trong các slot của cảnh rồi vẫn tuân Gate 3 (đa dạng góc máy).

### 7.8. Hậu kỳ phong cách (`engine/style/post.ts`)
Thứ tự một `EffectComposer` duy nhất, mọi bước **tất định theo số khung** (không dùng thời gian thực):
1. Render cảnh (nhân vật có hull, môi trường không hull).
2. Pass viền môi trường (depth + normal, mục 2A.3).
3. Color grade thủ tục theo palette và `time` (bóng lạnh, vùng sáng ấm; LUT tính từ palette, không dùng ảnh ngoài).
4. **Paper grain:** tile noise 512², blend multiply `grainOpacity`, đổi offset mỗi `grainEveryFrames` khung theo seed (tạo cảm giác tranh vẽ).
5. Halation/bloom nhẹ cho practical light (chỉ tier high).
6. Vignette (đã có).

Ngân sách: tổng hậu kỳ ≤ +30% thời gian render (`STYLE.post.perfOverheadMax`), đo bằng `npm run perf` ở V1B và V5; tắt theo tier ở bảng 2A.9.


---

## 8. PIPELINE ASSET CC0 (`tools/asset-import` + `engine/assets/`)

**Nguồn cho phép (CC0, dùng thương mại không cần ghi công):** Kenney, Quaternius, KayKit, Poly Haven (model). Với mỗi bộ: lưu ảnh chụp/bản sao trang license vào `docs/ASSET_LICENSES/<bộ>/` và ghi `source_url`, `license: "CC0-1.0"`. **Không nhập** asset yêu cầu ghi công (CC-BY) hay giấy phép không rõ.

Quy trình `asset:import`:
1. Đọc GLB/glTF, **chuẩn hóa**: đơn vị mét, pivot ở đáy giữa, trục Y lên, trục Z hướng trước.
2. **Tối ưu** (gltf-transform: prune, dedup, quantize; giảm tam giác nếu vượt ngân sách): prop ≤ 3.000 tam giác, nội thất ≤ 6.000, nhà/mặt tiền ≤ 15.000; texture ≤ 1024².
3. Sinh `*.asset.json` (mục 6.1) với `real_size_m` **đo từ bounding box** và anchors do agent đặt, kèm ảnh tĩnh xác nhận anchors.
4. Ghi vào `asset-catalog.json` (id, category, tags, license, source_url, tris, kích thước).
5. **Toon-ify lúc chạy (`toonify.ts`):** thay mọi vật liệu bằng `MeshToonMaterial` dùng gradient 3 dải, giữ màu gốc/texture gốc (tối đa 1 texture/asset); thêm viền Inverted-Hull chỉ cho vật `hero` và trung cảnh; **hậu cảnh không viền** để tiết kiệm draw call.
6. **Gộp mesh tĩnh** theo vật liệu (`merge.ts`) cho mọi vật không tương tác; vật lặp dùng `InstancedMesh`.
7. Tải asset qua `loadAsset()` bọc `delayRender/continueRender` và preload; quá 60 giây thì báo lỗi rõ ràng.

Bộ asset tối thiểu cho pack Kể chuyện (V4): 12 đồ nội thất, 15 prop cầm tay/để bàn, 10 vật trang trí, 8 kiến trúc (cửa, cửa sổ, cột, cầu thang, hàng rào), 10 thiên nhiên/ngoại thất, 6 phương tiện/dụng cụ nền.

---

## 9. CỔNG KIỂM MỚI (cộng vào hệ thống QA hiện có)

| Gate | Loại | Kiểm tra | Ngưỡng Pass |
|---|---|---|---|
| G10 Tỷ lệ & logic cảnh | **Auto** | Kích thước thế giới mỗi vật so `real_size_m × world_scale × readability_scale` (±15%; `readability_scale` ∈ [1.0, 1.25], mặc định 1.0, chỉ khai cho prop cầm tay/hero để đọc được ở 390px); nhân vật so với cửa/bàn/ghế theo bảng tỷ lệ; vật đặt đáy chạm mặt đỡ; không giao khối ngoài ý muốn | 0 vi phạm |
| G11 Không lộ khoảng trống & chiều sâu | **Auto** | Bắn tia từ 4 góc + tâm khung camera: mọi tia trúng vỏ cảnh; đếm số dải độ sâu có vật nhìn thấy | 0 tia hụt; ≥ 3 dải sâu |
| G12 Khuôn mặt đọc được | **Auto** | Ảnh nhân vật 390px: đủ 2 mắt, tương phản mắt–da ≥ 4.5:1, mũi/miệng hiện diện theo spec; biểu cảm khác nhau ≥ ngưỡng giữa `happy/sad/angry`; đo thêm ở yaw ±60° (face slide): mắt gần camera vẫn đọc được | đạt cả 3 |
| G13 Tương tác chạm đúng | **Auto** | `assertContact` ở khung nắm/thả/ngồi/mở; vật theo tay đúng; chân bám sàn; trượt chân | 0 lỗi |
| G14 Silhouette phân biệt | **Auto** | Render silhouette phẳng ở góc trước: IoU giữa hai nhân vật bất kỳ trong cùng cảnh | IoU < 0.80 |
| G15 Đồng nhất phong cách | **Auto** | Duyệt scene graph: mọi mesh dùng vật liệu Toon của hệ thống; không texture ngoài catalog; asset đều có license CC0 trong catalog | 0 vi phạm |
| G16 Chống "phẳng" (đã sửa cho toon) | **Auto** | Chia khung thành ô 32×32. Ô **"chết"** = độ lệch chuẩn độ sáng thấp **và** mật độ cạnh (Sobel) thấp **và** nằm ngoài mặt nạ nhân vật/prop hero (mảng màu phẳng của nhân vật là chủ đích toon, không bị tính). Đo tỷ lệ ô chết trên **vùng nền** | ≤ 35% vùng nền |
| G17 Thẩm mỹ cảnh/nhân vật | **Manual** (CP) | Chủ dự án duyệt contact sheet theo checklist: tổng thể, điểm nhấn, màu, cảm xúc | do chủ dự án quyết |
| G18 Viền nhất quán | **Auto** | Ảnh 390px, trên mặt nạ nhân vật: độ dày viền silhouette (px), độ lệch giữa các khung liên tiếp, độ kín của viền | độ dày trong khoảng tokens; lệch ≤ 25%; kín ≥ 95% chu vi |
| G19 Dải sáng và palette | **Auto** | Lượng tử hóa vùng nhân vật: số cụm sáng chủ đạo ≤ `celBands` × số màu palette dùng; ΔE các cụm chính so palette ≤ ngưỡng; bão hòa nhân vật ≥ nền × 1.15 | đạt cả 3 |
| G20 Nhịp chuyển động | **Auto** | Pose nhân vật tại khung 2k và 2k+1 giống hệt (trừ cửa sổ `fast_action`); camera/nền không bị quantize; tỷ lệ `fast_action` ≤ `maxShareOfShot` | 0 vi phạm |
| G21 Tách nhân vật khỏi nền | **Auto** | Tương phản độ sáng giữa mặt nạ nhân vật và vành 24 px quanh nó ≥ 1.6:1 **hoặc** viền/rim đạt G18; chiều cao nhân vật ≥ `minCharHeightFrac` theo cỡ shot (khung dọc 9:16) | đạt |

Ngưỡng cụ thể đặt trong `tokens` và hiệu chỉnh ở V0/V1 dựa trên ảnh hiện trạng (kỳ vọng: shot S003 hiện tại **fail** G11 và G16 và G12 — đó là điểm xuất phát để chứng minh cải thiện).

---

## 10. LỘ TRÌNH (V0–V8, có V1B chèn sau V1)

### V0 — Kiểm kê hiện trạng và đường cơ sở
- T01 `verify V0`; chạy toàn bộ test hiện có và ghi kết quả.
- T02 Đọc code engine hiện tại (`Actor3D`, `ToonMesh`, `ShotRunner`, cảnh `old_study`, `Root`, UI). Viết `docs/audit-visual.md`: sơ đồ module, nơi gắn prop vào tay, cách dựng cảnh, chỗ hardcode kích thước, đối chiếu 7 lỗi ở mục A kèm vị trí code.
- T03 Lưu **golden stills** hiện tại (mọi shot của Demo 30s, 3 tier) vào `studio-core/test/golden-v0/`.
- T04 Dựng `tools/visual-metrics` (vùng phẳng, tương phản mặt, void, silhouette) và chạy trên golden để lấy **số liệu xuất phát**.
- **Exit V0:** audit + số liệu xuất phát có trong `docs/audit-visual.md`. **CP-V0:** chủ dự án đọc audit, cung cấp 3–6 ảnh tham chiếu phong cách vào `docs/style-refs/` (nếu có; không có thì agent dùng ảnh S003 làm mốc "chưa đạt" và mô tả phong cách mong muốn trong style-bible).

### V1 — Chuẩn tỷ lệ, schema, cổng kiểm
- T01 `verify V1`.
- T02 `tokens/scale.ts`: **1 CH = chiều cao nhân vật chuẩn (đầu + thân + chân) tương ứng 1,7 m ngoài đời**; `world_scale = 1.0 / 1.7 (CH trên mét)`. Bảng kích thước tham chiếu tính bằng mét thật (cửa 2,0 m; bàn 0,75 m; ghế ngồi 0,45 m; cốc 0,10 m; cửa sổ ngưỡng 0,9 m; tủ sách 2,0 m; v.v.); engine nhân với `world_scale`. Cho phép hệ số "chibi" duy nhất `headExaggeration` (nếu cần) nhưng **không** co dãn vật.
- T03 Schema `SceneSpec`, `CharacterSpec`, `AssetSidecar`, `InteractionPlan`; mở rộng parser `act=`.
- T04 Cổng G10, G11, G16 (và hạ tầng chạy gate theo shot).
- T05 Cập nhật `ep:qa` để hiện các gate mới trong tab Kiểm duyệt QA.
- **Exit V1:** shot hiện tại báo lỗi G10/G11/G16 đúng như mong đợi; test cho dữ liệu đúng/sai.

### V1B — Style Lock (Look-Dev Slice) — *mới, làm trước khi xây hàng loạt*
Mục đích: **khóa diện mạo lai 3D–2D** trên **1 nhân vật (Host) × 1 cảnh (`old_study` dựng tạm) × 1 prop** trước khi đầu tư mặt, rig, asset. Đổi phong cách sau V3 tốn gấp nhiều lần.
- T01 `verify V1B`.
- T02 `tokens/style.ts`, `tokens/timing.ts`; `ToonMaterialFactory` (cel bands, shadow tint, rim, spec) thay mọi vật liệu hiện có; giữ cờ `style.legacy` để so sánh A/B.
- T03 Outline System: hull theo pixel màn hình + biến thiên nét; pass viền hậu kỳ cho môi trường; kiểm draw call.
- T04 Stepped timing (`quantizeFrame`) áp lên `Actor3D` và vật cầm; line boil; Gate G20.
- T05 Post stack (grade, paper grain, halation) + texture nền painterly; đo `perf` (≤ +30%).
- T06 FX2D: 6 hiệu ứng đầu (`dust_puff, impact_star, sweat_drop, exclaim, question, sparkle`); mở rộng parser `fx=`.
- T07 `style:lookdev`: contact sheet bật/tắt từng lớp (A/B), 3 tier, khung 390px.
- T08 Gate G18, G19, G21; hiệu chỉnh ngưỡng theo `docs/style-refs/`.
- **Exit V1B:** `product/_dev/lookdev-sheet.png` và clip 5 giây "Host đi – dừng – quay đầu" đạt G18–G21; draw call ≤ 400; golden mới `golden-v1b/` được tạo có chủ ý. **CP-V1B:** chủ dự án duyệt khung hình và clip theo ảnh tham chiếu; **khóa `tokens/style.ts`** (đổi sau đó cần ADR).


### V2 — Khuôn mặt, khung xương, bàn tay, giày
- T01 `verify V2`.
- T02 Face System: mắt, mày, mũi, miệng (atlas 8 hình), gaze, chớp mắt, 8 biểu cảm.
- T03 Refactor rig sang cây khớp; **giữ nguyên** các hàm hành động hiện có; bàn tay 5 tư thế; giày; tay/chân có taper.
- T04 `footPlant` + `followThrough`; cập nhật `assertGrounded` theo đế giày.
- T05 `char:sheet` (turnaround + biểu cảm + khẩu hình); Host Méo Cam v2; cập nhật `docs/style-bible.md`.
- T06 Cổng G12, và test hồi quy: mọi hành động cũ vẫn pass `assertGrounded`, render hai lần cho ảnh giống hệt.
- T07 Acting layer (mục 5.5): tỷ lệ cách điệu, squash & stretch, anticipation/overshoot/settle, hold sống, tư thế theo mood; test tất định và G20. Face cheat (mục 5.2) gộp vào T02.
- **Exit V2:** `product/_dev/host-sheet.png`. **CP-V2:** chủ dự án duyệt mặt, tỷ lệ và biểu cảm Host (chỉnh thông số `face.ts` tại đây).

### V3 — Lõi tương tác
- T01 `verify V3`.
- T02 Hệ neo (`anchors.ts`) + sidecar cho 5 prop thử (đèn dầu, thư, sách, cốc, chìa khóa) và cảnh thử (bàn, ghế, cửa).
- T03 IK hai xương + `handPoses` + giới hạn tầm với.
- T04 Động từ theo thứ tự: `look_at → walk_to → hold → pick_up → put_down → carry → point_at → sit → open_door → hand_over → read/drink`. Mỗi động từ có `interact:demo` và test `assertContact`, kèm profile diễn xuất (anticipation/overshoot/settle) và FX2D kích hoạt (mục 5.5, 2A.6).
- T05 `nav.ts` (lưới + A* + làm mượt) với vật cản.
- T06 Gate G13.
- **Exit V3:** clip `InteractionShowcase.mp4`: nhân vật đi tới bàn, nhìn đèn, **nhấc đèn đúng quai**, mang đi, đặt xuống, ngồi, mở cửa; 0 lỗi G13. **CP-V3:** chủ dự án xem clip.

### V4 — Pipeline asset CC0
- T01 `verify V4`.
- T02 `asset:import` và `asset:check`; sidecar, catalog, ảnh chụp license.
- T03 `toonify.ts` + `merge.ts` + `loadAsset.ts`; ngân sách tam giác/texture; Gate G15.
- T04 Nhập và chuẩn hóa bộ asset tối thiểu của pack Kể chuyện (mục 8), có anchors cho mọi prop `carryable`.
- T05 Ảnh tĩnh "catalog sheet" từng nhóm asset (cỡ điện thoại) để duyệt nhanh.
- **Exit V4:** `asset:check` xanh; mọi asset có license CC0 hợp lệ; một cảnh thử đặt 30 asset vẫn ≤ 400 draw call.

### V5 — Scene Builder và cảnh chuẩn `old_study`
- T01 `verify V5`.
- T02 `buildShell` (vỏ kín, phào, lambri, cửa/cửa sổ khoét thật).
- T03 Vật liệu Toon thủ tục + palette theo pack + texture nền painterly + `valueHierarchy` (mục 7.3).
- T04 Dressing Engine (mục 7.4) + camera slot hợp lệ.
- T05 Ánh sáng có động cơ, bóng khớp hướng sáng, AO giả, đèn thực tế có vầng sáng, khí quyển.
- T06 **Dựng lại `old_study` bằng SceneSpec** làm cảnh chuẩn; so sánh trước/sau trên 5 camera slot (golden mới).
- T07 Tab **Bối cảnh**: chọn cảnh, đổi `seed`, đổi thời điểm, xem 5 camera slot, nút xuất ảnh tĩnh.
- **Exit V5:** `old_study` pass G10, G11, G15, G16; ≤ 400 draw call; tốc độ render ≥ sàn ngân sách. **CP-V5:** chủ dự án duyệt contact sheet trước/sau.

### V6 — Thư viện cảnh pack Kể chuyện
- T01 `verify V6`.
- T02 Bộ dựng `exterior_street` và `exterior_open` (đất, mặt tiền nhà, trời gradient, hậu cảnh xa).
- T03 Sáu cảnh, mỗi cảnh 3 biến thể thời điểm (ngày / hoàng hôn / đêm): `old_study`, `corridor_night`, `alley_fog`, `village_yard`, `market_edge`, `bedroom_old`. Mỗi cảnh có ≥ 4 camera slot, `stage_marks` và điểm neo tương tác.
- T04 Cảnh nào cũng qua G10, G11, G15, G16 ở cả ba thời điểm.
- T05 Cập nhật manifest pack `storytelling` (đủ mức `complete` về số bối cảnh).
- **Exit V6:** 18 biến thể cảnh qua cổng; contact sheet toàn thư viện. **CP-V6.**

### V7 — Thư viện nhân vật và Character Creator
- T01 `verify V7`.
- T02 Thư viện bộ phận (mục 5.4) + `partsLibrary` + `randomizeCharacter`.
- T03 Tab **Nhân vật** (chọn bộ phận, đổi palette, seed, xoay 360°, xuất JSON + sheet) và `char:new`.
- T04 Tám kiểu nhân vật ngoài Host; Gate G14 (IoU) cho mọi cặp trong cùng cảnh.
- T05 Đám đông dựng bằng instancing với biến thể theo seed (màu áo, mũ, chiều cao ±8%).
- **Exit V7:** 9 nhân vật qua G12, G14; `char:sheet` cho tất cả. **CP-V7:** chủ dự án duyệt dàn nhân vật.

### V8 — Tích hợp và Demo 30s phiên bản mới
- T01 `verify V8`.
- T02 Planner dùng `stage_marks`, `camera_slots`, `act=`; kiểm `reach` trước khi sinh shot; cảnh báo khi `act` không khả thi.
- T03 Viết lại script `demo-30s` dùng ≥ 3 cảnh, ≥ 3 nhân vật, ≥ 6 động từ tương tác, ≥ 2 cảnh đối thoại hai người.
- T04 Chạy `ep:build` đầy đủ; mọi gate (cũ và G10–G16, G18–G21) xanh hoặc chờ duyệt thủ công (G17).
- T05 Báo cáo hiệu năng (`npm run perf`) và so sánh trước/sau; cập nhật `SKILL.md` và `docs/style-bible.md`.
- **Exit V8:** `Demo 30s v2` hoàn chỉnh, không lỗi tương tác, không lộ khoảng trống, mọi nhân vật có khuôn mặt biểu cảm. **CP-V8:** chủ dự án duyệt bản cuối.

---

## 11. TIÊU CHÍ "XONG" CỦA CẢ KẾ HOẠCH

1. Shot bất kỳ ở cỡ 390px: đọc được nhân vật, biểu cảm và vật đang tương tác.
2. Không có mép phòng hở, không có vật lơ lửng, không có vật xuyên người.
3. Mọi vật cầm/đặt/mở/ngồi có khung tiếp xúc được kiểm bằng máy.
4. Thêm cảnh mới = viết `SceneSpec.json`; thêm nhân vật mới = `CharacterSpec.json`; không sửa code engine.
5. Ngân sách hiệu năng được giữ; hồi quy (V0, sau CP-V1B là golden-v1b) không có thay đổi ngoài ý muốn.
6. Ở cỡ 390px, khung hình **đọc như hoạt hình vẽ tay**: mảng màu phẳng, viền nhất quán, nhân vật tách khỏi nền, chuyển động theo nhịp twos (G18–G21 xanh).
7. Đổi tham chiếu phong cách chỉ cần sửa `tokens/style.ts` và `tokens/timing.ts`, không sửa engine.

---

## 12. RỦI RO VÀ CÁCH GIẢM

| Rủi ro | Giảm thiểu |
|---|---|
| Asset CC0 không đồng phong cách với nhân vật | Toon-ify bắt buộc + palette theo cảnh + Gate 15; thủ tục hóa các vật chính (nơi nhân vật chạm vào) nếu asset ngoài không hợp |
| Draw call/VRAM tăng khi cảnh đầy | Gộp mesh tĩnh, instancing, hậu cảnh không viền, ngân sách tam giác/texture, đo `perf` ở V5 và V6 |
| IK gây khớp gập sai hoặc giật | Pole vector, giới hạn góc khớp, kiểm tầm với trước, test `assertContact` từng động từ |
| Nhân vật xuyên đồ nội thất khi đi | `nav.ts` có vật cản + `stage_marks`; G13 kiểm giao khối |
| Mặt trở nên khó đọc ở khung xa | G12 đo ở 390px; tăng cỡ mắt trong `face.ts` thay vì thêm chi tiết |
| Phạm vi phình to | Thứ tự V0→V1→V1B→V2…V8 cố định; mục lạ → BACKLOG; cắt phạm vi nếu trễ > 30% |
| G16 gốc báo sai trên phong cách toon (mảng màu phẳng là chủ đích) | G16 đã sửa: chỉ đo "ô chết" trên vùng nền, loại trừ mặt nạ nhân vật/prop hero |
| Viền làm tăng draw call | Hull chỉ cho nhân vật + hero prop; môi trường dùng 1 pass hậu kỳ (0 draw call) |
| Stepped timing làm tay và vật cầm lệch nhịp, `assertContact` fail | Quantize **trước** IK và trước khi gắn prop; kiểm `assertContact` trên khung đã quantize |
| Hậu kỳ làm render chậm | Ngân sách ≤ +30%, tắt theo tier (bảng 2A.9), đo `perf` ở V1B và V5 |
| Phong cách lệch tham chiếu sau khi đã xây nhiều | V1B Style Lock + CP-V1B khóa `tokens/style.ts`; đổi sau đó cần ADR |
| Chưa có tham chiếu trực tiếp từ kênh mẫu | Chủ dự án cung cấp 3–6 khung/clip vào `docs/style-refs/` trước CP-V1B; thông số hiện tại chỉ là giá trị khởi tạo |

---

## 13. PROMPT KHỞI ĐỘNG CHO AGENT (dán ở phiên đầu)

```text
Bạn đang nâng cấp dự án meocam-3d-studio đã chạy được. Hãy:
1. Đọc KE_HOACH_CANH_VA_NHAN_VAT.md (tài liệu này) và KE_HOACH_MEOCAM_3D_STUDIO.md (luật chung, hợp đồng dữ liệu, pipeline).
2. Nếu docs/PROGRESS.md đã có mục V<n>, làm tiếp từ NEXT. Nếu chưa, bắt đầu V0-T01.
3. Không đụng vào TTS/giọng đọc. Không viết lại từ đầu; chỉ nâng cấp theo từng giai đoạn.
4. Mỗi task: chạy lệnh nghiệm thu, commit riêng, cập nhật docs/PROGRESS.md.
5. Dừng và báo cáo ở các Checkpoint CP-V0 … CP-V8 hoặc khi ghi vào docs/BLOCKERS.md.
6. Khi sắp hết hạn mức: dừng ở ranh giới task, commit, cập nhật PROGRESS.md và liệt kê việc đã kiểm/còn lại.
7. Phong cách hình ảnh là **hoạt hình lai 3D–2D Toon** (mục 2A). Làm V1B Style Lock ngay sau V1; không đổi `tokens/style.ts` và `tokens/timing.ts` sau CP-V1B nếu chưa có ADR.
```

---

## 14. CÂU HỎI CẦN CHỦ DỰ ÁN XÁC NHẬN (trước hoặc tại CP-V1B)

1. **Tham chiếu:** 3–6 khung hình/clip của phong cách mong muốn (để hiệu chỉnh `tokens/style.ts`).
2. **Khung xuất:** 1080×1920, 24 khung/giây có đúng không?
3. **Nhịp:** twos (12 pose/giây) cho toàn bộ nhân vật, hay twos cho đi lại và ones cho diễn xuất mặt?
4. **Viền:** màu mực tối theo màu gốc (mặc định) hay đen tuyền cho mọi vật?
5. **Tỷ lệ:** Host đầu 0.38 chiều cao (mặc định) có hợp không, hay muốn chibi hơn/thực hơn?
6. **Mức "vẽ tay":** bật `lineBoil` và `paper grain` mặc định hay chỉ ở tier mid/high?

## 15. NHẬT KÝ THAY ĐỔI SO VỚI BẢN TRƯỚC

| Mục | Thay đổi |
|---|---|
| Đầu tài liệu, A | Ghi chú v2; thêm 4 chẩn đoán phong cách (giả thuyết, V0 xác nhận) |
| 1 (luật 7) | Ngoại lệ có kiểm soát cho golden khi khóa phong cách |
| 2A (mới) | Style Bible, tokens `style.ts`/`timing.ts`, outline, twos, FX2D, tier |
| 3, 4 | Thư mục `engine/style`, `engine/fx2d`; lệnh `style:lookdev`, `style:check` |
| 5.1, 5.2, 5.5 | `style`/`acting` trong CharacterSpec; mặt 2D trên đầu 3D; lớp diễn xuất |
| 7.3, 7.5, 7.8 | Nền painterly, bóng hình khối cứng, `characterLight`, hậu kỳ |
| 9 | G10 thêm `readability_scale`; G12 đo ở yaw ±60°; **G16 sửa**; thêm G18–G21 |
| 10 | Giai đoạn **V1B**; thêm T07 vào V2; bổ sung V3, V5, V8 |
| 11, 12, 13 | Thêm tiêu chí 6–7, 6 rủi ro mới, mục 7 của prompt khởi động |
