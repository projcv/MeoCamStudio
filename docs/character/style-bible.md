# Character Style Bible — Méo Cam 3D Studio

Tài liệu quy chuẩn mỹ thuật, tỷ lệ, hình khối, màu sắc và quy trình mở rộng cho toàn bộ hệ thống nhân vật **Hybrid 3D-2D Toon** (`studio-core/src/character/`).

---

## 1. Hệ tọa độ & Đơn vị đo (H = 1.0 & CH)
- **Đơn vị cơ sở `H = 1.0`**: Chiều cao chuẩn của 1 đầu người/mèo gốc (`headRadiusY ≈ 0.50H`, đường kính đầu chuẩn `1.0H`).
- **Tỷ lệ tổng thể `heightScale` (`CH`)**: Nằm trong khoảng `[0.60, 1.25]` (`1.00 CH` ứng với chiều cao tiêu chuẩn người trưởng thành ~`2.65H`–`2.95H` tùy thân hình).
- **Quy ước tiếp đất (`Grounding`)**: Bàn chân hoặc đế giày luôn chạm chính xác mặt sàn thế giới **`y = 0.000`** (sai số cho phép `±0.005H`). Mọi lớp thân, đầu, trang phục, tay và phụ kiện được cộng dồn từ mặt sàn đi lên — cấm đặt cố định tọa độ rơi tự do.
- **Trục tọa độ**: `+Y` hướng lên, `+Z` hướng về phía camera chính diện (mặt nhân vật nhìn `+Z`), `+X` hướng sang trái màn hình (vai trái của nhân vật ở `+X`, vai phải ở `-X`).

## 2. Quy chuẩn giải phẫu Hybrid 3D-2D Toon & Quy định `catFeatures`
- **Không cổ dài, không mũi nhô, không tai người**: Giữ đúng phong cách tối giản đặc trưng Méo Cam 3D Studio để tối đa hóa độ đọc ở màn hình dọc `390px` (Shorts 9:16).
- **Phân biệt rõ `catFeatures` (Nhân vật linh vật mèo)**:
  - `catFeatures.ears`: Cho phép gắn đôi tai mèo 3D có viền toon trên đỉnh đầu (tự động điều chỉnh tương thích nếu đội mũ trùm kín như `cone_hat`, `mandarin_hat`, `helmet_moto` thông qua bảng `compat.ts`).
  - `catFeatures.whiskers`: Cho phép gắn 6 sợi ria mèo bám sát bề mặt cong 2 bên má (`buildFace.ts`), biến thiên theo `headShape` và không trượt khi xoay 360°.
  - Với nhân vật người (làng quê, công sở, học đường...), mặc định `catFeatures: { ears: false, whiskers: false }`.

## 3. Viền Toon (Outline) & Đổ bóng 3-Band
- **Chất liệu Toon 3 bậc**: Dùng chung singleton `DataTexture` 3-band (`createToonGradient3Band`) với `NearestFilter`, tạo 3 vùng sáng/trung/tối sắc nét không bị nhòe kiểu PBR nhựa.
- **Tỷ lệ viền ngoài / viền trong**:
  - **Viền ngoài (`Outer Outline`)**: Độ dày **4%** chuẩn theo tỷ lệ cụm khối (`scale` / đùn trực tiếp dọc pháp tuyến đỉnh đã biến dạng `createOutlineMesh`), màu mực tối `#14100e` (`BackSide`).
  - **Viền chi tiết trong (`Inner Detail`)**: Độ dày **35%** so với viền ngoài cho các nét mặt, nếp áo, phụ kiện để không bị bết đen ở kích thước nhỏ `390px`.
- **Outline trên đầu biến dạng (`C2`)**: Luôn tạo mesh outline trực tiếp từ geometry đã biến dạng bởi `deformHeadUnitPoint` (cấm dùng cầu chuẩn scale lên vì sẽ lệch hàm vuông / má phính).

## 4. Quy tắc Bề mặt Cong Khuôn mặt (Zero Face-Slide >35°)
- Mọi thành phần khuôn mặt (`eyeStyle`, `brow`, `expression`, `viseme`, má hồng, ria mèo) phải được dựng bằng `createSurfaceEllipse` / `createSurfaceRibbon` lấy mẫu trực tiếp từ `sampleDeformedHeadSurface(headShape, azimuth, elevation, lift)` với độ nâng bề mặt nhỏ (`0.006H–0.014H`).
- Sai số bám bề mặt tối đa `<= 0.002H`, đảm bảo xoay `0° → 360°` hoàn toàn không nổi tách hay trượt lơ lửng khỏi mặt ở mọi góc `>35°`.

## 5. Phân cấp Sáng-Tối (1.25× Value Hierarchy) & Cổng Tương phản G12
- **Phân cấp sáng tối `1.25×`**:
  - Tính độ chói tương đối `L(c) = 0.2126 R + 0.7152 G + 0.0722 B` (tuyến tính hóa sRGB) cho 3 nhóm chính: **Da (`skin`)**, **Áo chính (`primary`)**, và **Màu phụ (`secondary`)**.
  - Đánh giá tỷ số tương phản giá trị giữa các cặp liền kề `(L_max + 0.05) / (L_min + 0.05) >= 1.25`. Khi thấp hơn ngưỡng, UI Xưởng hiển thị cảnh báo trực tiếp để nghệ sĩ tinh chỉnh.
- **Cổng G12 — Tương phản Mắt / Da (`>= 4.5:1`)**:
  - Với các tông da sáng (`ivory`, `peach`, `warm_olive`), tròng mắt tối `#14100e` tự đạt tỷ số tương phản `> 8:1`.
  - Với các tông da trung/tối (`tan`, `brown`, `deep`), `buildFace.ts` **tự động bật lớp tròng trắng sclera (`#f8f6f0`)** bao quanh đồng tử tối, nâng tỷ số tương phản hiệu dụng lên `>= 10:1` — đảm bảo G12 luôn PASS 100% trên mọi tông da.

## 6. Nguyên tắc Nguồn Sự Thật Duy Nhất & Chuyển động Phụ (Secondary Anim)
- **Single Source of Truth**: Cả Viewport 3D Xưởng, chức năng **Chụp Character Sheet PNG**, chức năng **Xuất JSON** và toàn bộ bộ test tự động đều gọi đúng 1 hàm thuần `buildCharacter(spec)`.
- **Determinism tuyệt đối**: Mọi hàm build, texture painter (`512×512` `DataTexture`) và `applyCharacterSecondaryAnim(animParts, frame, action)` đều thuần toán học theo `frame` và `seed` — cấm `Math.random()`, `Date.now()`, `performance.now()`.

## 7. Hướng dẫn thêm 1 Option mới (Checklist bắt buộc)
1. **Khai báo ID & tham số**: Thêm union ID vào `studio-core/src/character/spec/CharacterSpec.ts` và định nghĩa đầy đủ tham số trong file registry tương ứng (`studio-core/src/character/registry/<slot>.ts`) kèm nhãn tiếng Việt và mô tả.
2. **Bổ sung luật tương thích (nếu có)**: Khai báo xung đột/cảnh báo trong `studio-core/src/character/registry/compat.ts` kèm lý do tiếng Việt rõ ràng.
3. **Cài đặt hình học / họa tiết thực**: Cập nhật builder tương ứng (`buildBody`, `buildHead`, `buildFace`, `buildHeadwear`, `buildOutfit`, `buildLimbs`, hoặc `buildAccessories`) — **tuyệt đối không để fallback âm thầm**.
4. **Chạy đủ 4 lệnh nghiệm thu bắt buộc**:
   - `npm run char:audit` (phải đạt `DEAD = 0, FAIL = 0` và option mới vượt ngưỡng diff pixel)
   - `npm run char:test` (phải PASS 100% cổng C1–C11)
   - `npm run char:random -- 500` (0 lỗi compat / grounding / clip)
   - `npm run char:perf` (Draw calls `<= 40`, Vertices `<= 25,000`, Build `<= 150ms`, Memory leak `= 0`)
