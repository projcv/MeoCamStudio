# Quy trình Thêm Pack Nội Dung Mới (`ADD_A_PACK`)

Thứ tự ưu tiên mở rộng: **1. Kể chuyện (MVP xong)** → **2. Giải thích** → **3. Đời thường** → **4. Lịch sử** → **5. Văn học**.

## Bước 1 — Tạo khung Pack
```bash
npm run pack:new -- <pack-id>
```
Lệnh tạo `studio-core/src/packs/<pack-id>/manifest.json` ở trạng thái `draft`.

## Bước 2 — Hoàn thiện tiêu chuẩn MVP
- Tối thiểu **3 bối cảnh** (`environments`), mỗi bối cảnh có ≥ 3 lớp parallax và dùng `InstancedMesh` cho vật lặp.
- Tối thiểu **5 hero prop** (`hero_props`) có ≥ 3 lớp hình khối, khai báo `grip` rõ ràng (`hand_r | hand_l | both_hands | scene`).
- Tối thiểu **3 nhân vật nền** (`crowd`) và 1 preset ánh sáng trong `studio-core/src/tokens/palettes.ts`.
- Vượt **Gate 2** (chất lượng Toon) và **Gate 4** (3 ảnh tĩnh cỡ điện thoại ~390px).

## Bước 3 — Xác nhận & nâng trạng thái
Đổi `status: "mvp"` trong `manifest.json` và chạy:
```bash
npm run validate
npm test
```
