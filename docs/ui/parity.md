# Studio UI Feature Parity Matrix (§9.3)

| Old control / location | New home in redesigned UI | Status |
|---|---|---|
| Copy skill, SKILL.md, sample script, paste, restore | `#/script` → "Trợ lý viết" menu | Done |
| Script editor with line numbers & validation errors | `#/script` (left pane + clickable error list) | Done |
| Single-line voice test, auto assign, random assign | `#/voice` (line table + character voice panel) | Done |
| Action/camera override, safe area, lookDev, quality, snapshot, sound | `#/stage` → Inspector panel | Done |
| Scene asset layers, add/remove/drag/toggle | `#/stage` → Inspector tab "Lớp vật thể" | Done |
| Character workshop (undo/redo, JSON, sheet, diff) | `#/library` tab "Nhân vật" → `#/library/character/:id` | Done |
| Scene workshop (Shot, FreeLook, Dollhouse, PNG) | `#/library` tab "Bối cảnh" → `#/library/scene/:id` | Done |
| AI asset generation, import, collections, favourites | `#/library` tab "Vật thể" | Done |
| Project manager | Top bar → "Tập ▾" menu | Done |
| Package, release note, QA report, checklist | `#/publish` | Done |
| Single Video Render / Export action | `#/publish` → "Render video" (calls `/api/render/jobs`) | Done |
| Clear temporary data | Top bar → "⋯" → "Xoá dữ liệu tạm" (confirmation dialog listing data affected) | Done |
| Legacy UI fallback | `?ui=old` query parameter (kept until P8-2 approval) | Done |
