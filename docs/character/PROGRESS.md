# Tiến độ Đại Tu Xưởng Nhân Vật 3D (Character Workshop Overhaul)

> **Lưu ý hạ tầng sandbox**: Môi trường workspace hiện tại không khởi tạo repository `.git` (không có commit SHA). Toàn bộ kết quả dưới đây được đo trực tiếp từ lệnh CLI/Vitest thực thi trên codebase hiện hành.

## Tổng quan các giai đoạn (C0 → C11)

| Giai đoạn | Mục tiêu chính | Trạng thái | Lệnh nghiệm thu & Kết quả đo thật |
| :--- | :--- | :--- | :--- |
| **C0** | Chẩn đoán 100% option hiện có (`option-audit.md`) | **DONE** | `docs/character/option-audit.md` hoàn tất — phát hiện dead/weak controls (H1–H6), memory leak không `.dispose()` (H5), ghi đè slot khi đổi archetype (H6). |
| **C1** | Schema `CharacterWorkshopSpec` + 12 Registry + 24 Archetype + Compat + `resolveSpec` | **DONE** | 116 option trên 12 slot, 6 skin tones, 24 archetypes; `CharacterWorkshopSpecSchema` (Zod strict, `specRevision: 2`); `resolveSpec()` không silent fallback; `npm run char:test` PASS. |
| **C2** | `buildBody` (10 thân hình Lathe + depthRatio) + `buildHead` (8 dáng đầu deformed ellipsoid + deformed-normal outline) | **DONE** | `bodyType` 10/10 & `headShape` 8/8 vượt ngưỡng C2 & C4; max vertex error = `0.000H`; outline khớp bề mặt biến dạng. |
| **C3** | `buildFace` — 9 `eyeStyle`, 7 `brow`, 8 `expression`, 9 `viseme`, blush & `catFeatures.whiskers` dán sát bề mặt cong | **DONE** | Toàn bộ 33 option khuôn mặt PASS (`maxSurfaceErr <= 0.002H`, 0 góc lỗi trượt mặt >35° trên cả 8 `headShape`); tự động kích hoạt tròng trắng sclera trên da `tan/brown/deep` giữ G12 ≥ 4.5:1. |
| **C4** | `buildHeadwear` — 20 kiểu tóc & mũ (bao gồm mũ truyền thống VN: nón lá, khăn đóng, khăn mỏ quạ, khăn vấn, mũ cánh chuồn) + bím/đuôi tóc 3 đoạn | **DONE** | 20/20 headwear PASS `npm run char:audit` (`diff >= 1.5%`, giữ khoảng hở `0.02H` khỏi bề mặt đầu biến dạng). |
| **C5** | `buildOutfit` — 22 bộ trang phục đa lớp adaptive theo `body.params.profile` + `512×512` procedural `DataTexture` LRU cache (64) + tà áo 4 đoạn | **DONE** | 22/22 outfits PASS `npm run char:audit`; cùng 1 `buildCharacter(spec)` dùng cho Preview, Character Sheet PNG và JSON Export (cùng `signature`). |
| **C6** | `buildLimbs` — 6 `footwear` tiếp đất `y = 0.000` + 6 `hands` + tay áo `none/short/long/wide` + kiểm định IoU 24 nguyên mẫu | **DONE** | `npm run char:silhouette` PASS: **Max Pairwise Best-View IoU = `0.8274`** (`be_ti` vs `be_gai`, ngưỡng `<= 0.85`), **0 vi phạm** (`docs/character/silhouette-matrix.md`). |
| **C7** | `buildAccessories` — 16 phụ kiện gắn đúng anchor (`Zero Floating Props`), gồm khăn quàng 3 đoạn, kính, râu, quang gánh, đèn lồng, quạt giấy, ô | **DONE** | 16/16 accessories PASS `npm run char:audit` & `char:test`; mọi phụ kiện ràng buộc anchor với sai số khoảng cách ≤ `0.03H`. |
| **C8** | `char:random` (500 seeds) + `char:lineups` + `char:sheet` + `char:audit` toàn bộ 116 option | **DONE** | `npm run char:audit`: **`total=116, PASS=116, FAIL=0, DEAD=0`**.<br>`npm run char:random -- 500`: `Compat violations: 0`, `Grounding failures: 0`, `Geometry/clip failures: 0`, `Peak draw calls: 36`, `Peak vertices: 22664`. |
| **C9** | `secondaryAnim.ts` — chuyển động phụ deterministic (`idle`, `talk`, `walk`), tà áo 4 đoạn, khăn quàng 3 đoạn, tay áo rộng, tóc đuôi ngựa, run `scared` | **DONE** | `char:test` C9 PASS: cùng `(spec, action, frame)` cho hash hình học giống nhau 100% qua nhiều lần chạy; không dùng `Math.random()` / `Date.now()` / `performance.now()`. |
| **C10** | Đại tu UI `CharacterCreatorDrawer.tsx` + `StudioViewport3D.tsx` + `App.tsx` + `sheetExporter.ts` | **DONE** | 0 dead control; 24 nguyên mẫu + nút **Áp dụng nguyên mẫu** tường minh; Undo/Redo 64 bước (`Ctrl+Z`/`Ctrl+Y`); Diff spec + reset từng slot; Seeded randomizer; Auto-sweep 360° (bước 15°); Live G12 & Value Hierarchy; Xuất/Nhập JSON có kiểm định Zod; Chụp Sheet PNG dùng chung `buildCharacter`. |
| **C11** | Ngân sách hiệu năng & Memory Leak (`dispose()` sau 200 lần đổi option) | **DONE** | `npm run char:perf` PASS: Build `avg=23.36ms, max=92.56ms (<=150ms)`; Draw calls `max=36 (<=40)`; Vertices `max=19826 (<=25000)`; Textures `max=1 (<=3)`; Sau 200 lần swap & `dispose()`: **`geometries=0, materials=0, textures=0`**. |

## Các lần hiệu chỉnh kỹ thuật nổi bật
1. **Sửa lỗi `brow` bị tóc che khuất ở lần chạy `char:audit` đầu tiên**:
   - Lần chạy audit đầu ghi nhận 6 kiểu `brow` có `diff = 0% (DEAD)` vì chỏm tóc `hair_short` (`thetaLength = 0.56π`) và tóc mái (`y = 0.44 * ry`) che kín vùng chân mày.
   - Đã chỉnh lại hình khối thực tế trong `buildHeadwear.ts` (`thetaLength = 0.45π`, `rotX = -0.22`, nâng tóc mái lên `0.72 * ry`) và chỉnh vị trí chân mày trong `buildFace.ts` (`eyeBaseEl + toEl(eyeParams.ry + 0.062)`).
2. **Tăng độ rõ hình khối 3D cho 7 option có điểm sát ngưỡng** (`droopy`, `lash_soft`, `MBP`, `UW`, `pinch`, `grip_handle`, `mustache`) mà **không hạ bất kỳ ngưỡng nào trong `CHARACTER_TOKENS`**.
3. **Sửa `workshopCamera.ts`** để bỏ qua `char_ground_shadow` và `*_outline` khi tính hộp bao tự động `computeCharacterWorldBox`.
4. **Hợp nhất `StudioViewport3D.tsx` sang `buildCharacter(wp.spec)`** cho chế độ Xưởng Nhân Vật kèm `.dispose()` nghiêm ngặt mỗi lần đổi spec hoặc unmount, đồng thời giữ nguyên `Actor3DRig` cho chế độ Sân khấu để không làm vỡ bộ test cũ (`studio.test.ts`, `workshop.test.ts`).

## Sản phẩm đã sinh trong `product/character/`
- `product/character/sheet_host_meocam.png` (`892×1572`, `5,610,961 bytes`, `Signature: f50ea40e2eac13ce`) + `sheet_host_meocam.json`
- `product/character/bodytypes-lineup.png` (10 thân hình)
- `product/character/faces-grid.png` (8 biểu cảm + 9 khẩu hình)
- `product/character/outfits-lineup.png` (22 trang phục)
- `product/character/headwear-lineup.png` (20 tóc & mũ)
