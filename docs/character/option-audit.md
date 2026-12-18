# C0 — Báo cáo Chẩn đoán Option Audit & Nguyên nhân gốc

**Ngày thực hiện:** 2026-12-17  
**Lệnh đo:** `npm run char:audit` + `npx vitest run studio-core/src/character/tests/option-effect.test.ts` (RED test: **5/7 failed**).

## 1. Bảng kết quả đo thực tế (Baseline: `host_meocam` trong `Actor3DRig` hiện tại)

| Slot | Option | Sig đổi? | Front XOR | Max XOR (3 góc) | Region Diff% | Trạng thái | Nguyên nhân gốc |
|---|---|---|---|---|---|---|---|
| `body.type` | `elder` | true | 12.57% | 13.54% | 13.54% | OK (hạn chế: chỉ 4 kiểu, chân/tay không đổi theo dáng, `applyPose` ghi đè `pelvisY`) | H4, H8 |
| `body.type` | `belly_chief` | true | 21.48% | 22.24% | 22.24% | OK (chưa có áo thích ứng profile) | H9 |
| `body.type` | `woman_tuthan` | true | 9.24% | 10.38% | 10.38% | OK (chưa có áo tứ thân/váy riêng) | H4, H9 |
| `head.shape` | `oval_soft` | **false** | **0%** | **0%** | **0%** | **DEAD** | **H3/H4:** không có nhánh trong `Actor3D.ts:230–237`, rơi về mặc định `round_cat` |
| `head.shape` | `square_jaw` | true | 2.22% | 2.22% | 2.22% | OK (chỉ scale đồng dạng, chưa biến dạng jaw/crown/cheek) | H4, H10 |
| `head.shape` | `elder_narrow` | true | 4.21% | 4.21% | 4.21% | OK (mặt gắn phẳng zFront cố định) | H10 |
| `head.shape` | `round_child` | true | 2.29% | 4.71% | 4.71% | OK | H10 |
| `face.eyes` | `oval` | true | 0% | 0.13% | 7.60% | **DEAD DUPLICATE** với `cat_sharp` | **H4:** `FaceRig3D.ts:95–108` không có nhánh cho `cat_sharp` và `oval` |
| `face.eyes` | `cat_sharp` | true | 0% | 0.13% | 7.60% | **DEAD DUPLICATE** (`f305343d == f305343d`) | **H3/H4** |
| `hair_or_hat.id` | `bowl_cut` | true | 1.59% | 1.59% | 1.59% | **WEAK & DUPLICATE** với `side_part` (`93591dc6`) | **H4/H8:** `Actor3D.ts:552` gộp chung 1 nhánh `if` |
| `hair_or_hat.id` | `side_part` | true | 1.59% | 1.59% | 1.59% | **WEAK & DUPLICATE** với `bowl_cut` (`93591dc6`) | **H4/H8** |
| `hair_or_hat.id` | `braids` | true | 4.33% | 4.33% | 4.33% | **DEAD DUPLICATE** với `none` (`5b434982 == 5b434982`) | **H3:** không có nhánh trong `buildHeadgear`, im lặng không vẽ gì |
| `outfit.top` | `ao_ba_ba` | true* | **0%** | **0%** | **0%** | **DEAD (0% hình & màu)** | **H4/H9:** `Actor3D.ts:111–122` chỉ vẽ texture khi `isHost`, hoàn toàn bỏ qua `outfit.top` |
| `outfit.top` | `ao_dai_scholar` | true* | **0%** | **0%** | **0%** | **DEAD (0% hình & màu)** | **H4/H9** |
| `outfit.top` | `tunic_merchant` | true* | **0%** | **0%** | **0%** | **DEAD (0% hình & màu)** | **H4/H9** |
| `outfit.top` | `vest_village` | true* | **0%** | **0%** | **0%** | **DEAD (0% hình & màu)** | **H4/H9** |
| `outfit.bottom` | `pants_brown` | **false** | **0%** | **0%** | **0%** | **DEAD** | **H4:** `Actor3D.ts` không hề đọc `spec.outfit.bottom` |
| `outfit.bottom` | `skirt_traditional` | **false** | **0%** | **0%** | **0%** | **DEAD** | **H4** |
| `accessories` | `glasses` | true** | 0% | 2.18%** | 2.18%** | **DEAD (không vẽ kính)** | **H3:** `Actor3D.ts:185–218` không có nhánh cho `glasses` (diff 2.18% chỉ do mất `satchel_back` của baseline) |

`*` `sigChanged=true` chỉ vì UUID `CanvasTexture` tạo mới, còn hình học/pixel thay đổi **0%**.

## 2. Kết luận kiểm chứng giả thuyết H1–H10

- **H1 (State UI không tới Actor3D):** UI có truyền `spec` vào `Actor3DRig`, nhưng `Actor3DRig` không đọc phần lớn trường (`outfit.top`, `outfit.bottom`, `head.shape:oval_soft`, `hair_or_hat:braids`, `face.eyes:cat_sharp`, `accessories:glasses`).
- **H2 (Cache key thiếu trường):** `getCachedOutfitTexture` chỉ khóa theo `${outfitId}_${variant}_${primary}_${accent}_${secondary}`, thiếu toàn bộ trường `outfit`, `bodyType`, `palette.skin`.
- **H3 (Fallback im lặng `?? default`):** `presets.ts:344` dùng `?? CHARACTER_PRESETS[0]!`; các `if/else` trong `Actor3D.ts` và `FaceRig3D.ts` im lặng rơi vào nhánh mặc định hoặc không vẽ gì.
- **H4 (Generator bỏ qua params):** Xác nhận hoàn toàn trên `outfit.top`, `outfit.bottom`, `head.shape`, `face.eyes`, `hair_or_hat`, `body.type` (tay/chân không đổi theo dáng thân, `applyPose` ghi đè `pelvisY`).
- **H5 (Thiếu dispose khi dựng lại):** `StudioViewport3D.tsx:408` gọi `actorsRoot.remove(customPreviewRig.root)` nhưng **không gọi `dispose()`** trên geometry/material/texture cũ → rò bộ nhớ khi bấm đổi liên tục.
- **H6 (Áp nguyên mẫu ghi đè chỉnh sửa):** Bấm bất kỳ nút nguyên mẫu nào trong `CharacterCreatorDrawer.tsx:150` lập tức thay toàn bộ `spec` không giữ diff hay nút xác nhận "Áp dụng nguyên mẫu".
- **H7 (Preview vs Sheet):** `onCaptureCharacterSheet` trong `App.tsx:763` chỉ gọi `handleExportStill` chụp đúng 1 khung hình hiện tại, chưa dựng Character Sheet đầy đủ từ cùng một builder.
- **H8 (Thay đổi quá nhỏ):** `bowl_cut` / `side_part` chỉ 1.59% XOR (< ngưỡng 2%).
- **H9 (Áo không thích ứng profile thân):** Lớp thân hiện tại chỉ là 1 mesh lathe trơn, không có lớp vỏ áo/tay áo/cổ áo/gấu/phần dưới nhiều lớp thích ứng profile.
- **H10 (Mũ & mặt gắn tọa độ cứng):** `FaceRig3D.ts:84–89` đặt mắt/miệng trên mặt phẳng `zFront` cố định thay vì ánh xạ lên bề mặt đầu đã biến dạng; mũ dùng bán kính cố định thay vì suy ra từ `headShape`.

## 3. Chứng minh Test Đỏ (C0)
`npx vitest run studio-core/src/character/tests/option-effect.test.ts` → **5 failed / 7 tests**:
1. FAIL `head.shape=oval_soft` (signature trùng hoàn toàn baseline).
2. FAIL `outfit.top=ao_ba_ba` (xor=0%, diff=0%).
3. FAIL `outfit.bottom=pants_brown` (signature trùng hoàn toàn baseline).
4. FAIL `hair_or_hat: braids != none` (signature trùng `e346befef894cf94`).
5. FAIL `face.eyes: oval != cat_sharp` (signature trùng `473e28911c2c33ce`).
