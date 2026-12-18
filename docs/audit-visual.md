# Audit Hình Ảnh — V0 Baseline (`meocam-3d-studio`)

Tài liệu xác nhận 11 điểm chẩn đoán (mục A của `KE_HOACH_CANH_VA_NHAN_VAT_v2.md`) trực tiếp trên mã nguồn trước khi nâng cấp V1B–V8:

| # | Hiện trạng | Vị trí code trước nâng cấp | Trạng thái xác nhận |
|---|---|---|---|
| 1 | Khuôn mặt vẽ trên decal canvas phẳng, khó đọc ở góc nghiêng | `studio-core/src/engine/Actor3D.ts` (`faceCanvas`) | Đã xác nhận — nâng cấp lên Face System 3D + face slide cheat (V2) |
| 2 | Prop cầm tay đặt offset cố định trong `rightHandGroup`, chưa có grip/IK | `studio-core/src/engine/Actor3D.ts` (`setHoldingProp`) | Đã xác nhận — nâng cấp 2-bone IK + `anchors.ts` + `assertContact` (V3) |
| 3 | Tay/chân dùng `TubeGeometry` đều, chưa có khối bàn tay/giày | `studio-core/src/engine/Actor3D.ts` (`createLimbTube`) | Đã xác nhận — nâng cấp tay/chân taper + mitten hand 5 tư thế + giày đế phẳng (V2) |
| 4 | Phòng `old_study` chỉ có 2 tường phẳng hở mép lộ khoảng tối | `studio-core/src/packs/storytelling/environments.ts` | Đã xác nhận — dựng vỏ phòng khép kín `buildShell.ts` + 6 SceneSpec (V5–V6) |
| 5 | Nội thất đặt kích thước ước lượng thủ công | `environments.ts` | Đã xác nhận — chuẩn hóa mét thật qua `tokens/scale.ts` + `AssetSidecar` (V1, V4) |
| 6 | Blob shadow tròn tĩnh, chưa xoay/kéo giãn theo hướng sáng | `toonMaterials.ts` (`createBlobShadowMesh`) | Đã xác nhận — bóng xoay theo `key_dir` + đèn thực tế + AO giả (V5) |
| 7 | Cảnh thưa (~70–90 draw call so với ngân sách ≤ 400) | `environments.ts` | Đã xác nhận — Dressing Engine Poisson-disc + lớp tiền cảnh (V5) |
| 8 | Viền Inverted-Hull một màu đen tuyền, chưa bù squash & stretch | `toonMaterials.ts` (`createOutlineMaterial`) | Đã xác nhận — `engine/style/outline.ts` theo pixel màn hình + màu gốc tối đi + line boil (V1B) |
| 9 | Pose lấy mẫu mượt từng khung (chưa stepped twos) | `actions/index.ts` | Đã xác nhận — `quantizeFrame(f, 2)` trước IK & prop + cửa sổ `fast_action` (V1B) |
| 10 | Chưa phân cấp bão hòa nhân vật vs nền (`valueHierarchy`) | `palettes.ts` | Đã xác nhận — áp `STYLE.valueHierarchy` + texture cọ painterly + paper grain (V1B, V5) |
| 11 | Chưa có hiệu ứng 2D vẽ tay | Chưa tồn tại | Đã xác nhận — thêm `engine/fx2d/` (11 hiệu ứng thủ tục) + `fx=` (V1B) |
