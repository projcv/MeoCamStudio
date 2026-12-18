# KẾ HOẠCH NHÂN VẬT: HÌNH KHỐI – TRANG PHỤC – CẤU TẠO
**Dự án:** Méo Cam Studio · **Module:** Xưởng Nhân Vật 3D–2D (`Actor3D`, phong cách Hoạt hình lai 3D-2D Toon chuẩn `@RicksClips3000`)
**Mục tiêu một câu:** Mọi lựa chọn trong Xưởng Nhân Vật (dáng đầu, mắt, mũ/tóc, áo, dáng thân, chiều cao, màu…) phải tạo ra thay đổi nhìn thấy được, lặp lại được, và được kiểm tra bằng test tự động; đồng thời mở rộng kho hình khối/trang phục đa dạng đủ cho 5 trụ cột nội dung.

**Luật vận hành:**
1. **Chẩn đoán trước, sửa sau.** C0 phải tạo test thất bại tái hiện lỗi "chọn khác nhưng không đổi" rồi mới sửa (test đỏ → xanh).
2. **Không bịa số đo.** Mọi con số (draw call, thời gian, tỷ lệ pixel) do lệnh chạy ra. Không chạy được → ghi `UNVERIFIED` kèm lý do.
3. **Không fallback im lặng.** Cấm kiểu `registry[id] ?? registry.default`. Id lạ phải `throw` (dev/test) hoặc hiện cảnh báo rõ trên UI + log; không được âm thầm vẽ ra bản mặc định.
4. **Một nguồn sự thật:** `CharacterSpec`. UI, preview 3D, Chụp Sheet PNG, Xuất JSON, Remotion render đều đi qua cùng một hàm `buildCharacter(spec)`.
5. **Tất định:** cấm `Math.random()`, `Date.now()`, `performance.now()` trong code dựng hình/hoạt hình. Dùng RNG có seed (mulberry32) và `frame`.
6. **Mọi hằng số ở `tokens`** (không magic number trong component). Bảng số trong tài liệu này là *chuẩn đích*; nếu code hiện tại khác, đưa về chuẩn đích, và ghi ADR vào `docs/decisions/` nếu buộc phải giữ khác.
7. **Giữ nguyên hệ QA hiện có** ("QA 21 cổng", gate G12 Mặt/Da…, kiểm tra trượt mặt >35°, lưới tỷ lệ, 390px). Gate mới đặt tiền tố `C` (C1…C12) để không trùng.
8. **Việc cần người** (bản quyền font/asset, chọn nguồn tham chiếu trang phục lịch sử): ghi `docs/character/NEEDS_USER.md`, tiếp tục phần không bị chặn.
9. Lệnh lỗi: thử tối đa 3 cách khác nhau rồi ghi blocker, chuyển sang task độc lập.
10. Commit nhỏ, mỗi task một commit; thông điệp nêu slot/option bị ảnh hưởng.

---

## 1. HIỆN TRẠNG QUAN SÁT TỪ ẢNH CHỤP XƯỞNG NHÂN VẬT

| Hạng mục | Quan sát |
|---|---|
| Nguyên mẫu (9) | Host Méo Cam, Lão Hạc (Ông già), Ông Giáo, Bà Lão, Lý Trưởng, Bé Tí (Trẻ em), Thương Nhân, Học Trò, Dân Làng (Nón lá) |
| Bộ chọn hình khối/trang phục | Dáng đầu (đang: *Mặt mèo tròn*), Kiểu mắt 3D (*To tròn*), Mũ/Tóc (*Mũ len cam*), Áo trang phục (*Áo gấm thương nhân*), Dáng thân (*Tiêu chuẩn*), Chiều cao (1.00 CH) |
| Biểu cảm | 8 trạng thái: Trung tính, Vui vẻ, Buồn bã, Giận dữ, Ngạc nhiên, Hoảng sợ, Tự đắc, Suy ngẫm; thanh Độ mở miệng (9 khẩu hình) |
| Màu | 4 ô: Da, Chính, Phụ, Nhấn (quy tắc "1.25× Value Hierarchy") |
| Kiểm tra sẵn có | G12 Mặt/Da (tỷ lệ tương phản), cỡ chi tiết mặt @390px, Xoay 360° & kiểm tra trượt mặt (>35°), Lưới tỷ lệ, nút Chụp Sheet PNG / Xuất JSON |
| Quan sát hình | Host có tai mèo là một phần của **mũ len cam**, có râu mèo trên mặt, khăn cam, áo ghi-lê xanh navy sọc cam |

**Lỗi cần sửa (do người dùng báo):** các kiểu **Dáng thân / hình khối** có danh sách nhiều lựa chọn nhưng **chọn kiểu khác thì mô hình không thay đổi**.

**Mâu thuẫn quy tắc cũ cần thống nhất:** quy tắc cũ "cấm cổ, mũi, tai" áp dụng cho *giải phẫu đầu người*. Tai mèo + râu mèo của Host là **tính năng nhận diện (`catFeatures`)** thuộc mũ và decal mặt, được phép. Ghi rõ trong `docs/character/style-bible.md`: *đầu không có cổ/mũi/tai người; tai thú & râu chỉ qua `catFeatures` hoặc phụ kiện mũ*.

---

## 2. NGUYÊN TẮC THIẾT KẾ

1. **Option Effect Contract (hợp đồng tác dụng):** mỗi giá trị trong mỗi slot (khác giá trị mặc định) khi chọn riêng lẻ phải làm đổi *chữ ký dựng hình* (`signature`) **và** đổi ảnh render vượt ngưỡng (mục 10). Option không đạt = *dead option* → build fail.
2. **Dữ liệu, không if-else:** mỗi option là một bản ghi trong registry có `params` thật và hàm sinh hình đọc `params` đó. Option chỉ khác nhãn là lỗi.
3. **Lớp ngoài thích ứng lớp trong:** áo/mũ/tóc/phụ kiện **suy ra kích thước từ hình khối bên dưới** (profile thân, hình đầu), không dùng kích thước cố định. Lý do: vỏ áo cố định sẽ che mất thay đổi dáng thân (nguyên nhân khả dĩ của lỗi hiện tại).
4. **Silhouette trước, chi tiết sau:** nhân vật phải nhận ra qua bóng đen ở 390px. Mỗi nguyên mẫu có bóng khác biệt (mục 10).
5. **Toon nhất quán:** viền ngoài `#1f1a18` ≈ 4% bề rộng đầu; chi tiết mảnh ≈ 35% độ dày viền ngoài; 3-band gradient; không viền lệch khi đổi hình khối (viền tạo từ chính geometry đã biến dạng).
6. **Đa dạng có kiểm soát:** ma trận tương thích (mục 7) cấm tổ hợp phá hình/xuyên vật thể; ngẫu nhiên theo seed chỉ sinh tổ hợp hợp lệ.
7. **Tất định & tái lập:** cùng `CharacterSpec` + cùng frame → cùng pixel (trên cùng backend GL).

---

## 3. CHẨN ĐOÁN LỖI "CHỌN MÀ KHÔNG ĐỔI" (nội dung của C0)

Chưa thấy mã nguồn nên liệt kê giả thuyết theo khả năng. Agent kiểm từng giả thuyết, ghi bằng chứng vào `docs/character/option-audit.md`.

| # | Giả thuyết | Cách kiểm chứng |
|---|---|---|
| H1 | Lựa chọn nằm trong state UI nhưng không tới `Actor3D` (prop không truyền / đọc từ preset mặc định) | Log `spec` tại UI và tại `buildCharacter`; so sánh |
| H2 | `useMemo`/cache geometry khóa chỉ theo `archetypeId`, thiếu `bodyType`, `headShape`… → dữ liệu cũ | Đổi option, in cache key; thêm key đầy đủ |
| H3 | Id option không có trong registry → rơi về mặc định (`?? default`) | Duyệt toàn bộ id UI, kiểm tồn tại trong registry |
| H4 | Registry có nhiều dáng nhưng `params` giống nhau hoặc hàm sinh hình **không đọc** params (vd. bỏ qua `belly`, `waist`) | So sánh `params` từng option; đặt breakpoint trong generator |
| H5 | Sửa geometry tại chỗ nhưng thiếu `computeVertexNormals/boundingBox`, `texture.needsUpdate`, hoặc không `key` buộc remount | Đọc code cập nhật; thử đổi sang tạo geometry mới + dispose |
| H6 | `useEffect` áp lại preset nguyên mẫu sau mỗi lần chọn → ghi đè lựa chọn | Tìm effect phụ thuộc `archetype`; theo dõi thứ tự ghi |
| H7 | Preview, Sheet PNG, và render dùng **hai bản dựng khác nhau** (hai instance) | Tìm mọi nơi gọi builder; đếm instance |
| H8 | Thay đổi có thật nhưng quá nhỏ (vd. scale ±0.02) → không thấy ở 390px | Tính XOR bóng; so ngưỡng mục 10 |
| H9 | **Lớp áo là vỏ kích thước cố định** phủ lên thân → đổi dáng thân bị che hoàn toàn | Tạm ẩn lớp áo rồi đổi dáng thân; nếu thấy khác → xác nhận H9 |
| H10 | Mũ/tóc cố định che hình đầu; decal mặt đặt toạ độ cứng nên đổi hình đầu không thấy/hỏng | Ẩn mũ/tóc, đổi dáng đầu; kiểm vị trí mắt |

**Công cụ chẩn đoán bắt buộc tạo ở C0:**
- `scripts/char-audit.ts`: cho từng slot, từng option (giữ các slot khác ở mặc định) → `buildCharacter` → in `signature` (băm của: số đỉnh, bounding box, tham số vật liệu, băm texture từng slot) + so với baseline → bảng `slot × option × đổi?`.
- `scripts/char-render-diff.ts`: render ảnh trước/sau (cố định camera, 390px cao) → tính XOR bóng và % pixel đổi.
- Kết quả: `docs/character/option-audit.md` liệt kê **dead options** + nguyên nhân gốc (H1–H10).
- **Test đỏ:** `tests/character/option-effect.test.ts` thất bại với các dead option trước khi sửa.

---

## 4. KIẾN TRÚC: `CharacterSpec → Resolve → Build → Scene`

```text
studio-core/src/character/
├── spec/
│   ├── CharacterSpec.ts        # kiểu + Zod schema (nguồn sự thật)
│   ├── defaults.ts             # mặc định từng slot
│   └── archetypes.ts           # 24 nguyên mẫu = bộ spec dựng sẵn
├── registry/
│   ├── bodyTypes.ts            # mục 6.1
│   ├── headShapes.ts           # 6.2
│   ├── eyeStyles.ts            # 6.3
│   ├── brows.ts                # 6.4
│   ├── expressions.ts          # 6.5
│   ├── visemes.ts              # 6.6
│   ├── headwear.ts             # 6.7  (mũ + tóc)
│   ├── outfits.ts              # 6.8
│   ├── footwear.ts + hands.ts  # 6.9
│   ├── accessories.ts          # 6.10
│   ├── palettes.ts             # 6.11
│   └── compat.ts               # mục 7 (requires / conflicts)
├── resolve/
│   └── resolveSpec.ts          # kiểm hợp lệ + áp ràng buộc + tính toán suy ra (anchors, offsets)
├── build/
│   ├── buildCharacter.ts       # hàm thuần: ResolvedSpec → { root: Object3D, signature, anchors }
│   ├── buildBody.ts            # LatheGeometry từ profile
│   ├── buildHead.ts            # ellipsoid + biến dạng (jaw/crown/cheek)
│   ├── buildFace.ts            # decal cong: mắt/mày/miệng, râu mèo
│   ├── buildOutfit.ts          # vỏ áo suy ra từ profile thân
│   ├── buildHeadwear.ts        # mũ/tóc suy ra từ hình đầu
│   ├── buildLimbs.ts           # tay/chân TubeGeometry + tay/giày
│   ├── buildAccessories.ts
│   ├── textures.ts             # CanvasTexture 512² + cache theo khóa đầy đủ
│   └── signature.ts            # băm chữ ký dựng hình
├── anim/                       # hem/tay áo/khăn tất định (mục 9)
├── tests/
└── Actor3D.tsx                 # chỉ bọc buildCharacter + hoạt hình theo frame
```

**Quy tắc kiến trúc:**
- `buildCharacter` là **hàm thuần**, không đọc state UI/global.
- **Khóa cache** = `hash(resolvedSlotSpec + paletteHash + revision)` — mỗi cache theo slot phải gồm *mọi* tham số ảnh hưởng. Test `cache-key-completeness` đổi từng trường và khẳng định khóa đổi.
- Khi đổi option: tạo mới → thay → **dispose** geometry/material/texture cũ (kiểm bằng `renderer.info.memory`).
- UI chỉ gọi `setSlot(slot, id)` → cập nhật `CharacterSpec` (bất biến) → `resolveSpec` → render lại. Không chỗ nào khác chạm mô hình.

**`CharacterSpec` (rút gọn):**
```json
{
  "specRevision": 1,
  "id": "host-meo-cam",
  "seed": 20260101,
  "archetype": "host_meo_cam",
  "bodyType": "standard",
  "heightScale": 1.0,
  "headShape": "round_cat",
  "eyeStyle": "big_round",
  "brow": "thick_flat",
  "headwear": "wool_cap_cat",
  "outfit": "vest_scarf_host",
  "footwear": "boots_brown",
  "hands": "mitten",
  "accessories": ["scarf_wool"],
  "catFeatures": { "ears": "in_headwear", "whiskers": true },
  "palette": { "skin": "#f8f7f2", "main": "#...", "secondary": "#...", "accent": "#..." },
  "expression": "happy",
  "viseme": "rest"
}
```
Xuất JSON = `ResolvedSpec` (đã áp mặc định/ràng buộc) kèm `specRevision`; Nhập JSON phải cho cùng `signature`.

**Mẫu bản ghi registry (bắt buộc đủ trường):**
```ts
{
  id: 'belly_chief',
  label: 'Bụng to (lý trưởng)',
  params: { torsoH: 1.12, legLen: 0.58, armLen: 0.50, profile: [[0,0.40],[0.25,0.52],[0.45,0.54],[0.70,0.42],[0.92,0.36],[1,0.20]], lean: 0 },
  silhouetteHint: 'pear',
  requires: [], conflicts: [],
  minEffect: { slot: 'bodyType', xorSilhouettePct: 4 }   // ngưỡng test
}
```

---

## 5. HỆ TỌA ĐỘ, TỶ LỆ, NEO (ANCHORS)

- **Đơn vị:** `H` = đường kính dọc đầu chuẩn = `1.0` (bán kính `0.50`). Gốc tại giữa hai bàn chân trên sàn `y=0`; `+Z` hướng trước; `+Y` lên.
- **Chồng xếp dọc (chuẩn đích, nhân vật `standard`):** chân `legLen 0.65H` → thân `torsoH 1.22H` → đầu `1.0H` (đầu chồng lên thân `0.08H`, **không có cổ**). Tổng ≈ `2.79H` chưa tính mũ.
- **`heightScale` (Chiều cao, "CH")**: hệ số `0.60–1.25`, nhân vào `legLen`, `torsoH`, `armLen`, **không nhân đầu** (giữ mặt đọc rõ), trừ `child` (xem 6.1). Agent đối chiếu nghĩa "CH" trong code và ghi vào docs.
- **Neo bắt buộc `buildCharacter` trả về (anchors):**

| Neo | Dùng cho |
|---|---|
| `head.crown`, `head.forehead`, `head.earL/earR` (vị trí gắn tai mèo/tóc mai), `head.faceFront` | mũ, tóc, kính, tai mèo |
| `head.chin` | râu |
| `body.neckBase` (chỗ đầu gặp thân), `body.shoulderL/R`, `body.waist`, `body.hip`, `body.hem` | khăn, túi, thắt lưng, vạt áo |
| `hand.L/R` (handGroup) | vật cầm tay (Zero Floating Props) |
| `foot.L/R` | giày/dép, bóng tiếp xúc |
| `ground.y0` | kiểm tra bám sàn |

- **Mọi neo tính từ hình khối đã biến dạng** (profile thân, hình đầu, `heightScale`), không hằng số cứng.

---

## 6. DANH MỤC (CATALOG) CHI TIẾT

Các số là **giá trị khởi điểm**, đơn vị `H`. Agent được chỉnh để đạt các ngưỡng ở mục 10 nhưng không được làm hai option trùng nhau.

### 6.1. Dáng thân (`bodyType`) — tối thiểu 10, bắt buộc khác bóng
Profile là danh sách điểm `[t, r]`: `t` từ `0` (gấu/hông dưới) đến `1` (đỉnh vai), `r` = bán kính (nửa bề rộng). Nội suy spline; mỗi điểm đỉnh vai `r≈0.17–0.22` để đầu đặt lên.

| Khóa | Tên | torsoH | legLen | armLen | lean | Profile `[t, r]` | Ghi chú nhận diện |
|---|---|---|---|---|---|---|---|
| `standard` | Tiêu chuẩn | 1.22 | 0.65 | 0.52 | 0 | [0,.36] [.2,.35] [.45,.34] [.72,.39] [.92,.35] [1,.20] | rộng 0.78 |
| `belly_chief` | Bụng to (lý trưởng) | 1.12 | 0.58 | 0.50 | 0 | [0,.40] [.25,.52] [.45,.54] [.70,.42] [.92,.36] [1,.20] | quả lê, rộng 1.08 |
| `elder` | Cao tuổi gầy | 1.12 | 0.60 | 0.50 | 0.08 | [0,.30] [.25,.31] [.5,.31] [.75,.33] [.93,.29] [1,.17] | vai xuôi, hơi cúi |
| `woman_tuthan` | Nữ áo dài/tứ thân | 1.28 | 0.62 | 0.50 | 0 | [0,.43] [.2,.38] [.5,.26] [.75,.30] [.92,.30] [1,.17] | eo thắt, loe nhẹ, hem 0.86 |
| `child` | Trẻ em | 0.80 | 0.42 | 0.36 | 0 | [0,.28] [.3,.30] [.6,.30] [.85,.29] [1,.18] | **đầu ×1.12**, thân nhỏ |
| `slim_tall` | Cao gầy | 1.38 | 0.78 | 0.58 | 0 | [0,.28] [.3,.27] [.55,.26] [.8,.30] [.93,.28] [1,.17] | dáng dài |
| `stocky_worker` | Lực lưỡng thợ | 1.10 | 0.55 | 0.54 | 0 | [0,.40] [.3,.43] [.6,.46] [.8,.48] [.93,.42] [1,.22] | vai rộng, thấp |
| `soldier_broad` | Vai rộng (lính) | 1.26 | 0.66 | 0.56 | 0 | [0,.34] [.3,.33] [.55,.38] [.8,.46] [.93,.42] [1,.22] | tam giác ngược |
| `round_plump` | Tròn đầy | 1.08 | 0.50 | 0.46 | 0 | [0,.38] [.3,.50] [.55,.50] [.8,.40] [.93,.34] [1,.20] | thân gần cầu |
| `hunched_porter` | Gù gánh | 1.15 | 0.60 | 0.52 | 0.14 | [0,.34] [.3,.33] [.55,.34] [.8,.36] [.93,.32] [1,.19] | cúi nhiều, hợp gánh hàng |

**Yêu cầu:** thay `bodyType` phải thay *đồng thời*: lathe thân, độ dài chân/tay, neo vai/eo/hông, vị trí đầu, bóng tiếp xúc, **và vỏ áo** (áo dựng lại theo profile mới).
**Tay/chân:** `TubeGeometry` theo `QuadraticBezierCurve3`; bán kính chân `0.035`, tay `0.029` (nhân `bodyLimbScale` từ `0.85` cho `child` đến `1.15` cho `stocky_worker`/`round_plump`). Bàn chân dạng que gấp tối giản (xem 6.9).

### 6.2. Dáng đầu (`headShape`) — tối thiểu 8
Đầu cơ sở: ellipsoid `scale [1.08, 1.0, 0.96]`. Hình biến dạng bằng 4 tham số: `scale[x,y,z]`, `jaw` (nhân bề rộng nửa dưới, 0.85–1.15), `crown` (nhân bề rộng nửa trên, 0.9–1.1), `cheek` (phồng má 0–0.08).

| Khóa | Tên | scale | jaw | crown | cheek | Dùng cho |
|---|---|---|---|---|---|---|
| `round_cat` | Mặt mèo tròn | 1.10, 1.00, 0.96 | 1.00 | 1.00 | 0.05 | Host (kèm `catFeatures`) |
| `oval` | Trứng | 0.96, 1.08, 0.94 | 0.95 | 1.00 | 0 | nữ/thanh niên |
| `wide_round` | Tròn bè | 1.16, 0.96, 0.98 | 1.05 | 1.00 | 0.06 | dân làng, thương nhân |
| `square_jaw` | Hàm vuông | 1.04, 1.00, 0.96 | 1.12 | 0.98 | 0 | lính, thợ |
| `pear` | Quả lê | 1.02, 1.00, 0.96 | 1.12 | 0.92 | 0.03 | lý trưởng |
| `inv_egg` | Trán rộng | 1.00, 1.02, 0.95 | 0.88 | 1.10 | 0 | học giả |
| `long_face` | Dài | 0.88, 1.12, 0.92 | 0.95 | 1.00 | 0 | cao tuổi gầy |
| `baby_round` | Em bé | 1.12, 0.98, 1.00 | 1.02 | 1.00 | 0.08 | trẻ em |

**Yêu cầu bắt buộc:** *decal mặt (mắt/mày/miệng/râu mèo) đặt theo hàm ánh xạ bề mặt của hình đầu đã biến dạng* (không dùng toạ độ cứng); đổi `headShape` thì mặt vẫn khít bề mặt, không nổi/chìm. Giữ kiểm tra "trượt mặt >35°" pass cho mọi dáng đầu.

### 6.3. Kiểu mắt (`eyeStyle`) — tối thiểu 9
Tham số: `kind` (oval/dot/arc/halfLid/ring), `rx, ry` (nửa trục), `spacing` (giữa hai tâm), `tilt` (độ), `pupilRatio`, `lidLine` (mí ngang). Mắt oval tối đặt gần nhau + mí ngang/mày dày (chuẩn gốc). Kích thước đặc trưng phải đạt gate cỡ chi tiết hiện có @390px.

| Khóa | Tên | kind | rx | ry | spacing | tilt | pupilRatio |
|---|---|---|---|---|---|---|---|
| `big_round` | To tròn | oval | 0.095 | 0.115 | 0.30 | 0 | 0.55 |
| `small_dot` | Chấm nhỏ | dot | 0.045 | 0.045 | 0.34 | 0 | 1.0 |
| `half_lid` | Mắt hé (buồn ngủ/trầm tư) | halfLid | 0.095 | 0.07 | 0.32 | 0 | 0.6 |
| `sharp_slant` | Xếch nghiêm | oval | 0.100 | 0.070 | 0.30 | −12 | 0.55 |
| `droopy` | Rũ (già/buồn) | oval | 0.090 | 0.090 | 0.32 | +12 | 0.5 |
| `squint_arc` | Cười híp ^ ^ | arc | 0.100 | 0.035 | 0.32 | 0 | n/a |
| `wide_ring` | Tròn trắng (sốc) | ring | 0.115 | 0.125 | 0.28 | 0 | 0.30 |
| `lash_soft` | Có mi (nữ) | oval | 0.090 | 0.105 | 0.31 | 0 | 0.55 (+mi 2 nét) |
| `tiny_wide` | Nhỏ cách xa (dân dã) | oval | 0.060 | 0.070 | 0.38 | 0 | 0.6 |

Biểu cảm có thể chồng thêm lên (mục 6.5) nhưng không được biến một kiểu mắt thành kiểu khác (vd. `squint_arc` ở mọi biểu cảm vẫn là cung).

### 6.4. Lông mày (`brow`) — 7
`thick_flat`, `arched`, `thin_arched`, `bushy_elder` (trắng, dày), `slanted_down` (nghiêm), `slanted_up` (buồn), `none`. Tham số: `thickness`, `length`, `baseAngle`, `color` (theo palette tóc/phụ). Biểu cảm cộng `ΔY` và `Δangle` (6.5).

### 6.5. Biểu cảm (8) — bảng tham số chuẩn
Quy ước: `browY` dương = lên; `browAngle` dương = đầu trong mày nhướng lên (buồn), âm = hạ xuống (giận); `lid` 1 = mở hết; `mouthCurve` dương = cười.

| Biểu cảm | browY | browAngle | lid | pupil× | mouth (viseme gốc, curve) | headTilt° | lean | ghi chú |
|---|---|---|---|---|---|---|---|---|
| Trung tính | 0 | 0 | 0.85 | 1.0 | rest, 0 | 0 | 0 | |
| Vui vẻ | +0.20 | +3 | 0.75 | 1.05 | IH/rộng, +0.6 | +4 | 0 | má nâng 0.5 |
| Buồn bã | −0.05 | +16 | 0.65 | 1.0 | rest, −0.5 | −6 | +0.04 | |
| Giận dữ | −0.20 | −20 | 0.70 | 0.9 | rest chặt, −0.3 | 0 | 0 | da pha `#7b3fe4` 35% |
| Ngạc nhiên | +0.50 | 0 | 1.0 | 0.6 | OH, 0.7 | 0 | −0.03 | vòng trắng + đồng tử nhỏ |
| Hoảng sợ | +0.40 | +12 | 1.0 | 0.55 | mở nhỏ lượn sóng, 0.4 | +3 | 0 | rung biên độ 0.01 (tất định) |
| Tự đắc | L+0.30 / R−0.10 | −6 | 0.55 | 1.0 | mỉm lệch, +0.5 (bất đối xứng) | −5 | 0 | cằm hất |
| Suy ngẫm | +0.10 | +6 (bất đối xứng) | 0.70 | 1.0 | nhỏ lệch, −0.1 | +6 | 0 | nhìn lệch (0.25, 0.30) |

Mỗi biểu cảm khác "Trung tính" ≥ 3% pixel vùng mặt (mục 10).

### 6.6. Khẩu hình (9 visemes)
`rest`, `MBP` (khép), `AH` (há rộng), `EH`, `IH` (cười hẹp), `OH` (tròn), `UW` (tròn nhỏ), `FV` (răng trên môi dưới), `LTH` (lưỡi/răng). Mỗi viseme = bộ `{open, width, round, teeth}`; thanh "Độ mở miệng" nội suy giữa các viseme. Mapping âm tiết tiếng Việt → viseme nằm trong `voice/` (module khác); ở đây chỉ cần mỗi viseme có hình khác nhau.

### 6.7. Mũ & tóc (`headwear`) — tối thiểu 18 (gộp mũ + tóc trong cùng slot, có cờ `hidesHair`)
Hình dựng từ primitives, **bán kính trong = hình đầu + khe 0.02H** (không xuyên đầu), gắn vào `head.crown/forehead`.

| Khóa | Tên | Cấu tạo | Ghi chú |
|---|---|---|---|
| `wool_cap_cat` | Mũ len cam + tai mèo | bán cầu + gấp mép + 2 nón tai | chỉ khi `catFeatures.ears=in_headwear` |
| `beanie` | Mũ len thường | bán cầu + mép | |
| `non_la` | Nón lá | nón chóp bán kính 0.85, cao 0.50, quai | dân làng, nông dân |
| `non_cut` | Nón lá rộng nghiêng | nón thấp, nghiêng 10° | bà bán hàng |
| `khan_dong` | Khăn đóng/xếp | trụ vát + xếp nếp | thầy đồ, ông giáo |
| `khan_mo_qua` | Khăn mỏ quạ | quấn đen + mỏ nhô trước | bà lão, nữ nông thôn |
| `khan_van` | Khăn vấn | vòng quấn tròn | phụ nữ lớn tuổi |
| `mu_canh_chuon` | Mũ cánh chuồn | bát + hai cánh dẹt | quan lại |
| `mu_coi` | Mũ cối | bán cầu + vành tròn | lính |
| `mu_phot` | Mũ phớt | chỏm + vành | thương nhân hiện đại |
| `mu_noi` | Mũ nồi | đĩa dẹt lệch | họa sĩ/nhà báo |
| `mu_bao_hiem` | Mũ bảo hiểm | vỏ cầu + kính chắn | shipper |
| `hair_short` | Tóc ngắn | vỏ tóc + tóc mái | |
| `hair_bun` | Búi tóc | vỏ tóc + cầu búi | nữ |
| `hair_ponytail` | Đuôi gà | vỏ tóc + chuỗi đuôi (tất định) | |
| `hair_tradao` | Trái đào (2 chỏm) | hai cầu tóc hai bên | bé gái |
| `hair_slick` | Chải bóng rẽ ngôi | vỏ tóc láng + vạch | thương nhân |
| `hair_bald_wisps` | Hói lơ thơ bạc | vài sợi trắng + tóc mai | cao tuổi |
| `hair_curly` | Xoăn | cụm cầu nhỏ | |
| `none` | Không | — | |

### 6.8. Trang phục (`outfit`) — tối thiểu 22, **thay đổi hình khối chứ không chỉ màu**
Mỗi trang phục là **mô hình nhiều lớp**:
1. **Lớp thân (`torsoShell`)**: offset profile thân `+0.02…0.06H`, dạng gấu (thẳng/loe/dài chạm đất), độ dài (`crop/hip/knee/floor`).
2. **Tay áo (`sleeves`)**: `none | short | long | wide` + cổ tay; bám ống tay (`armTube`).
3. **Cổ áo (`collar`)**: `none | round | mandarin | lapel | hood | square_yem`.
4. **Phần dưới (`lower`)**: `legs_bare | pants | pants_wide | skirt | robe_floor` — quyết định chân hiển thị hay bị che.
5. **Thắt lưng/khăn quấn (`sash/belt`)**, **chi tiết (`overlays`)**: nút, miếng vá, viền, thêu.
6. **Texture vẽ tay `CanvasTexture 512×512`**: nét mảnh ≈ 35% độ dày viền ngoài; khóa cache đầy đủ.

| Khóa | Tên | Thân / gấu | Tay | Cổ | Phần dưới | Màu/họa tiết đặc trưng | Hợp dáng thân |
|---|---|---|---|---|---|---|---|
| `vest_scarf_host` | Ghi-lê + khăn (Host) | ngắn hông | dài (áo trong cam) | tròn | quần dài | navy sọc cam, khăn cam | standard |
| `ao_ba_ba` | Áo bà ba | hông, tà ngắn | dài vừa | tròn thấp | quần ống rộng | đen/nâu, nút vải | standard, stocky |
| `ao_nau_song` | Áo nâu sồng | gối, tà thẳng | dài | cổ tròn | quần xắn | nâu, vá sáng màu | standard, elder, stocky |
| `ao_tu_than` | Áo tứ thân + yếm | gối, 4 vạt buông | dài rộng | yếm vuông | váy đen dài | nâu + yếm đào | woman_tuthan |
| `ao_dai_nu` | Áo dài nữ | sàn, xẻ 2 bên | dài ôm | cổ đứng (mandarin) | quần rộng | trơn/hoa nhỏ | woman_tuthan, slim_tall |
| `ao_the_khan` | Áo the | gối, rộng | rộng | mandarin | quần trắng | đen, cổ nút | elder, standard |
| `ao_gam_thuong_nhan` | Áo gấm thương nhân | gối, tà rộng | rộng | mandarin | quần dài | gấm: họa tiết thoi/kim tiền, viền vàng | belly_chief, round_plump, standard |
| `ao_bao_quan` | Áo bào quan | sàn, rộng | rộng dài | tròn | robe_floor | nhiều lớp + đai | standard, soldier_broad |
| `giap_linh` | Giáp lính | hông + tà vạt | ngắn | tròn | quần bó | giáp mảnh, đai | soldier_broad, stocky |
| `ao_bong_ra_te` | Áo bông rách (nghèo) | hông, gấu tua | dài vá | tròn | quần xắn | xám nâu, nhiều vá | elder, hunched_porter |
| `yem_vay_dup` | Yếm + váy đụp | gối | không | yếm | váy | nâu, vá | woman_tuthan, elder |
| `so_mi_quan_tay` | Sơ mi + quần tây | hông | dài | lapel nhỏ | pants | trắng/xanh, caro tùy chọn | standard, slim_tall |
| `ao_thun_jeans` | Áo thun + jeans | hông | ngắn | tròn | pants | trơn/in chữ | standard, slim_tall, stocky |
| `hoodie` | Hoodie | hông | dài | hood | pants | mũ trùm sau gáy | standard, slim_tall |
| `vest_com_le` | Vest comple | hông | dài | lapel | pants | xám/navy, cà vạt | standard, slim_tall |
| `blouse_bac_si` | Áo blouse bác sĩ | gối | dài | lapel | pants | trắng, túi, ống nghe | standard, slim_tall |
| `dong_phuc_hoc_sinh` | Đồng phục học sinh | hông | ngắn/dài | lapel nhỏ | pants/skirt | trắng + quần xanh, khăn đỏ tùy chọn | child, standard |
| `tap_de_dau_bep` | Tạp dề đầu bếp | gối (yếm) | ngắn | tròn | pants | trắng + tạp dề | round_plump, standard |
| `ao_mua` | Áo mưa | gối, rộng | dài | hood | robe_floor ngắn | màu trong/xanh | mọi dáng |
| `ao_khoac_shipper` | Áo khoác shipper | hông | dài | cổ cao | pants | màu thương hiệu giả định (không dùng logo thật) | standard, stocky |
| `ao_cuoc_ngu_dan` | Áo ngư dân + quần xắn | hông | ngắn | tròn | legs_bare/xắn | xanh bạc màu | stocky, standard |
| `ao_thay_do_dai_den` | Áo dài đen thầy đồ | sàn | rộng | mandarin | robe_floor | đen, đai | elder, standard |

**Yêu cầu cứng cho trang phục:**
- `buildOutfit` nhận **profile thân đã resolve** nên đổi `bodyType` thì áo đổi theo (sửa H9).
- Ưu tiên lớp: thân < áo trong < áo ngoài < đai < phụ kiện; chống z-fighting bằng offset hình học (≥ `0.012H`) và `polygonOffset`.
- `lower = robe_floor` ẩn ống chân nhưng vẫn hiện giày; `hem` chuyển động theo hành động đi (mục 9).
- Trang phục lịch sử/văn hóa Việt (áo tứ thân, áo bà ba, khăn đóng, mũ cánh chuồn, nón lá…): agent ghi nguồn tham khảo ở `docs/character/costume-references.md`, vẽ cách điệu toon nhưng **đúng cấu trúc** (số vạt, vị trí nút/yếm); không bịa chi tiết văn hóa.

### 6.9. Bàn tay & giày/dép
- **Tay (`hands`)**: `mitten` (mặc định), `fist`, `open`, `point`, `pinch` (cầm), `grip_handle` (cầm gậy/quang gánh). Bàn tay gắn `handGroup`; chuyển tay theo hành động.
- **Giày dép (`footwear`)**: `bare` (chân đất), `sandals` (dép), `cloth_shoes` (giày vải), `leather_shoes`, `boots_brown`, `sneakers`. Mỗi loại đổi *hình bàn chân* (dài/cao cổ/đế dày), không chỉ màu.

### 6.10. Phụ kiện (`accessories`, chọn nhiều)
Neo gắn rõ ràng: `glasses_round`, `glasses_square` (head.faceFront); `beard_goat`, `beard_long_white`, `mustache` (head.chin/mouth); `scarf_wool`, `scarf_red` (body.neckBase, có đuôi 3 đoạn); `bag_cloth`, `backpack`, `satchel` (shoulder); `shoulder_pole_baskets` (gánh: vai + hai giỏ); `cane` (hand); `fan`, `umbrella`, `book`, `lantern` (hand). Quy tắc **Zero Floating Props**: mọi phụ kiện gắn qua neo, có hình cầm (`hands`) tương thích.

### 6.11. Bảng màu & tông da
- Giữ **4 ô**: Da, Chính, Phụ, Nhấn và quy tắc **1.25× Value Hierarchy** hiện có (agent đọc code xác định định nghĩa chính xác, ghi vào docs, không đổi nghĩa).
- **Tông da (6 preset):** `warm_white #f8f7f2` (mặc định), `cream #f3e3cf`, `sand #e9cfa6`, `tan #c99a6b`, `brown #9a6a43`, `deep #6b4529`.
- **Giữ gate G12 (Mặt/Da):** mắt luôn có **vòng/củng mạc trắng** trên da `tan` trở xuống để tỷ lệ tương phản đạt ngưỡng G12; test G12 chạy cho toàn bộ 6 tông da × 9 kiểu mắt.
- Màu giận dữ: chuyển da về `#7b3fe4` theo hệ số (6.5).
- Mỗi nguyên mẫu có preset màu; palette-by-pack (Kể chuyện tương phản/đèn dầu, Lịch sử theo thời đại, …) đặt ở `palettes.ts`; có ràng buộc tương phản tối thiểu giữa Chính–Phụ–Nhấn.

---

## 7. MA TRẬN TƯƠNG THÍCH (`compat.ts`)

Quy tắc dạng dữ liệu `requires/conflicts/auto`:
| Điều kiện | Xử lý |
|---|---|
| `headwear` có `hidesHair` (nón lá, khăn, mũ cối…) | ẩn lớp tóc; tóc mai chỉ hiện nếu mũ cho phép |
| `headwear = wool_cap_cat` | chỉ hợp lệ khi `catFeatures.ears = in_headwear` |
| `outfit.collar = hood` + `headwear` | tắt mũ cứng; chỉ cho beanie/none (hood phủ) |
| `outfit.lower = robe_floor` | `footwear` thấy được qua gấu; hành động `walk` dùng biến thể `hem` |
| `outfit.hands cầm` vs `accessories` cầm tay | tối đa 1 phụ kiện/ bàn tay |
| `bodyType = child` | giới hạn `outfit` danh sách trẻ em; tắt râu |
| `headShape` có `crown/jaw` thay đổi | `headwear` dựng lại bán kính trong |
| `accessories` kính + `eyeStyle=squint_arc` | kính vẫn trước mắt, kiểm chứng xuyên vật thể |

**Hành vi UI:** option vi phạm → **bị vô hiệu hóa kèm lý do** ("không hợp với dáng thân Trẻ em"); không âm thầm đổi sang giá trị khác. Khi một lựa chọn kéo theo thay đổi tự động (vd. ẩn tóc) → hiện thông báo nhỏ có thể hoàn tác.

---

## 8. THƯ VIỆN NGUYÊN MẪU (24)

9 nguyên mẫu hiện có phải giữ **cùng định danh** và được *dựng lại bằng spec* (không hard-code riêng):

| # | Nguyên mẫu | bodyType | headShape | eye | headwear | outfit |
|---|---|---|---|---|---|---|
| 1 | Host Méo Cam | standard | round_cat | big_round | wool_cap_cat | vest_scarf_host |
| 2 | Lão Hạc (ông già) | elder | long_face | droopy | hair_bald_wisps | ao_bong_ra_te |
| 3 | Ông Giáo | standard | inv_egg | half_lid | khan_dong | ao_the_khan |
| 4 | Bà Lão | woman_tuthan (hunched variant) | wide_round | droopy | khan_mo_qua | yem_vay_dup |
| 5 | Lý Trưởng | belly_chief | pear | sharp_slant | khan_dong | ao_gam_thuong_nhan |
| 6 | Bé Tí | child | baby_round | big_round | hair_tradao | dong_phuc_hoc_sinh (biến thể áo vá) |
| 7 | Thương Nhân | round_plump | wide_round | tiny_wide | mu_phot | ao_gam_thuong_nhan |
| 8 | Học Trò | child/standard | oval | big_round | hair_short | dong_phuc_hoc_sinh |
| 9 | Dân Làng (nón lá) | stocky_worker | wide_round | tiny_wide | non_la | ao_nau_song |

15 nguyên mẫu mới (đa dạng thời đại/nghề):
10 Nông dân Nam Bộ (`ao_ba_ba` + `non_la`) · 11 Phụ nữ nông thôn (`ao_tu_than`) · 12 Quan lại (`ao_bao_quan` + `mu_canh_chuon`) · 13 Người lính (`giap_linh` + `mu_coi`) · 14 Thầy đồ (`ao_thay_do_dai_den` + `khan_dong`) · 15 Ngư dân (`ao_cuoc_ngu_dan`) · 16 Cô giáo (`ao_dai_nu` + `hair_bun`) · 17 Nhân viên văn phòng (`so_mi_quan_tay`/`vest_com_le`) · 18 Sinh viên (`hoodie` + backpack) · 19 Bác sĩ (`blouse_bac_si`) · 20 Đầu bếp (`tap_de_dau_bep`) · 21 Shipper (`ao_khoac_shipper` + `mu_bao_hiem`) · 22 Người bán hàng rong gánh (`ao_nau_song` + `hunched_porter` + `shoulder_pole_baskets` + `non_cut`) · 23 Thanh niên đô thị (`ao_thun_jeans` + `hair_slick`) · 24 Bé gái (`hair_tradao`, `child`, áo dài/áo bà ba cỡ nhỏ).

Mỗi nguyên mẫu: spec JSON + ảnh Sheet + câu mô tả vai trò + pack phù hợp. Chuyển nguyên mẫu **không được** ghi đè các slot người dùng đã chỉnh trừ khi bấm "Áp dụng nguyên mẫu" (sửa H6).

---

## 9. HOẠT HÌNH RÀNG BUỘC (tất định, theo `frame`)

- **Hem/vạt áo/áo dài:** chuỗi 4–6 đoạn, trễ pha theo chuyển động thân (`sin` theo frame + dịch pha theo đoạn); không dùng random.
- **Tay áo:** vỏ ôm ống tay, co theo cong; `wide sleeve` có độ trễ nhẹ.
- **Khăn/đuôi khăn:** 3 đoạn, bám theo `lean`; gió từ tham số cảnh.
- **Lean/gù:** `elder` 0.08, `hunched_porter` 0.14 là góc thật xoay thân quanh hông; đầu & vai & áo & phụ kiện đi theo.
- **Bám sàn:** `assertGrounded` cho mọi `bodyType × footwear` (kể cả `robe_floor`): điểm thấp nhất bàn chân ≈ `y=0` (±0.01H) ở mọi frame mẫu (trừ chân nhấc khi `walk`, nhưng luôn có ≥1 chân chạm đất).
- **Tay cầm:** phụ kiện cầm tay chuyển theo `handGroup`; không trôi/xuyên áo.

---

## 10. HỢP ĐỒNG KIỂM THỬ & GATE MỚI (`C1…C12`)

**Thông số đo chuẩn:** camera cố định theo preset (toàn thân, 3/4, mặt…), nền phẳng, ánh sáng cố định, cao 390px; so sánh trên cùng backend GL.

| Gate | Kiểm | Loại | Ngưỡng Pass |
|---|---|---|---|
| C1 Option Effect | Mỗi option của slot hình khối (`bodyType, headShape, headwear, outfit, footwear, accessories`) khác mặc định ⇒ XOR bóng ≥ ngưỡng slot | Auto | `bodyType ≥ 4%`, `headShape ≥ 1.5%`, `headwear ≥ 2%`, `outfit ≥ 3%` (hoặc đổi màu/họa tiết ≥ 5% pixel thân), `footwear ≥ 0.5%`, `accessories ≥ 0.8%` |
| C2 Face Effect | Option `eyeStyle/brow/expression/viseme` ⇒ % pixel đổi trong khung mặt | Auto | `≥ 3%` (viseme `≥ 1.5%`) |
| C3 Chữ ký | Đổi từng trường spec ⇒ `signature` đổi; cùng spec ⇒ `signature` y hệt | Auto | 100% |
| C4 Khứ hồi | Chọn A→B→A, và thứ tự khác nhau cùng tập chọn ⇒ cùng `signature` | Auto | 100% |
| C5 Xuất/Nhập | `Xuất JSON → Nhập` ⇒ `signature` bằng nhau; `Chụp Sheet` dùng cùng `signature` | Auto | 100% |
| C6 Silhouette khác biệt | Mọi cặp trong 24 nguyên mẫu: IoU bóng (cùng chiều cao chuẩn hóa) | Auto | `IoU ≤ 0.85` |
| C7 Cache đầy đủ | Test đổi từng trường ⇒ khóa cache đổi | Auto | 100% |
| C8 Tương thích | Mọi tổ hợp ngẫu nhiên 500 seed hợp lệ: không xuyên vật thể (bbox mũ/áo/phụ kiện vs đầu/thân), không option bị vô hiệu bị chọn | Auto | 0 vi phạm |
| C9 Bám sàn & mở rộng | `assertGrounded` mọi `bodyType × footwear × lower` ở các hành động `idle/talk/walk` | Auto | 0 lỗi |
| C10 Trượt mặt & G12 | Kiểm tra trượt mặt >35° và G12 chạy cho mọi `headShape × eyeStyle × skin` | Auto | pass theo ngưỡng hiện có |
| C11 Dispose/bộ nhớ | Chuyển ngẫu nhiên 200 lần: `renderer.info.memory.geometries/textures` không tăng liên tục | Auto | tăng ≤ 5% so với sau lần 1 |
| C12 Xem thủ công | Agent mở ảnh Sheet, điền checklist (mục 12-C11); người dùng duyệt cuối | Manual | `reviewer: agent` + chờ người dùng |

Các test nằm tại `studio-core/src/character/tests/*.test.ts` (unit: vitest) và `scripts/char-*.ts` (render/diff). Ngưỡng nằm trong `tokens` để chỉnh được nhưng **mỗi lần nới ngưỡng phải có ADR**.

**Lệnh chuẩn (npm scripts):**
```bash
npm run char:audit            # bảng slot × option × đổi?
npm run char:test             # toàn bộ test hợp đồng C1–C11
npm run char:silhouette       # IoU 24 nguyên mẫu, xuất ma trận
npm run char:sheet -- <id>    # Chụp Sheet PNG (cùng builder)
npm run char:random -- <n>    # n seed tổ hợp hợp lệ, kiểm C8
npm run char:perf             # draw call, số đỉnh, thời gian dựng
```

---

## 11. YÊU CẦU UI XƯỞNG NHÂN VẬT

1. **Chọn bằng lưới thumbnail** (render sẵn từ chính builder, 96px), không chỉ dropdown chữ; tooltip nêu thông số chính (vd. "rộng 1.08H").
2. Option bị vô hiệu hiển thị lý do (mục 7). Option "dead" (nếu còn) bị ẩn khỏi UI ở bản build và làm test fail.
3. **Chỉ báo "đang áp dụng"** và **diff spec** (những slot đã khác nguyên mẫu); nút "Về nguyên mẫu" từng slot.
4. **Hoàn tác/Làm lại** (≥ 50 bước); phím tắt.
5. "Ngẫu nhiên theo seed": hiện seed, chỉ sinh tổ hợp hợp lệ, kết quả tái lập được từ seed.
6. Thanh đo hiện có (G12, cỡ chi tiết @390px, CH) cập nhật tức thời theo spec; thêm đo "Bóng khác biệt so với nguyên mẫu gần nhất".
7. **Xoay 360° & trượt mặt**: giữ; thêm chạy tự động quét 0–360° bước 15°, đánh dấu góc lỗi.
8. **Chụp Sheet PNG** gồm: 4 góc (trước, 3/4, ngang, sau), lưới 8 biểu cảm, lưới 9 khẩu hình, callout trang phục theo lớp, ô màu + tỷ lệ Value, thước chiều cao theo `H`, hàng bóng đen so sánh 24 nguyên mẫu.
9. **Xuất JSON** = `ResolvedSpec` + `specRevision`; **Nhập JSON** kiểm Zod và báo lỗi rõ từng trường.
10. Không nhân đôi nguồn: UI đọc/ghi **chỉ** `CharacterSpec`.

---

## 12. LỘ TRÌNH THI CÔNG (TUẦN TỰ, MỖI PHASE CÓ NGHIỆM THU)

### C0 — Chẩn đoán & test đỏ (1 phiên)
- [ ] Tìm mọi nơi UI cập nhật lựa chọn → nơi nào dựng mô hình (`Actor3D`, Sheet, render).
- [ ] Viết `scripts/char-audit.ts`, `scripts/char-render-diff.ts`, `tests/option-effect.test.ts` (đang **đỏ**).
- [ ] Điền `docs/character/option-audit.md`: bảng dead option + nguyên nhân gốc H1–H10 có bằng chứng.
- **Nghiệm thu:** `npm run char:audit` chạy; test đỏ tái hiện đúng lỗi người dùng báo; nguyên nhân gốc được nêu rõ.

### C1 — Spec, registry, builder thuần (nền)
- [ ] `CharacterSpec` + Zod, `defaults`, `resolveSpec`, `buildCharacter` (hiện bọc code cũ nếu chưa thay hết), `signature`.
- [ ] Cấm `??` fallback registry (ESLint rule `no-restricted-syntax` hoặc helper `getOrThrow`).
- [ ] UI chỉ qua `setSlot`.
- **Nghiệm thu:** `char:test` C3, C4, C5, C7 xanh; `Actor3D` hiển thị y như trước cho cấu hình mặc định (snapshot không đổi).

### C2 — Dáng thân (10) + chân/tay (sửa lỗi chính)
- [ ] `bodyTypes.ts` theo 6.1; `buildBody` đọc `profile/torsoH/legLen/armLen/lean`; neo cập nhật.
- [ ] Áo/ghi-lê dựng theo profile (tạm thời lớp áo mặc định co giãn theo profile).
- **Nghiệm thu:** C1 (slot `bodyType`) xanh cho cả 10; ảnh `product/character/bodytypes-lineup.png`; C9 xanh.

### C3 — Dáng đầu (8) + mặt (mắt 9, mày 7, biểu cảm 8, viseme 9)
- [ ] `buildHead` biến dạng; `buildFace` ánh xạ decal theo bề mặt đã biến dạng; râu mèo (`catFeatures`).
- [ ] Bảng biểu cảm/viseme dạng dữ liệu.
- **Nghiệm thu:** C1 (`headShape`), C2, C10 xanh; `product/character/faces-grid.png` (8×9 ma trận biểu cảm × kiểu mắt).

### C4 — Mũ & tóc (18)
- [ ] `buildHeadwear` suy ra từ hình đầu; cờ `hidesHair`, `ears`; neo `crown/forehead/ear`.
- **Nghiệm thu:** C1 (`headwear`) và C8 (không xuyên) xanh; lineup 18 mũ/tóc trên 4 dáng đầu khác nhau.

### C5 — Trang phục nhiều lớp (22)
- [ ] `buildOutfit`: torsoShell, sleeves, collar, lower, sash, overlays; texture 512² theo khóa đầy đủ.
- [ ] Tài liệu tham khảo trang phục.
- **Nghiệm thu:** C1 (`outfit`) xanh cho cả 22; mỗi áo kiểm trên ≥ 3 `bodyType` hợp lệ không xuyên; `product/character/outfits-lineup.png`.

### C6 — Tay, giày/dép, phụ kiện, vật cầm
- [ ] `hands` (6), `footwear` (6), `accessories` (≥ 16), neo + quy tắc Zero Floating Props.
- **Nghiệm thu:** C1 (`footwear`, `accessories`) xanh; kiểm tra tay cầm ở `idle/talk/walk`.

### C7 — Hoạt hình thích ứng (hem, tay áo, khăn, lean)
- [ ] Chuỗi hem/khăn tất định; áp `lean` toàn chuỗi; biến thể `walk` cho `robe_floor`.
- **Nghiệm thu:** C9 xanh; `product/character/MotionCheck.mp4` (8 nguyên mẫu đi/đứng/nói) không xuyên, không trôi chân; render lại 2 lần cùng băm khung hình.

### C8 — Màu, tông da, gate tương phản
- [ ] 6 tông da, palette theo nguyên mẫu/pack, kiểm Value Hierarchy + G12 toàn bộ.
- **Nghiệm thu:** C10 xanh cho `headShape × eyeStyle × skin`.

### C9 — 24 nguyên mẫu + ngẫu nhiên có ràng buộc
- [ ] `archetypes.ts` (24 spec), `compat.ts` đầy đủ, "Ngẫu nhiên theo seed" hợp lệ.
- **Nghiệm thu:** C6 (IoU ≤ 0.85), C8 (500 seed, 0 vi phạm) xanh; ma trận IoU lưu `docs/character/silhouette-matrix.md`.

### C10 — UI & Sheet
- [ ] Lưới thumbnail, vô hiệu hóa có lý do, undo/redo, diff spec, quét 360°, Sheet đầy đủ (mục 11), xuất/nhập JSON.
- **Nghiệm thu:** C5 xanh (xuất→nhập→cùng chữ ký); thao tác thủ công do agent chạy bằng browser tự động và ghi lại ảnh chụp trước/sau cho từng slot.

### C11 — Hiệu năng, hồi quy, tài liệu, bàn giao
- [ ] `char:perf` đo draw call/đỉnh/thời gian dựng, ghi baseline (không bịa ngưỡng; ngân sách đề xuất: toàn thân ≤ 40 draw call, dựng nhân vật mới ≤ 150 ms).
- [ ] C11 (dispose) xanh; snapshot ảnh tham chiếu theo backend; `docs/character/` đủ: style-bible, catalog, hướng dẫn thêm option mới (từng bước + test bắt buộc).
- [ ] **Checklist thủ công C12:** mỗi nguyên mẫu — bóng đọc được @390px; mặt không nổi/chìm; viền đều; áo không xuyên thân/tay; mũ không xuyên đầu; màu đạt Value; không lỗi 360°.
- **Nghiệm thu cuối:** `npm run char:test` toàn xanh; báo cáo `docs/character/FINAL_REPORT.md` (bảng gate, số đo thật, danh sách `UNVERIFIED`, mục cần người dùng duyệt).

---

## 13. HIỆU NĂNG (NGÂN SÁCH ĐỀ XUẤT, CHỈ CHỐT SAU KHI ĐO)

| Hạng mục | Mục tiêu khởi điểm |
|---|---|
| Draw call mỗi nhân vật (toàn bộ lớp) | ≤ 40 |
| Số đỉnh mỗi nhân vật | ≤ 25.000 |
| Texture mỗi nhân vật | ≤ 3 × 512² (thân/áo, mặt, phụ kiện gộp) |
| Dựng mới khi đổi option | ≤ 150 ms (chỉ dựng lại slot bị ảnh hưởng + slot phụ thuộc) |
| Đám đông | dùng `InstancedMesh`/nhân bản có biến thể màu; không dựng đầy đủ cho nhân vật nền xa |

Dựng gia tăng: đổi `bodyType` → dựng lại thân + áo + neo; đổi `headShape` → đầu + mặt + mũ/tóc + phụ kiện đầu; đổi `outfit` → chỉ áo; đổi màu → cập nhật uniform/texture, không dựng lại geometry.

---

## 14. BẪY ĐÃ BIẾT (PHẢI TRÁNH)

- Dùng `useFrame` của R3F để hoạt hình → Remotion render sai; dùng `useCurrentFrame`.
- Texture `CanvasTexture` tạo mỗi frame hoặc quên `needsUpdate`; hoặc không chờ nạp font (dùng `delayRender` khi vẽ chữ lên áo).
- Font hỗ trợ tiếng Việt cho chữ trên áo/phụ đề (kiểm `ẫ ặ ữ ỵ`).
- Hình đầu biến dạng nhưng viền Inverted-Hull dùng geometry gốc → viền lệch; dùng cùng geometry đã biến dạng.
- Vỏ áo `scale` đồng dạng thay vì offset theo pháp tuyến → méo ở chỗ phình bụng; dùng offset pháp tuyến.
- Quên `dispose()` → rò bộ nhớ khi bấm đổi nhiều.
- Preview và Sheet dùng hai đường dựng khác nhau → ảnh Sheet không khớp mô hình.
- Nới ngưỡng test để "xanh" thay vì sửa option: cấm (cần ADR).
- Ngẫu nhiên không seed trong dựng hình → mỗi lần chụp khác nhau.

---

## 15. ĐỊNH NGHĨA HOÀN TẤT

Hoàn tất khi **tất cả** đúng:
1. `npm run char:test` xanh (C1–C11), kèm `char:silhouette` và `char:random`.
2. Không còn dead option; mọi id UI tồn tại trong registry; không có fallback im lặng.
3. Chọn bất kỳ giá trị nào ở Dáng thân/Dáng đầu/Mắt/Mũ-Tóc/Áo/Chân-giày/Phụ kiện/Màu → mô hình đổi ngay, nhìn thấy ở 390px, và khôi phục được khi chọn lại.
4. 24 nguyên mẫu dựng từ spec, bóng khác biệt, đạt G12/Value Hierarchy.
5. Sheet PNG và render Remotion khớp preview (cùng `signature`).
6. Tài liệu đầy đủ, `FINAL_REPORT.md` có số đo thật; phần chưa kiểm được ghi `UNVERIFIED`.

---

## PHỤ LỤC A — MẪU TEST HỢP ĐỒNG (khung)

```ts
// tests/option-effect.test.ts
import { describe, it, expect } from 'vitest';
import { defaults, buildCharacter, registry, renderSilhouette, xorPct } from '../testkit';

const SLOTS = ['bodyType','headShape','headwear','outfit','footwear','accessories'] as const;

describe('Option Effect Contract', () => {
  for (const slot of SLOTS) {
    const base = buildCharacter(defaults);
    for (const opt of registry[slot].ids()) {
      if (opt === defaults[slot]) continue;
      it(`${slot}:${opt} đổi signature và bóng`, async () => {
        const spec = { ...defaults, [slot]: opt };
        const built = buildCharacter(spec);                 // throw nếu id lạ
        expect(built.signature).not.toBe(base.signature);
        const pct = xorPct(await renderSilhouette(base), await renderSilhouette(built));
        expect(pct).toBeGreaterThanOrEqual(registry[slot].get(opt).minEffect.xorSilhouettePct);
      });
    }
  }
});
```
(Với option bị `compat` vô hiệu hóa ở spec mặc định, test dùng spec nền hợp lệ do `compat.baseFor(slot,opt)` cung cấp.)

## PHỤ LỤC B — QUY TRÌNH THÊM MỘT OPTION MỚI (cho tương lai)
1. Thêm bản ghi vào registry (đủ `params`, `minEffect`, `requires/conflicts`).
2. Cài/đọc `params` trong generator tương ứng (không thêm nhánh `if (id===…)`).
3. Thêm thumbnail tự động; chạy `char:audit`.
4. `char:test` phải xanh, đặc biệt C1/C3/C7/C8.
5. Cập nhật `docs/character/catalog.md` và ảnh lineup.
