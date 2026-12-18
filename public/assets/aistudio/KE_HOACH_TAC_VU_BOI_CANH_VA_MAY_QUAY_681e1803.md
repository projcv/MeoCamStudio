# KẾ HOẠCH TÁC VỤ: BỐI CẢNH & MÁY QUAY — Méo Cam Studio
Phạm vi: `Xưởng Bối Cảnh Đóng Vỏ`, `CameraRig3D`, `ShotRunner`, tích hợp `Actor3D`. Phong cách Hoạt hình lai 3D-2D Toon.

## 0. LUẬT CHO AGENT
1. Viết test đỏ tái hiện lỗi (B0, K0) **trước** khi sửa.
2. Số đo do lệnh chạy ra; không chạy được → ghi `UNVERIFIED`.
3. Không `Math.random/Date.now` trong dựng cảnh/camera; dùng RNG seed (mulberry32) + `frame`.
4. Hằng số ở `tokens` (`scene.tokens.ts`, `camera.tokens.ts`). Không magic number.
5. Cấm fallback im lặng (`?? default`) cho id cảnh/slot/mark; lỗi phải throw hoặc hiện cảnh báo UI.
6. Giữ nguyên hệ QA hiện có ("QA 21 cổng"); gate mới tiền tố `B-G*` (bối cảnh), `K-G*` (camera).
7. Lệnh lỗi: thử tối đa 3 cách, ghi blocker, chuyển task độc lập. Việc cần người → `docs/scene-camera/NEEDS_USER.md`.
8. Commit nhỏ, mỗi task một commit.

---

## 1. LỖI CẦN SỬA (từ ảnh chụp `old_study`, FOV 40°, seed #245)
- L1. Camera đặt sát tường: một mặt tường phẳng chiếm ~40% khung trái, che cảnh.
- L2. Dải xanh dương ở đáy khung = màu clear/void lộ ra ngoài sàn.
- L3. Phòng là hộp 6m×3m×5m kín: tường mỏng phẳng, trần xám phẳng, không có cửa sổ nhìn ra ngoài, không có không gian phía sau cửa.
- L4. Texture tường mờ/kéo giãn, không theo tỷ lệ mét.
- L5. Khung hình không có chủ thể: camera không bám nhân vật/điểm đứng (`center, desk_front, partner, window_side, door_way`).
- L6. Quay/xoay Studio thấy rõ "hộp" từ ngoài.
- L7. Kích thước phòng/đồ vật không sát thực tế (1 CH = 1.70 m).

---

## 2. CHUẨN CHUNG (tạo trước, dùng cho B và K)

### 2.1. Hệ tọa độ & đơn vị — `studio-core/src/world/coords.ts`
| Mục | Chuẩn |
|---|---|
| Đơn vị | mét. `CH = 1.70 m` (chiều cao nhân vật chuẩn). Quy đổi `H` (đầu) ↔ mét lấy từ module nhân vật, không hardcode |
| Hệ trục | tay phải, `+Y` lên, `+Z` = "mặt tiền sân khấu" (hướng về phía camera mặc định), gốc `(0,0,0)` = giữa sàn |
| Yaw nhân vật `ψ` | độ, `0` = nhìn về `+Z`; hướng nhìn `f = (sinψ, 0, cosψ)` |
| Azimuth camera `θ` | độ quanh `+Y`, `0` = camera ở `+Z` của chủ thể; `θ` tăng về phía `+X` |
| Elevation `φ` | độ, `+` = camera cao hơn mắt chủ thể |
| Vị trí camera | `C = T0 + d·(sinθ·cosφ, sinφ, cosθ·cosφ)` (T0 = điểm chủ thể) |
| Azimuth tương đối | `θ_rel = θ − ψ` (0 = trực diện, ±90 = hồ sơ, 180 = sau lưng) |
| FOV | FOV **dọc** (độ). Quy đổi ngang: `hfov = 2·atan(tan(vfov/2)·aspect)` |
| Roll | 0 (trừ shot `dutch` ≤ 8°) |
| Near/Far | `near=0.05`, `far=300`; ghi vào tokens |

### 2.2. Kích thước thực chuẩn (m)
Cửa chính `0.9×2.0`; cửa sổ `1.0×1.2`, bệ `0.9`; tường dày `0.20` (trong nhà), `0.12` (vách); chiều cao trần `2.7–3.2`; bàn viết `1.2×0.6×0.75`; ghế `0.45` cao mặt ngồi; giường/phản `1.8×1.2×0.45`; hành lang rộng `1.4–1.8`; ngõ `2.2–3.0`. Lưu `scene.tokens.ts`.

---

## 3. PHẦN BỐI CẢNH (B0–B8)

### B0 — Audit & test đỏ
- **File:** `scripts/scene-audit.ts`, `tests/scene/audit.test.ts`.
- **Làm:** với mỗi cảnh (6) × thời điểm (3) × slot camera (4) + quét orbit 0–360° bước 10°: render still 640px; tính
  - `void_pct`: % pixel trùng màu clear (dung sai ΔE≤3);
  - `max_plane_pct`: % khung bị **một** mesh phẳng chiếm lớn nhất (pass ID: material override màu duy nhất theo mesh id);
  - `min_clearance`: khoảng cách nhỏ nhất camera → bề mặt (8 tia + 6 hướng trục);
  - `depth_layers`: số lớp sâu khác nhau từ histogram depth (bin 5 m);
  - `window_door_void_pct`: % pixel trong vùng lỗ mở (cửa/cửa sổ) là void.
- **Xuất:** `docs/scene-camera/scene-audit.md` + contact sheet `product/scene/audit/*.png`.
- **Nghiệm thu:** `npm run scene:audit` chạy; test đỏ tái hiện L1, L2, L3.

### B1 — SceneSpec & thư viện lắp ghép
- **File:** `src/scene/SceneSpec.ts` (Zod), `src/scene/specs/<scene>.ts` ×6, `src/scene/kit/*`.
- **SceneSpec gồm:** `id, kind(interior|alley|yard|market), dimsReal{w,h,d}, shell{walls[], openings[], roof}, floor, zones[], props[], lights[], stageMarks[], camVolume[], exterior, fog, seedRules`.
- **Kích thước đích:**

| Cảnh | Kích thước (R×C×S, m) | Đặc điểm bắt buộc |
|---|---|---|
| `old_study` Phòng đọc Ông Giáo | 4.5 × 3.0 (đỉnh 3.4) × 3.8 | 1 cửa chính + 2 cửa sổ có song, cột kèo gỗ, bàn viết, kệ sách, phản, đèn dầu, nghiên bút |
| `corridor_night` Hành lang đêm đèn dầu | 1.6 × 2.8 × 9.0 | 3 cửa bên, 1 lối mở cuối ra sân, gạch lát lưới 0.3 m, đèn dầu treo |
| `alley_fog` Ngõ nhỏ sương đêm | rộng 2.4–3.0, dài ≥ 14, hơi cong | 2 bên tường/rào cao thấp khác nhau, cổng, cột đèn, mái hiên nhô, nhà nền xa |
| `village_yard_dusk` Sân làng chiều tà | sân ≥ 14 × 14 + làng | mặt tiền nhà, giếng, cây, hàng rào, đồi nền 3 lớp |
| `market_dawn` Góc chợ quê buổi sớm | lối chợ ≥ 12 m | sạp, mái che, rổ, sào tre, đám đông nền, sương |
| `old_bedroom` Buồng ngủ nhà xưa | 3.4 × 2.8 (đỉnh 3.1) × 3.2 | phản/giường gỗ, rương, cửa sổ nhỏ, đèn dầu, màn |
- **Nghiệm thu:** `npm run scene:validate` — Zod pass cho 6 spec; mọi kích thước nằm trong ±10% bảng trên; mọi `id` mark/prop tồn tại.

### B2 — Vỏ nhà có độ dày và lỗ mở thật
- **File:** `src/scene/build/buildShell.ts`.
- **Làm:**
  1. Tường dựng từ đoạn quanh lỗ mở (không CSG): có độ dày, khung cửa (jamb), bệ cửa sổ (sill), lanh-tô (lintel), song cửa.
  2. Tường **một mặt (single-sided)**, pháp tuyến hướng vào trong; nhìn từ ngoài tường không vẽ (tránh "hộp").
  3. Chân tường (skirting), phào, vết bẩn/nứt bằng decal; sàn có vật liệu thật (gạch nung lưới 0.3 m / ván gỗ khổ 0.15 m).
  4. UV theo **mét thế giới** (box/triplanar), 1 chu kỳ texture ≤ 1.0 m; bật anisotropy 8 + mipmap; thay texture nhiễu mờ bằng vẽ tay (vữa/gỗ/gạch) rõ nét.
- **Nghiệm thu:** `npm run scene:still -- old_study --cam wide` — không còn tường phẳng trơn lớn; `B-G6` pass; không z-fighting ở mép.

### B3 — Thế giới ngoài vỏ (hết void, hết "hộp")
- **File:** `src/scene/build/buildExterior.ts`.
- **Làm:**
  1. Clear color = màu sương/trời theo thời điểm (không bao giờ xanh phẳng).
  2. Mặt đất kéo dài ≥ 200 m, fade vào sương.
  3. Sau mỗi lỗ mở: backdrop nhiều lớp (4 lớp tại 8 / 20 / 50 / 120 m: cây gần, mái nhà, đồi, trời gradient) có parallax; ban đêm thêm sao/đèn xa.
  4. Sau cửa trong nhà: `portalRoom` nhỏ (≥ 2×2.5×3 m) có đèn mờ, hoặc hành lang kéo dài — không để lỗ mở trống.
  5. Ngoại cảnh (ngõ/sân/chợ): trời + đường chân trời + 3 lớp xa; không có mép thế giới nhìn thấy được.
- **Nghiệm thu:** `B-G1`, `B-G7` pass (void ≤ 0.5%; lỗ mở không void) trên mọi still và quét orbit trong `camVolume`.

### B4 — Đặc trưng kiến trúc từng cảnh
- **File:** `src/scene/kit/{beams,columns,roof,windows,doors,floors}.ts`.
- **Làm:** nhà xưa: cột (đường kính 0.2) theo lưới gian, xà/kèo/đòn tay, mặt dưới mái ngói thấy được thay trần phẳng; tường vữa trên + ván gỗ dưới (wainscot cao 1.0 m); cửa panô; cửa sổ song tiện. Hành lang: cột + dầm lặp nhịp, đường hút sâu. Ngõ/chợ: tường gạch vá, cổng, mái hiên, sào, mái che vải.
- **Nghiệm thu:** mỗi cảnh ≥ 5 chi tiết kiến trúc phân biệt (trong still toàn cảnh); `B-G4` (≥ 3 lớp sâu) pass.

### B5 — Set dressing bằng Poisson-disc có luật
- **File:** `src/scene/dress/dress.ts`, `src/scene/dress/rules.ts`.
- **Làm:**
  - Danh mục: `furniture, tabletop, wallHang, floorClutter, hanging, plant, textile`; mỗi món có kích thước thật + neo (tựa tường/đặt mặt bàn/treo).
  - Luật: đồ lớn tựa tường; khoảng cách tối thiểu theo loại; **lối đi ≥ 0.9 m**; vùng sạch `0.6 m` quanh mỗi stage mark; chừa quầng quay cửa; không chồng lấp hộp bao.
  - `must-have` (4 món/cảnh) luôn có; `occluders tiền cảnh` (2 khung viền: khung cửa/rèm/cây) đặt có chủ đích, gắn tag `fgOccluder`.
  - Bụi khí quyển ≤ `42` hạt (token), tất định theo seed.
  - Nút "Đổi bố cục #seed" gọi lại `dress(seed)`; cùng seed → cùng `layoutHash`.
- **Nghiệm thu:** `npm run scene:dress -- <scene> --seeds 200`: `B-G8` (lối đi, mark sạch, không xuyên) 0 vi phạm; `B-G9` (tất định) pass.

### B6 — Ánh sáng theo thời điểm
- **File:** `src/scene/build/buildLighting.ts`.
- **Làm:** 3 preset `day / dusk / night` cho từng cảnh:
  - `day`: nắng xiên qua cửa sổ (hướng/độ cao theo vị trí lỗ mở), sáng nền, bóng mềm.
  - `dusk`: góc thấp ấm cam, bóng dài, viền sáng.
  - `night`: đèn dầu ấm (point/spot có bóng) + ánh trăng lạnh qua cửa; sương.
  - Tối đa 1 directional + 1 đèn có bóng; còn lại không bóng; chùm sáng (light shaft) bằng card; 3-band toon giữ nguyên.
  - Đổi thời điểm = đổi preset, **không** dựng lại hình.
- **Nghiệm thu:** `npm run scene:still -- <scene> --time day|dusk|night` đủ 18 ảnh; hướng sáng khớp lỗ mở; không có vùng đen/cháy > 2% khung.

### B7 — Volume camera & chế độ xem Studio (hết "xoay hộp")
- **File:** `src/scene/camVolume.ts`, `src/studio/StudioOrbit.tsx`.
- **Làm:**
  1. `camVolume`: tập hộp hợp lệ cho camera (đã trừ lề 0.35 m quanh tường/đồ).
  2. 3 chế độ xem: `Shot` (solver cố định), `FreeLook` (giới hạn trong `camVolume`, yaw ±70° quanh mặt tiền, pitch −15°..+25°), `Dollhouse` (xem ngoài: tường quay về phía camera mờ dần/ẩn bằng dither, thế giới ngoài vẫn thấy).
  3. Pivot orbit = stage mark/nhân vật đang chọn, không phải tâm hộp.
  4. Tường/mái che khuất giữa camera–chủ thể: ẩn theo shot (`cutaway: [wallId]`) chỉ khi solver yêu cầu.
- **Nghiệm thu:** quét orbit 360° ở `Dollhouse` và 0–70° ở `FreeLook`: `B-G1` pass; không cảnh nào lộ "hộp" trống.

### B8 — Hoàn thiện 6 cảnh + gate
- **Làm:** áp B2–B7 cho đủ 6 cảnh × 3 thời điểm; đưa `B-G1…B-G9` vào "QA" của Xưởng; xuất `product/scene/<scene>_<time>.png` ("Xuất ảnh bối cảnh PNG" dùng đúng builder).
- **Nghiệm thu:** `npm run scene:test` toàn xanh; `docs/scene-camera/scene-report.md` có bảng 6×3.

---

## 4. PHẦN MÁY QUAY (K0–K10)

### K0 — Audit & test đỏ
- **File:** `scripts/camera-audit.ts`, `tests/camera/audit.test.ts`.
- **Làm:** đặt nhân vật giả (mannequin CH=1.70 m, dùng `Actor3D`) tại từng stage mark; render 4 slot hiện có trên 6 cảnh; đo `subject_in_frame`, vị trí mắt trên khung, `subject_frame_fraction`, `min_clearance`, `face_visible_pct`.
- **Nghiệm thu:** `npm run camera:audit` → `docs/scene-camera/camera-audit.md`; test đỏ cho L1, L5.

### K1 — Toán & tiện ích tọa độ
- **File:** `src/camera/coords.ts` (dùng chuẩn mục 2.1), `tests/camera/coords.test.ts`.
- **Làm:** hàm thuần: `posFromOrbit(T0,d,θ,φ)`, `basis(C,T)`, `fovToFocal(vfov, sensor=24)`, `hfovFromV(vfov,aspect)`, `frameSize(d,vfov,aspect)`, `axisSide(A,B,C)`, `angleBetween(C1,C2,S)`.
- **Công thức cố định:**
  - `Fh = 2·d·tan(vfov/2)`, `Fw = Fh·aspect`.
  - Khoảng cách theo tỷ lệ chiếm khung: `d = Hreg / (2·fill·tan(vfov/2))`, `Hreg = (yHigh−yLow)·CH·heightScale`.
  - Đặt điểm P lên vị trí màn hình `(sx, sy)` (từ trái, từ trên): `T = P − right·(sx−0.5)·Fw − up·(0.5−sy)·Fh`; lặp 2 lần vì `right/up` đổi theo `T`.
  - Phía trục 180°: `side = sign( a.x·(C.z−m.z) − a.z·(C.x−m.x) )`, `a = B−A`, `m` = trung điểm A–B (mặt phẳng XZ).
- **Nghiệm thu:** test đơn vị pass (độ chính xác 1e-6); round-trip `posFromOrbit → angles` khớp.

### K2 — Stage marks & neo chủ thể
- **File:** `src/scene/marks.ts`, `src/camera/subjects.ts`.
- **Làm:** mỗi cảnh có `stageMarks[]` `{id, pos[x,z], yaw, radiusClear}` (ít nhất `center, desk_front, partner, window_side, door_way` cho `old_study`; tương tự cho cảnh khác). `subjects.ts` lấy neo từ `buildCharacter().anchors`: `head.faceFront`, `head.crown`, `body.waist`, `foot.*`. Chủ thể có thể là: nhân vật, prop (`prop:<id>`), điểm (`mark:<id>`).
- **UI Xưởng Bối Cảnh:** thêm chọn "Điểm đứng" + hiển thị mannequin tại mark; mọi slot camera bám vào mark đang chọn.
- **Nghiệm thu:** `npm run scene:marks` in tọa độ mọi mark, kiểm tra không xuyên đồ, mark nằm trong vùng đi lại.

### K3 — ShotSpec & solver (lõi)
- **File:** `src/camera/ShotSpec.ts` (Zod), `src/camera/solveShot.ts` (hàm thuần).
- **ShotSpec:**
```json
{
  "shot_id": "S012", "scene": "old_study", "time": "day", "duration_f": 96,
  "subjects": [{ "id": "ongGiao", "mark": "desk_front", "yaw": 200 }],
  "focus": "ongGiao.face",
  "scale": "MS", "lens": "normal",
  "angle": { "azimuth_rel": 25, "elevation": 4, "height": "eye" },
  "framing": { "screen_x": 0.38, "screen_y_eye": 0.33, "lead_room": true },
  "move": { "type": "push_in", "to_scale": "MCU", "ease": "inOutCubic", "start_f": 6, "end_f": 90 },
  "in":  { "type": "cut", "motivation": "line_start" },
  "out": { "type": "dissolve", "frames": 8 },
  "axis": { "pair": ["ongGiao", "laoHac"], "side": "+" },
  "constraints": { "no_clip": true, "visible": ["ongGiao.face"], "cutaway": [] }
}
```
- **Bảng cỡ cảnh** (`camera.tokens.ts`; vùng theo tỷ lệ chiều cao nhân vật, 0 = chân, 1 = đỉnh đầu):

| Scale | Vùng `[yLow, yHigh]` | `fill` (chiều cao vùng / khung) | FOV dọc mặc định (khoảng) |
|---|---|---|---|
| EWS | chủ thể ≤ 25% khung, môi trường chi phối | — | 40–55 |
| WS | [0, 1] | 0.55 | 40–46 |
| MWS | [0.30, 1] | 0.80 | 36–42 |
| MS | [0.45, 1] | 0.85 | 32–38 |
| MCU | [0.62, 1] | 0.85 | 28–34 |
| CU | [0.66, 1] | 0.88 | 24–30 |
| ECU | [0.80, 0.95] (mắt) | 0.70 | 20–26 |
(Giá trị khởi điểm; điều chỉnh để pass `K-G2/K-G3`, ghi ADR nếu đổi.)
- **Thuật toán `solveShot`:**
  1. `T0` = điểm focus (theo `focus`), `θ = ψ + azimuth_rel`, `φ = elevation`.
  2. FOV theo `lens`/scale; tính `d` từ công thức K1 (với 9:16 lấy `max(d_theo_chiều_cao, d_theo_chiều_rộng)`, chiều rộng chủ thể = vai ≈ 0.8H).
  3. `C = posFromOrbit`; tính `T` để eye/focus đạt `(screen_x, screen_y_eye)`; lead room: nếu chủ thể nhìn sang phải thì `screen_x ≤ 0.5 − 0.08`, nhìn trái thì `≥ 0.5 + 0.08`.
  4. Gọi K5 (va chạm/fallback) và K4 (kiểm khung); trả `{C, T, fov, roll:0, keyframes[]}`.
- **Nghiệm thu:** `npm run camera:solve -- <shotSpec.json>` in camera; test: cùng spec ×2 → băm keyframe giống hệt.

### K4 — Validator khung hình
- **File:** `src/camera/validate/framing.ts`.
- **Kiểm (mỗi frame mẫu, 6 frame/shot):**
  - `focus` nằm trong vùng an toàn (lề ≥ 10%).
  - CU/MCU/MS: đường mắt ở `0.28–0.40` từ mép trên; headroom `4–14%`.
  - Mặt/đầu không bị cắt ở CU/MS (bbox đầu nằm trọn khung).
  - `lead_room`: khoảng trống phía trước mặt ≥ khoảng phía sau + 8% bề rộng khung.
  - **Khuất:** bắn tia từ camera tới 5 điểm (mắt L/R, mũi-giữa mặt, đỉnh đầu, cằm); mặt thấy ≥ 95% pixel, trừ vật có tag `fgOccluder` (che ≤ 25% khung).
  - Nền sau mặt: vùng trong bán kính 15% quanh mặt không chứa vật tương phản cao cắt silhouette; tường trơn chiếm ≤ 35% vùng nền.
- **Nghiệm thu:** `npm run camera:validate -- <scene>` xuất bảng pass/fail theo shot.

### K5 — Va chạm camera & chuỗi xử lý khi bị chặn
- **File:** `src/camera/collision.ts`.
- **Làm:** camera là cầu bán kính `0.35 m`.
  1. Bắn tia `C→T0`; nếu cắt bề mặt trước `d` → camera bị chặn.
  2. Chuỗi xử lý theo thứ tự: (a) tăng FOV tối đa +8° trong khung lens cho phép và lùi theo tia tới `d_free`; (b) quét azimuth ±15°, ±30°, ±45°, ±60° chọn hướng thoáng nhất **giữ phía trục 180° và luật 30°**; (c) bật `cutaway` cho tường/vật chặn (chỉ trong shot đó) và ghi vào `shot-plan`; (d) nếu vẫn thất bại → báo lỗi `K-G4` kèm đề xuất (đổi scale/mark).
  3. Không bao giờ để bề mặt nằm trong `near` hoặc cách < 0.35 m.
- **Nghiệm thu:** `npm run camera:collision -- <scene>`: 0 shot kẹt; mọi shot có `min_clearance ≥ 0.35`.

### K6 — Thư viện chuyển động
- **File:** `src/camera/moves.ts`, `src/camera/ease.ts`.
- **Loại:** `static, pan, tilt, dolly_in, dolly_out, truck, pedestal, push_in, pull_out, reveal_pullback, orbit, follow, crane, whip_pan, rack_to_subject` (chuyển trọng tâm giữa hai chủ thể).
- **Ràng buộc (token):**

| Chuyển động | Giới hạn |
|---|---|
| Pan/tilt thường | ≤ 20°/s |
| `whip_pan` | 6–10 frame, ≤ 90° |
| Dolly/truck | ≤ 1.2 m/s |
| Orbit | bán kính cố định, ≤ 25°/s, ≤ 90°/shot |
| `reveal_pullback` | 15–32 frame |
| `follow` | độ trễ damping 6–10 frame, giữ `lead_room` |
| Mọi chuyển động | easing `inOutCubic` mặc định; giữ tĩnh 6 frame đầu và cuối (`settle`); không overshoot; roll = 0 |
- Mọi chuyển động có `motivation` (`follow_action | reveal | emphasize | transition`); không có chuyển động vô cớ.
- **Nghiệm thu:** `npm run camera:moves-test`: đo đạo hàm bậc 1/2 trên đường đi, không vượt giới hạn, không giật (đạo hàm bậc 3 giới hạn trong token).

### K7 — Logic chuyển cảnh & luật quay phim
- **File:** `src/camera/validate/sequence.ts`.
- **Luật tự kiểm giữa hai shot liền kề cùng cảnh:**
  1. **Trục 180°:** `axisSide` không đổi, trừ shot trung hòa (`axis_cross: "neutral"`) hoặc camera đi xuyên trục trong shot (`axis_cross: "in_shot"`).
  2. **Luật 30°:** cùng chủ thể thì `angleBetween(C1,C2,S) ≥ 30°` **hoặc** đổi cỡ cảnh ≥ 1 bậc.
  3. **Eyeline match:** hội thoại hai người: A nhìn sang phải khung ⇒ B nhìn sang trái khung; `screen_x` nghịch hướng.
  4. **Cắt có động cơ:** `in.motivation ∈ {line_start, action, reaction, reveal, insert}`.
  5. **Cảnh mới = shot thiết lập** (EWS/WS) trong 2 shot đầu của cảnh/địa điểm mới.
  6. **Chuyển cảnh:**

| Tình huống | Chuyển |
|---|---|
| Cùng cảnh, thoại/hành động | `cut` (cắt theo lời/hành động) |
| Đổi địa điểm cùng thời gian | `dissolve` 6–10 frame (Matched-Vector Cross-Dissolve) |
| Nhảy thời gian | `fade` 12–20 frame |
| Khám phá | `reveal_pullback` 15–32 frame |
| Năng lượng/chuyển nhanh | `whip_pan` 6–10 frame |
| Đổi `day/dusk/night` | `dissolve`, không cắt cứng |
  7. Cảnh đối thoại: tối đa 2 shot liên tiếp cùng cỡ cảnh; không lặp cùng góc ≥ 3 lần.
- **Nghiệm thu:** `npm run camera:sequence -- <episode>`: 0 vi phạm; báo cáo từng cặp shot.

### K8 — Thư viện preset & ánh xạ 4 slot UI
- **File:** `src/camera/presets.ts`.
- **4 slot hiện có phải được định nghĩa lại bằng ShotSpec (không hardcode vị trí):**

| Slot UI | Spec |
|---|---|
| Toàn cảnh phòng đọc | `scale: WS/EWS`, FOV 40–46, camera ở góc đối diện cửa, cao 1.5 m, nhìn tâm phòng cao 1.2 m; yêu cầu thấy cửa + cửa sổ + ≥ 60% sàn + ≥ 3 lớp sâu; chủ thể ở `center` |
| Trung cảnh bàn viết | `MS`, FOV 35, `azimuth_rel 25`, chủ thể `desk_front`; nền chọn hướng có cửa sổ/kệ (nền trơn ≤ 35%) |
| Qua vai cửa sổ | `OTS`: camera sau vai người nói (cách 0.6 m sau, lệch 0.3 m, elevation +4°), mặt người nghe ở `window_side` tại 1/3 khung; vai tiền cảnh ≤ 30% bề rộng |
| Cận cảnh biểu cảm | `CU`, FOV 30, `azimuth_rel ±20`, mắt tại đường 1/3; nền thoáng |
- **Preset bổ sung (≥ 12):** `low_hero, high_overview, profile_two_shot, ots_A, ots_B, insert_prop, pov, doorway_push_through, window_look_out, establishing_exterior, crowd_wide, reaction_cu`.
- **Mỗi preset có biến thể 16:9 và 9:16** (solve riêng, không crop).
- **UI:** lớp phủ khung (lưới 1/3, vùng an toàn, crop 9:16), hiển thị chỉ số K-G thời gian thực, nút "Bám chủ thể", chọn `scale/angle/lens` và xem kết quả tức thì.
- **Nghiệm thu:** `npm run camera:presets` render mọi preset × 6 cảnh × 2 tỷ lệ; `K-G1…K-G5` pass.

### K9 — Tích hợp `ShotRunner` / Remotion
- **File:** `src/engine/CameraRig3D.tsx`, `src/engine/ShotRunner.tsx`.
- **Làm:** `CameraRig3D` chỉ đọc keyframe từ `solveShot` theo `useCurrentFrame()` (không `useFrame` của R3F); `ShotRunner` đọc `shot-plan.json` (thêm các trường ShotSpec ở trên), chuyển shot theo `start_frame`; dissolve/fade hiện thực bằng hai camera hoặc overlay chung một thời gian; `cutaway` áp theo shot.
- **Nghiệm thu:** `Dev-CameraLogicDemo` (composition) gồm 1 đoạn hội thoại 2 người ≥ 12 shot đủ các loại chuyển cảnh; render 2 lần → cùng băm khung hình; `npm run camera:sequence` pass.

### K10 — Gate & báo cáo cuối
- Đưa `K-G1…K-G12` vào "QA".
- `npm run camera:test` toàn xanh; `docs/scene-camera/camera-report.md` có bảng preset × cảnh × tỷ lệ.

---

## 5. GATE (ngưỡng pass)

| Gate | Kiểm | Ngưỡng |
|---|---|---|
| B-G1 | `void_pct` mọi frame/ảnh | ≤ 0.5% |
| B-G2 | Một mesh phẳng không-chủ-thể chiếm khung (shot không phải CU) | ≤ 30% |
| B-G3 | `min_clearance` camera | ≥ 0.35 m |
| B-G4 | Lớp chiều sâu ở WS/MS | ≥ 3 |
| B-G5 | Kích thước cảnh/cửa/đồ so với bảng thực | trong ±10% |
| B-G6 | Texel/độ nét tường-sàn (chu kỳ texture ≤ 1 m; phương sai Laplacian ≥ baseline đã duyệt) | pass |
| B-G7 | Lỗ mở (cửa/cửa sổ) không void | `window_door_void_pct` = 0 |
| B-G8 | Lối đi ≥ 0.9 m, mark sạch, không xuyên (200 seed) | 0 vi phạm |
| B-G9 | Cùng seed → cùng `layoutHash` | 100% |
| K-G1 | Focus trong vùng an toàn (lề 10%); đầu trọn khung ở CU/MS | 100% frame mẫu |
| K-G2 | Mắt ở 0.28–0.40 từ trên; headroom 4–14% | 100% |
| K-G3 | `subject_frame_fraction` so với đích | ±8% |
| K-G4 | `min_clearance ≥ 0.35 m`, không cắt near-plane | 0 lỗi |
| K-G5 | Mặt thấy ≥ 95% (trừ `fgOccluder`) | 100% |
| K-G6 | Trục 180° | 0 vi phạm |
| K-G7 | Luật 30° | 0 vi phạm |
| K-G8 | Giới hạn tốc độ/jerk/easing/settle | 0 vi phạm |
| K-G9 | Loại & độ dài chuyển cảnh hợp lệ; shot thiết lập đầu cảnh | 0 vi phạm |
| K-G10 | Cả 16:9 và 9:16 pass K-G1…K-G5 | 100% |
| K-G11 | Tất định (băm keyframe + khung hình) | 100% |
| K-G12 | FOV nằm trong khoảng của scale | 100% |

Ngưỡng nằm trong tokens; nới ngưỡng cần ADR trong `docs/decisions/`.

---

## 6. THỨ TỰ & PHỤ THUỘC

```
chuẩn chung (mục 2) → B0, K0 (test đỏ)
B1 → B2 → B3 → B4 → B5 → B6 → B7 → B8
K1 → K2 (cần B1 stageMarks) → K3 → K4 → K5 (cần B2/B7) → K6 → K7 → K8 → K9 → K10
B8 và K10 song song hoàn tất; tích hợp cuối: chạy lại toàn bộ scene:test + camera:test
```

## 7. LỆNH (npm scripts cần có)
```bash
npm run scene:audit | scene:validate | scene:still -- <scene> [--cam <slot>] [--time day|dusk|night]
npm run scene:dress -- <scene> --seeds <n> | scene:marks | scene:test
npm run camera:audit | camera:solve -- <shot.json> | camera:validate -- <scene>
npm run camera:collision -- <scene> | camera:moves-test | camera:sequence -- <episode>
npm run camera:presets | camera:test
```

## 8. ĐỊNH NGHĨA HOÀN TẤT
1. `scene:test` và `camera:test` xanh, đủ `B-G1…B-G9`, `K-G1…K-G12`.
2. Không còn void/clear color lộ; mọi lỗ mở có thế giới phía sau; xoay Studio không còn thấy "hộp".
3. 6 cảnh × 3 thời điểm có ảnh xuất PNG; 4 slot camera + ≥ 12 preset bám đúng chủ thể ở cả 16:9 và 9:16.
4. `Dev-CameraLogicDemo` render tất định, qua `camera:sequence`.
5. `docs/scene-camera/FINAL_REPORT.md`: bảng gate, số đo thật, danh sách `UNVERIFIED`.
