# Quyết định kỹ thuật — Công nghệ render chữ 3D `@impact` (GĐ5 §5.3)

## Bối cảnh
Dự án đang dùng `three@0.187.0` và `vite@8.3.0`, ngôn ngữ chính là **tiếng Việt đầy đủ dấu** (`ă, â, đ, ê, ô, ơ, ư` kèm thanh điệu). Cần lớp chữ `@impact` có độ dày, viền, bóng đổ, không bị đồ vật 3D che, deterministic từng frame khi xuất FFmpeg.

## Phương án cân nhắc
1. **`troika-three-text` (SDF mesh trong Three.js)**: chất lượng zoom tốt, nhưng phụ thuộc phiên bản `three` cũ hơn, phải host thêm file `.ttf/.woff2` riêng cho worker SDF và có rủi ro dấu tiếng Việt ghép lệch khi chưa bundle font.
2. **`opentype.js` + `ExtrudeGeometry`**: dựng hình học thật, nhưng rất nặng khi render 30–60fps cho tiếng Việt có nhiều nét dấu tổ hợp và cần tải font binary riêng.
3. **Overlay 2.5D/3D Extruded Canvas (`src/studio/impactText.ts`) vẽ ở lớp composite cuối**:
   - Deterministic 100%, không bị object 3D che, chạy cùng đường preview & FFmpeg export.
   - Hỗ trợ dấu tiếng Việt gốc từ trình duyệt (`Be Vietnam Pro` / `Plus Jakarta Sans` weight `400..900`).
   - Có đủ các lớp độ sâu extrusion, viền dày, gradient, flash ≤ 1/cue (thấp hơn ngưỡng 3/s), rung máy tắt dần theo hàm mũ.
   - Đã dùng chung lõi `layoutText(text, box, style)` nên tự động bắt `TEXT_OVERFLOW`, không bao giờ cắt bằng `...`.

## Quyết định
Chọn **Phương án 3** (`src/studio/impactText.ts`) cho GĐ5 để đảm bảo ổn định với `three@0.187.0`, không phát sinh lỗi xung đột dependency (R17), và giữ 100% dấu tiếng Việt sắc nét. Nếu sau này cần xoay phối cảnh chữ 3D quanh vật thể thật, sẽ bổ sung plugin `opentype.js` sau khi kiểm chứng font local.
