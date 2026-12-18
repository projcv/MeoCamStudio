# Danh mục đầy đủ 12 Slot (116 Option) & 24 Nguyên mẫu Nhân vật

Tất cả 116 option dưới đây khớp chính xác với ID trong `studio-core/src/character/spec/CharacterSpec.ts` và đều đã vượt qua `npm run char:audit` (`total=116, PASS=116, FAIL=0, DEAD=0`).

## 1. Thân hình — `bodyType` (10 kiểu)
`standard`, `belly_chief`, `elder`, `woman_tuthan`, `child`, `slim_tall`, `stocky_worker`, `soldier_broad`, `round_plump`, `hunched_porter`.

## 2. Dáng đầu — `headShape` (8 kiểu)
`round_cat`, `oval`, `wide_round`, `square_jaw`, `pear`, `inv_egg`, `long_face`, `baby_round`.

## 3. Kiểu mắt — `eyeStyle` (9 kiểu)
`big_round`, `small_dot`, `half_lid`, `sharp_slant`, `droopy`, `squint_arc`, `wide_ring`, `lash_soft`, `tiny_wide`.

## 4. Lông mày — `brow` (7 kiểu)
`thick_flat`, `arched`, `thin_arched`, `bushy_elder`, `slanted_down`, `slanted_up`, `none`.

## 5. Biểu cảm — `expression` (8 trạng thái)
`neutral`, `happy`, `sad`, `angry` (kèm sắc mặt tím nhẹ `#7b3fe4`), `surprised`, `scared` (kèm run deterministic), `smug`, `thinking`.

## 6. Khẩu hình nhép môi — `viseme` (9 khẩu hình)
`rest`, `MBP`, `AH`, `EH`, `IH`, `OH`, `UW`, `FV`, `LTH`.

## 7. Tóc & Mũ — `headwear` (20 kiểu)
- **Mũ truyền thống Việt Nam (5)**: `non_la`, `non_cut`, `khan_dong`, `khan_mo_qua`, `khan_van`, `mu_canh_chuon`.
- **Mũ hiện đại & nghề nghiệp (6)**: `wool_cap_cat`, `beanie`, `mu_coi`, `mu_phot`, `mu_noi`, `mu_bao_hiem`.
- **Kiểu tóc (8)**: `hair_short`, `hair_bun`, `hair_ponytail` (đuôi ngựa 3 đoạn có secondary anim), `hair_tradao`, `hair_slick`, `hair_bald_wisps`, `hair_curly`, `none`.

## 8. Trang phục — `outfit` (22 bộ)
- **Linh vật & Truyền thống Việt Nam (12)**: `vest_scarf_host`, `ao_ba_ba`, `ao_nau_song`, `ao_tu_than`, `ao_dai_nu`, `ao_the_khan`, `ao_gam_thuong_nhan`, `ao_bao_quan`, `giap_linh`, `ao_bong_ra_te`, `yem_vay_dup`, `ao_thay_do_dai_den`.
- **Hiện đại & Nghề nghiệp (10)**: `so_mi_quan_tay`, `ao_thun_jeans`, `hoodie`, `vest_com_le`, `blouse_bac_si`, `dong_phuc_hoc_sinh`, `tap_de_dau_bep`, `ao_mua`, `ao_khoac_shipper`, `ao_cuoc_ngu_dan`.

## 9. Giày dép — `footwear` (6 kiểu)
`bare`, `sandals`, `cloth_shoes`, `leather_shoes`, `boots_brown`, `sneakers`.

## 10. Dáng bàn tay — `hands` (6 kiểu)
`mitten`, `fist`, `open`, `point`, `pinch`, `grip_handle`.

## 11. Phụ kiện — `accessories` (16 món, hỗ trợ đeo nhiều món tương thích)
`glasses_round`, `glasses_square`, `beard_goat`, `beard_long_white`, `mustache`, `scarf_wool` (đuôi 3 đoạn), `scarf_red` (đuôi 3 đoạn), `bag_cloth`, `backpack`, `satchel`, `shoulder_pole_baskets` (quang gánh), `cane`, `fan`, `umbrella`, `book`, `lantern`.

## 12. 6 Tông da chuẩn G12 & 24 Nguyên mẫu (`CHARACTER_ARCHETYPES`)
- **6 Tông da (`SKIN_TONE_IDS`)**: `warm_white` (`#f8f7f2`), `cream` (`#f3e3cf`), `sand` (`#e9cfa6`), `tan` (`#c99a6b`), `brown` (`#9a6a43`), `deep` (`#6b4529`).
- **24 Nguyên mẫu (đều đã đạt C6 Best-View IoU ≤ 0.85, max = `0.8274`)**:
  1. `host_meocam` — Host Méo Cam
  2. `lao_hac` — Lão Hạc
  3. `ong_giao` — Ông Giáo
  4. `ba_lao` — Bà Lão
  5. `ly_truong` — Lý Trưởng
  6. `be_ti` — Bé Tí
  7. `thuong_nhan` — Thương Nhân
  8. `hoc_tro` — Học Trò
  9. `dan_lang` — Dân Làng (Nón lá)
  10. `nong_dan_nam_bo` — Nông Dân Nam Bộ
  11. `phu_nu_nong_thon` — Phụ Nữ Nông Thôn
  12. `quan_lai` — Quan Lại Triều Đình
  13. `nguoi_linh` — Người Lính
  14. `thay_do` — Thầy Đồ
  15. `ngu_dan` — Ngư Dân Miền Biển
  16. `co_giao` — Cô Giáo Áo Dài
  17. `nhan_vien_van_phong` — Nhân Viên Văn Phòng
  18. `sinh_vien` — Sinh Viên Năng Động
  19. `bac_si` — Bác Sĩ
  20. `dau_bep` — Đầu Bếp
  21. `shipper` — Tài Xế Shipper
  22. `ban_hang_rong` — Người Bán Hàng Rong
  23. `thanh_nien_do_thi` — Thanh Niên Đô Thị
  24. `be_gai` — Bé Gái Áo Dài
