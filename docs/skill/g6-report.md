# GĐ6 — Báo cáo Skill phân lớp & Trình biên dịch (R16)

```
Giai đoạn: GĐ6 — Skill cho AI và trình biên dịch kịch bản
Đã sửa gốc nào (R#): R16 (tách skill phân lớp sinh tự động từ registry `studio-core/src/` qua `npm run skill:build`, giữ `SKILL.md` có YAML frontmatter hợp lệ).
```

## 1. Tệp sinh tự động
- `scripts/build-skill.ts` + script `"skill:build"` trong `package.json`:
  - `.agents/skills/meocam-studio/grammar.md`
  - `.agents/skills/meocam-studio/directing.md`
  - `.agents/skills/meocam-studio/diagrams.md`
  - `.agents/skills/meocam-studio/interactions.md` (sinh trực tiếp từ `listRegisteredInteractions()`)
  - `.agents/skills/meocam-studio/scenes/README.md` (sinh trực tiếp từ `ALL_SCENE_SPECS_V3`)
- Giữ nguyên `.agents/skills/meocam-studio/SKILL.md` với YAML frontmatter hợp lệ (`name`, `description`).

## 2. Test mới
- `tests/skill/g6-skill-compiler.test.ts`: kiểm tra frontmatter hợp lệ của `SKILL.md`, đủ 5 file phân lớp và khớp trực tiếp với `listRegisteredInteractions()` + `ALL_SCENE_SPECS_V3`.

## 3. Còn tồn tại / chưa kiểm được
- Bộ đánh giá 20 prompt đầu vào đa dạng (5 đề kín) để đo tỷ lệ compile lần đầu ≥90% sẽ thực hiện ở vòng QA thực nghiệm cùng chủ dự án.
