# Grammar — Cú pháp kịch bản Méo Cam 3D Studio (Auto-generated)

> Tệp này được sinh tự động bởi `npm run skill:build`. Không sửa tay.

## Quy trình viết kịch bản 4 bước
1. **Ý định:** chủ đề, khán giả, thời lượng, danh sách ràng buộc người dùng.
2. **Dàn cảnh:** chọn `## @scene <id>`, khai báo `@cast`, `@rule` (vai, vùng, cấm/bắt buộc).
3. **Bảng beat:** mục đích, lời thoại, hành động, cảm xúc, ý đồ máy.
4. **Kịch bản DSL:** chỉ nêu ý đồ (ai, làm gì, với vật nào); tọa độ/ghế/góc máy do engine giải.

## Lệnh cốt lõi
- `## @scene <scene_id> time=day|night|sunset`
- `@cast <actor_id> role=<vai> home=<vùng> may=<...> may_not=<...>`
- `@rule role=<vai> forbid=<verb|verb(target)> | require_zone=<vùng>`
- `@impact "CHỮ NGẮN" style=slam|punch|stack|shatter|number on="<từ khóa>" intensity=1..3`
- `{#L001 mood=... speaker=... partner=... cam=... framing=... visual=... act=<verb>(target)} Lời thoại.`
