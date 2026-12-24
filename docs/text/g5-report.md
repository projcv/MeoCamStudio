# GĐ5 — Báo cáo Chữ, Biểu đồ & `@impact` (R13, R14, R15)

```
Giai đoạn: GĐ5 — Chữ, biểu đồ và hiệu ứng đập màn hình
Đã sửa gốc nào (R#): R13 (lõi dàn chữ `layoutText` đo thật, trả `TEXT_OVERFLOW`, không cắt `...`), R14 (nạp full weight 400–900 `Be Vietnam Pro` + `Plus Jakarta Sans` & helper `ensureStudioFontsReady()`), R15 (parser + validator + renderer `@impact`).
```

## 1. Thay đổi chính
- `index.html`: nạp `Be Vietnam Pro` (400–900), `Plus Jakarta Sans` (400–800), `Bricolage Grotesque` (600–800), `JetBrains Mono` (400–700).
- `studio-core/src/text/layoutText.ts`: `getSafeAreaRect`, `ensureStudioFontsReady`, `layoutText(text, box, style)` không cắt `...`, trả `TEXT_OVERFLOW`, kèm `parseImpactDirective` & `validateImpactCooldown`.
- `src/studio/impactText.ts`: renderer lớp overlay 2.5D/3D extruded cho `@impact` (`slam`, `punch`, `stack`, `shatter`, `number`), giữ dấu tiếng Việt và rung máy tắt dần.
- `docs/decisions/g5-impact-text-rendering.md`: ghi rõ lý do chọn Canvas2D extruded overlay thay vì `troika-three-text` / `opentype.js` trên `three@0.187.0`.

## 2. Test mới & kết quả
- `tests/text/g5-text-diagrams.test.ts`: fuzz chuỗi ngắn/dài/dấu tiếng Việt/số lớn trên `9x16` & `16x9`, kiểm tra `TEXT_OVERFLOW`, kiểm tra parse `@impact`, giới hạn ≤6 từ, style hợp lệ, và cooldown ≥8s.

## 3. Còn tồn tại / chưa kiểm được
- `src/studio/explainerDiagram.ts` (đang có chỉnh sửa local của chủ dự án) chưa bị ghi đè; việc chuyển toàn bộ tọa độ vẽ tay trong `explainerDiagram.ts` sang gọi `layoutText` nên thực hiện theo từng loại biểu đồ cùng review trực quan GĐ7.
