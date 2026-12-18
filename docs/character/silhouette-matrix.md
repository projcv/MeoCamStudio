# 24 Archetypes Silhouette Matrix (Gate C6)

Threshold: `min(frontIoU, threeQuarterIoU, sideIoU) <= 0.85` (normalized height `2.8H`, 390px tall).

| # | Archetype ID | Name | Body | Head | Headwear | Outfit | Nearest Neighbor | Best-View IoU | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `host_meocam` | Host Méo Cam | `standard` | `round_cat` | `wool_cap_cat` | `vest_scarf_host` | `nguoi_linh` | **0.8112** | PASS |
| 2 | `lao_hac` | Lão Hạc | `elder` | `long_face` | `hair_bald_wisps` | `ao_bong_ra_te` | `ngu_dan` | **0.6591** | PASS |
| 3 | `ong_giao` | Ông Giáo | `slim_tall` | `inv_egg` | `khan_dong` | `ao_the_khan` | `nhan_vien_van_phong` | **0.7983** | PASS |
| 4 | `ba_lao` | Bà Lão | `woman_tuthan` | `wide_round` | `khan_mo_qua` | `yem_vay_dup` | `dan_lang` | **0.7487** | PASS |
| 5 | `ly_truong` | Lý Trưởng | `belly_chief` | `pear` | `khan_dong` | `ao_gam_thuong_nhan` | `thuong_nhan` | **0.7371** | PASS |
| 6 | `be_ti` | Bé Tí | `child` | `baby_round` | `hair_tradao` | `dong_phuc_hoc_sinh` | `be_gai` | **0.8285** | PASS |
| 7 | `thuong_nhan` | Thương Nhân | `round_plump` | `wide_round` | `mu_phot` | `ao_gam_thuong_nhan` | `dau_bep` | **0.8332** | PASS |
| 8 | `hoc_tro` | Học Trò | `standard` | `oval` | `hair_short` | `dong_phuc_hoc_sinh` | `host_meocam` | **0.7674** | PASS |
| 9 | `dan_lang` | Dân Làng (Nón lá) | `stocky_worker` | `wide_round` | `non_la` | `ao_nau_song` | `dau_bep` | **0.7753** | PASS |
| 10 | `nong_dan_nam_bo` | Nông Dân Nam Bộ | `standard` | `square_jaw` | `non_la` | `ao_ba_ba` | `host_meocam` | **0.7460** | PASS |
| 11 | `phu_nu_nong_thon` | Phụ Nữ Nông Thôn | `woman_tuthan` | `oval` | `khan_van` | `ao_tu_than` | `thanh_nien_do_thi` | **0.7274** | PASS |
| 12 | `quan_lai` | Quan Lại Triều Đình | `belly_chief` | `square_jaw` | `mu_canh_chuon` | `ao_bao_quan` | `dau_bep` | **0.7360** | PASS |
| 13 | `nguoi_linh` | Người Lính | `soldier_broad` | `square_jaw` | `mu_coi` | `giap_linh` | `host_meocam` | **0.8112** | PASS |
| 14 | `thay_do` | Thầy Đồ | `elder` | `long_face` | `khan_dong` | `ao_thay_do_dai_den` | `nong_dan_nam_bo` | **0.6664** | PASS |
| 15 | `ngu_dan` | Ngư Dân Miền Biển | `stocky_worker` | `square_jaw` | `hair_curly` | `ao_cuoc_ngu_dan` | `dan_lang` | **0.7486** | PASS |
| 16 | `co_giao` | Cô Giáo Áo Dài | `woman_tuthan` | `oval` | `hair_bun` | `ao_dai_nu` | `nong_dan_nam_bo` | **0.6711** | PASS |
| 17 | `nhan_vien_van_phong` | Nhân Viên Văn Phòng | `slim_tall` | `inv_egg` | `hair_slick` | `vest_com_le` | `ong_giao` | **0.7983** | PASS |
| 18 | `sinh_vien` | Sinh Viên Năng Động | `standard` | `oval` | `beanie` | `hoodie` | `host_meocam` | **0.8001** | PASS |
| 19 | `bac_si` | Bác Sĩ | `slim_tall` | `oval` | `hair_ponytail` | `blouse_bac_si` | `nhan_vien_van_phong` | **0.7385** | PASS |
| 20 | `dau_bep` | Đầu Bếp | `round_plump` | `wide_round` | `mu_noi` | `tap_de_dau_bep` | `thuong_nhan` | **0.8332** | PASS |
| 21 | `shipper` | Tài Xế Shipper | `soldier_broad` | `square_jaw` | `mu_bao_hiem` | `ao_khoac_shipper` | `host_meocam` | **0.7800** | PASS |
| 22 | `ban_hang_rong` | Người Bán Hàng Rong | `hunched_porter` | `long_face` | `non_cut` | `ao_nau_song` | `thay_do` | **0.6436** | PASS |
| 23 | `thanh_nien_do_thi` | Thanh Niên Đô Thị | `standard` | `inv_egg` | `hair_curly` | `ao_mua` | `phu_nu_nong_thon` | **0.7274** | PASS |
| 24 | `be_gai` | Bé Gái Áo Dài | `child` | `baby_round` | `hair_tradao` | `ao_dai_nu` | `be_ti` | **0.8285** | PASS |

- **Max Pairwise Best-View IoU:** `0.8332` (thuong_nhan vs dau_bep)
- **Violations (> 0.85):** `0`
