# ENGINE-WIDE UPGRADE: Tối ưu toàn diện Độ mượt Hình ảnh, Chống nhấp nháy & Đồng bộ Timeline (Studio 3D)

## NGUYÊN TẮC BẮT BUỘC
- Thực hiện nâng cấp **thuần ở tầng kiến trúc Engine** (Renderer, Lighting/Weather State Manager, Texture/Material Factory, Timeline/Exporter Sync, Animation Controller, Camera Framing).
- **TUYỆT ĐỐI KHÔNG** hardcode xử lý ngoại lệ cho bất kỳ `scene_id`, `char_id`, `asset_id` hay tên kịch bản cụ thể nào.
- Mọi thay đổi phải có hiệu lực tự động cho toàn bộ thư viện bối cảnh V3, nhân vật, vật thể 3D, đạo cụ hiện có và mọi asset được mở rộng trong tương lai.
- Trước khi chỉnh sửa, hãy quét kiến trúc thư mục `src/`, xác định các module lõi tương ứng với 6 hạng mục dưới đây rồi triển khai tuần tự.

---

## 1. Kiến trúc Trạng thái Cấp Cảnh (Chống nhấp nháy `@lighting` & `@weather` toàn hệ thống)
- **Tách biệt Scene State khỏi Line State:**
  - Chuyển vòng đời của `@lighting` và `@weather` về cấp độ **`@scene`** (Scene-scoped persistent state), độc lập hoàn toàn với việc chuyển đổi giữa các dòng thoại (`Lxxx`).
  - Lệnh `@lighting` / `@weather` chỉ chạy transition theo `duration` **đúng 1 lần** khi bắt đầu `@scene` mới hoặc khi xuất hiện lệnh `@lighting` / `@weather` tường minh mới ở giữa cảnh.
  - **CẤM** reset lại bầu trời (`skyColor`), sương mù (`fog`), cường độ đèn hay khởi động lại timer `duration` khi sang dòng thoại tiếp theo trong cùng một `@scene`.
- **Dọn sạch Particle thời tiết tuyệt đối:**
  - Khi thời tiết là `clear` hoặc `intensity <= 0.001`: đặt `visible = false`, dừng update buffer và clear toàn bộ instance particle của hệ thời tiết InstancedMesh để không bao giờ rò rỉ các hạt trắng/bụi rác trên khung hình ở bất kỳ cảnh nào.

## 2. Nâng cấp Chất lượng Render: Triệt tiêu Moiré, Răng cưa & Rung bóng đổ (Global Visual Stability)
- **Chuẩn hóa Texture Filtering trên toàn bộ Material/Texture Factory:**
  - Áp dụng một helper dùng chung cho **mọi texture procedural và texture nạp từ file** (sàn, gạch, tường, thảm, vải, đường phố, nội thất):
    - `texture.generateMipmaps = true`
    - `texture.minFilter = THREE.LinearMipmapLinearFilter`
    - `texture.magFilter = THREE.LinearFilter`
    - `texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8)`
    - Thiết lập đúng `texture.colorSpace = THREE.SRGBColorSpace` cho các map màu.
- **Khử răng cưa & Độ nét xuất khung hình:**
  - Đảm bảo `WebGLRenderer` bật `antialias: true`, đồng bộ đúng tỷ lệ pixel/supersampling khi render offscreen sang khung xuất video để các đường chéo mảnh (dây điện, mái nhà, khung cửa, sọc tường) không bị răng cưa rung hạt khi camera chuyển động chậm.
- **Ổn định Shadow Map (Chống Shadow Swimming):**
  - Sử dụng `THREE.PCFSoftShadowMap` với độ phân giải shadow map đủ mịn (ví dụ `2048x2048` hoặc cân bằng theo hiệu năng export).
  - Cố định frustum của DirectionalLight shadow camera theo **tâm bối cảnh (scene bounds)** thay vì để chạy bám theo vị trí camera, hoặc áp dụng **texel snapping** + cấu hình `shadow.bias` / `shadow.normalBias` chuẩn để bóng đổ trên mặt đất và tường không bao giờ rung cạnh khi máy quay di chuyển.

## 3. Đồng bộ Tuyệt đối Timeline (Zero-Lag Audio–Visual Sync) & Chuẩn hóa `@transition`
- **Kiến trúc Deterministic Frame Lookup (`t` duy nhất):**
  - Khi render từng frame video tại thời điểm `t`, toàn bộ 4 hệ thống — **Audio Track (TTS/SFX/BGM), Phụ đề Karaoke, Trạng thái Nhân vật/Diễn xuất, và Shot Camera** — phải đọc từ **cùng một bảng mốc thời gian (Unified Timeline Index)** đã chốt trước khi export.
  - Xóa triệt để độ trễ ~200–400ms giữa thời điểm giọng đọc/phụ đề dòng mới bắt đầu và thời điểm hình ảnh cắt shot/đổi người nói.
- **Tách bạch rành mạch `HARD_CUT` và `SMOOTH_GLIDE` trong CameraController:**
  - Khi đổi `## @scene` hoặc khi đổi `speaker` sang một góc máy đối lập (`HARD_CUT`): **snap tức thời** cả `camera.position`, `lookAtTarget`, `fov` và reset vận tốc bộ giảm chấn (`velocity = 0`) tại **đúng frame đầu tiên (`t_line_start`)** của dòng thoại mới, sau đó mới chạy chuyển động êm (`micro-dolly` / `drift`).
  - **CẤM** để SmoothDamp kéo trượt camera từ tọa độ nhân vật cũ sang nhân vật mới sau một cú cắt hình.
- **Thực thi đồng nhất mọi chế độ `@transition` (`cut | fade | wipe`):**
  - Kiểm tra và thống nhất bộ compositing chuyển cảnh tại ranh giới giữa hai `@scene` trong cả trình preview lẫn trình export MP4 (`mp4Exporter.ts` / `ffmpegService.ts`), đảm bảo `@transition fade` (cross-fade/fade-through mượt `0.35s–0.45s`) hoạt động ổn định 100% tương tự `@transition wipe`, không bị rơi về hard cut.

## 4. Làm mượt Chuyển động (Motion Fluidity) & Tăng Chiều sâu Điện ảnh (Visual Depth)
- **Pose Crossfade & Đường cong Ease-In-Out cho mọi chuyển động:**
  - Thay thế mọi phép chuyển tư thế tức thời giữa các `action=` và các bước trong `act=` bằng bộ trộn nội suy mượt (**pose crossfade `0.2s–0.3s`** dùng `easeInOutCubic`/`easeInOutSine`).
  - Chuẩn hóa vòng lặp hoạt ảnh (nhảy, đi bộ, gật đầu, vẫy tay) theo đường cong tốc độ tự nhiên (có gia tốc khi bật/dừng và độ nén nhẹ khi tiếp đất) để tránh cảm giác lặp cơ học cứng nhắc.
- **Secondary Idle Motion cho toàn bộ nhân vật & động vật trong khung hình:**
  - Khi ở trạng thái `idle` hoặc đang lắng nghe (`partner`, `extras`, thú cưng/động vật `@object`), luôn duy trì nhịp thở mềm, dịch chuyển đầu/ánh mắt tự nhiên về phía người đang nói (`gaze tracking`), và chớp mắt ngẫu nhiên — chấm dứt tình trạng đứng bất động như tượng.
- **Contact Shadow mềm cho mọi thực thể chạm sàn:**
  - Tự động gắn một vòng bóng tiếp xúc mềm (radial gradient contact shadow decal với `polygonOffset: true`, đặt sát sàn `y = 0.005` để chống z-fighting) bên dưới mọi nhân vật và động vật 3D có mặt trên sàn, giúp chủ thể bám chắc mặt đất và không bị cảm giác "dán nổi".
- **Cân bằng Màu sắc & Tách lớp Tiền cảnh – Hậu cảnh:**
  - Áp dụng `renderer.toneMapping = THREE.ACESFilmicToneMapping` kèm `toneMappingExposure` cân chỉnh giữ được sắc độ tươi sáng hoạt hình (không bị tối xỉn hay cháy sáng).
  - Thêm một **Rim Light dịu** (ánh sáng viền cường độ thấp gắn theo hướng camera/chủ thể) để tách rõ đường nét nhân vật khỏi nền tường ở cả cảnh sáng lẫn cảnh tối.

## 5. Quy tắc Bố cục & Vùng An toàn Hệ thống (Áp dụng chung cho mọi tỷ lệ 9:16 & 16:9)
- **Clean Single Framing (Chống lấp ló nửa mặt `partner`):**
  - Ở mọi shot cận đơn (`reaction`, `insert`) trong cảnh có từ 2 nhân vật trở lên, tự động tính góc lệch ngang `azimuth` vừa đủ để đẩy nhân vật không phải tiêu điểm ra ngoài hẳn mép khung hình (thay vì cắt 1/3 khuôn mặt ở rìa).
- **Clean OTS Clearance:**
  - Ở mọi shot `ots`, kiểm tra phép chiếu 2D (screen-space bounding box) của đầu nhân vật tiền cảnh so với đầu `speaker`; tự động nới lệch ngang/cao độ camera nếu đầu nhân vật tiền cảnh đè vào vùng mặt của `speaker`.
- **Subtitle Safe Zone Guard cho `@object` (khung `9:16`):**
  - Bổ sung kiểm tra/cảnh báo hoặc tự động đẩy nhẹ chiều sâu `z` an toàn cho các `@object` tương tác tự do (`interact=none` không khóa vị trí cứng) nếu phép chiếu của chúng chắn trực tiếp lên dải phụ đề dưới cùng (`bottom 18%` ở `9:16`) hoặc che chân `speaker` ở cự ly quá sát ống kính.

## 6. Bộ Kiểm thử Tự động Toàn Hệ thống (Generic Engine Regression Suite)
Viết một bộ test tự động (CLI script hoặc unit/integration test) chạy độc lập trên dữ liệu giả lập tổng quát (không phụ thuộc 1 kịch bản đơn lẻ) để kiểm chứng 5 bất biến kỹ thuật sau:
1. **Lighting Persistence Test:** Chạy mô phỏng 10 dòng thoại liên tiếp trong cùng 1 `@scene` (với mọi preset `@lighting` và `@weather`) → xác nhận `skyColor`, `fog`, cường độ đèn có `delta === 0` giữa các dòng thoại và `particleCount === 0` khi `@weather clear`.
2. **Texture Filtering Audit:** Quét toàn bộ scene builder trong `src/scene/specs/` → xác nhận 100% texture sàn/tường có `generateMipmaps === true`, `minFilter === LinearMipmapLinearFilter`, và `anisotropy >= 4`.
3. **Timeline Zero-Lag & Transition Test:** Kiểm tra bảng timestamp của một timeline đa cảnh mẫu → sai lệch giữa `audioStartMs`, `subtitleStartMs`, `cameraShotStartMs` bằng `0ms`; xác nhận mỗi `HARD_CUT` có vận tốc damping reset về `0` ở frame đầu; xác nhận cả `fade` và `wipe` đều tạo đủ số frame blend theo cấu hình.
4. **Shadow & Contact Shadow Audit:** Xác nhận shadow camera frustum giữ nguyên tọa độ khi camera chính di chuyển (`deltaFrustum === 0`), và 100% nhân vật/động vật spawn ra đều có contact shadow mesh hợp lệ.
5. **Framing Clearance Audit:** Chạy ma trận kiểm tra các góc `reaction`, `insert`, `ots` trên cả `9:16` và `16:9` → xác nhận không có shot nào để đầu nhân vật tiền cảnh che vùng mặt `speaker` hoặc cắt nửa mặt `partner` ở rìa khung.

Hãy thực hiện toàn bộ, chạy bộ test kiểm chứng tới khi đạt 100% PASS, sau đó tóm tắt danh sách các module lõi đã nâng cấp và thông số render mới.