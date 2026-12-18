# Tiến độ Nâng cấp Xưởng Nhân Vật (C0 → C11)

| Phase | Trạng thái | Lệnh nghiệm thu & Kết quả thực đo |
|---|---|---|
| **C0 — Chẩn đoán & test đỏ** | **DONE** | `npm run char:audit` (31 checks: 21 OK, 6 WEAK, 4 DEAD + 3 pairwise dead duplicates); `vitest option-effect.test.ts` → **RED (5/7 failed)** xác nhận đúng lỗi `outfit.top`, `outfit.bottom`, `head.shape:oval_soft`, `hair_or_hat:braids/side_part`, `face.eyes:cat_sharp`. Đã ghi `docs/character/option-audit.md`. |
| C1 — Spec, registry, builder thuần | PENDING | — |
| C2 — 10 Dáng thân + tay/chân | PENDING | — |
| C3 — 8 Dáng đầu + mặt | PENDING | — |
| C4 — 20 Mũ & tóc | PENDING | — |
| C5 — 22 Trang phục nhiều lớp | PENDING | — |
| C6 — Tay, giày/dép, phụ kiện | PENDING | — |
| C7 — Hoạt hình thích ứng | PENDING | — |
| C8 — 6 Tông da & G12 | PENDING | — |
| C9 — 24 Nguyên mẫu & compat | PENDING | — |
| C10 — UI & Sheet PNG | PENDING | — |
| C11 — Hiệu năng, Dispose, Docs | PENDING | — |
