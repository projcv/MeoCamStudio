# ADR 001 — Chốt Quality Tier mặc định (`mid`) và Kiến trúc WebGL Tất Định

- **Bối cảnh:** Mục tiêu render ổn định trên GPU 4GB VRAM (GTX 1650) đồng thời cung cấp sân khấu xem trước 3D trực tiếp trong trình duyệt không giật lag.
- **Lựa chọn:** Chọn `qualityTier = "mid"` làm mặc định (bóng tiếp xúc blob shadow + viền Inverted-Hull bù khoảng cách camera), kèm chế độ `high` (shadow map 2048) và `low` (preview nhanh).
- **Lý do:** Giữ draw call thấp (dùng `InstancedMesh` + `CanvasTexture` 512² có cache), bảo vệ ngân sách khung hình ≥ 1,0 fps hiệu dụng và đồng nhất 100% giữa CLI pipeline và Web Studio.
- **Hệ quả:** Mọi vật lặp trong pack bắt buộc dùng `InstancedMesh`, mọi thành phần ánh sáng tuân thủ giới hạn ≤ 2 đèn đổ bóng trong `LightingRig3D`.
