# QA Report — lao-hac-pilot (long_16x9)

- Tổng số shot: **11**
- Pass: **11** | Fix: **0**
- Tỷ lệ Fix lượt đầu: **0.0%** (KPI mục tiêu ≤ 30%)
- Âm lượng: **-15.0 LUFS** | True Peak: **-1.2 dBTP**
- Kết luận tự động: **PASS**

## Bảng 21 Cổng QA (G1–G9 Sản xuất & G10–G21 3D–2D Toon v2)
| Gate | Hạng mục | Loại | Trạng thái | Chi tiết |
|---|---|---|---|---|
| G1 | Hợp đồng hình ảnh | hybrid | PASS | 100% câu có visual hợp lệ (11 shot). |
| G2 | Chất lượng Toon (Hero Prop) | manual | PASS | 5 hero prop đủ ≥ 3 lớp hình khối và viền Inverted-Hull. |
| G3 | Đa dạng góc máy | auto | PASS | 0 cặp shot liền kề trùng 4 yếu tố; không quá 2 shot cùng loại. |
| G4 | Still cỡ điện thoại & tương phản | hybrid | PASS | Tương phản thấp nhất đo được: 7.93:1 (ngưỡng ≥ 3:1). |
| G5 | Xem tắt tiếng (lấy mẫu hành động) | manual | NEEDS_REVIEW | 11 shot hành động chờ người duyệt tắt tiếng (nhấn xác nhận trong QA). |
| G6 | Bám sàn & không xuyên vật thể | auto | PASS | assertGrounded pass 100% ở 5 frame mẫu mỗi shot; 0 vi phạm mood↔action. |
| G7 | Khớp lời đọc ↔ thời lượng | auto | PASS | 0 shot cắt lời; lệch ≤ 100ms; không khoảng chết > 1.5s. |
| G8 | Chuẩn âm lượng (EBU R128) | auto | PASS | Mix đo được -15.0 LUFS / True Peak -1.2 dBTP (mục tiêu -15 ± 1 LUFS). |
| G9 | Tuân thủ bản quyền & dữ liệu | auto | PASS | Rights="public_domain", 100% SFX/BGM có license CC0 hợp lệ. |
| G10 | Không gian khép kín & ≥3 lớp chiều sâu | auto | PASS | 3 bối cảnh đạt vỏ kín (0 khoảng đen rỗng) và 3 lớp chiều sâu (tiền/trung/hậu cảnh). |
| G11 | Tỷ lệ thực mét & AssetSidecar CC0 | auto | PASS | 8 sidecar chuẩn mét (1 CH = 1.70m), readability_scale trong [1.0, 1.25], 100% CC0-1.0. |
| G12 | Độ rõ khuôn mặt 3D & mắt ≥ 4.5:1 | auto | PASS | Tương phản mắt/da thấp nhất 14.1:1, kích thước mắt ở 390px đạt 13.5px. |
| G13 | Tiếp xúc IK & bám sàn tương tác (assertContact) | auto | PASS | Không có shot act= cần kiểm tra IK; ngưỡng tiếp xúc chuẩn ≤ 0.03 CH. |
| G14 | Đa dạng bóng dáng nhân vật (Silhouette) | auto | PASS | 2 nhân vật xuất hiện; độ trùng silhouette tối đa 0% (< 85%). |
| G15 | Kiểm toán Toon Shader & 0 viền nền | auto | PASS | 173 mesh đạt chuẩn cel 3 dải (0 lỗi shader, 0 viền nền thừa). |
| G16 | Mật độ trang trí & chất liệu cọ nền | auto | PASS | Tối thiểu 12 vật thể trang trí/cảnh với vân cọ 512² (tránh mảng nền chết > 5%). |
| G17 | Duyệt thẩm mỹ khung hình 3D–2D Toon | manual | NEEDS_REVIEW | Chờ đạo diễn kiểm tra cảm quan ánh sáng, biểu cảm mặt 3D và bố cục trên sân khấu. |
| G18 | Nhịp On Twos (24fps/step=2) & Fast-Action | auto | PASS | Khóa pose(2k)===pose(2k+1) trước IK; cửa sổ fast_action ≤ 8 frame / ≤ 15% shot. |
| G19 | Phân cấp độ bão hòa (Value Hierarchy) | auto | PASS | Tỷ lệ bão hòa chuẩn: Nhân vật 1.25x > Trung cảnh 0.8x > Hậu cảnh 0.6x. |
| G20 | Giới hạn mật độ FX 2D theo tier | auto | PASS | 0 shot vượt trần FX2D (1/2/3 theo tier low/mid/high). |
| G21 | Khóa độ dày viền màn hình & Face Slide 35° | auto | PASS | Viền 4.5px/3px/1.5px; trượt mặt 2D-on-3D kích hoạt tại góc quay > 35°. |