# Tài liệu Tham chiếu Trang phục & Phụ kiện Truyền thống Việt Nam

Tài liệu mô tả cấu trúc hình khối cách điệu Hybrid 3D-2D Toon cho các trang phục và phụ kiện văn hóa Việt Nam trong `studio-core/src/character/`, đảm bảo nhận diện đúng đặc trưng dân tộc đồng thời tối ưu số lượng đa giác và đọc rõ ở khung hình dọc `390px`.

---

## 1. Trang phục Truyền thống (`buildOutfit.ts` + `textures.ts`)

### 1.1 Áo Tứ Thân + Yếm Đào (`ao_tu_than`) & Yếm Váy Đụp (`yem_vay_dup`)
- **Cấu trúc 3 lớp (`ao_tu_than`)**:
  1. Lớp áo ngoài xẻ 4 tà (`hemStyle: 'split_four'`), tà 4 đoạn có secondary animation.
  2. Lớp **yếm đào** (`collar: 'square_yem'`, họa tiết `tuthan_yem`) màu rực nổi bật ở ngực (`palette.accent`).
  3. **Dải thắt lưng lụa** (`hasSash: true`) buộc ngang eo.
- **Kết hợp tiêu chuẩn**: Thường đi cùng `khan_mo_qua` và `bare` hoặc `sandals`.

### 1.2 Áo Bà Ba (`ao_ba_ba`) & Áo Nâu Sòng (`ao_nau_song`)
- **Áo Bà Ba**: Cổ tròn (`collar: 'round'`), hàng khuy dọc chính giữa thân trước (`plain_buttons`), xẻ tà ngắn và quần ống rộng (`pants_wide`).
- **Áo Nâu Sòng & Áo Bông Rách (`ao_bong_ra_te`)**: Vải nâu sòng mộc mạc, có mảng vá (`patched_brown` / `ragged_patches`) và gấu rách cho nhân vật nông dân / Lão Hạc.

### 1.3 Áo Dài Nữ (`ao_dai_nu`)
- **Cấu trúc**: Cổ trụ cao (`collar: 'mandarin'`), họa tiết hoa văn 512×512 (`aodai_floral`), thân ôm theo profile cơ thể và **2 tà dài trước/sau** (`hemStyle: 'split_two'`) đung đưa nhịp nhàng khi đi bộ (`secondaryAnim.ts`).

### 1.4 Áo The Khăn Đóng (`ao_the_khan`), Áo Gấm Thương Nhân (`ao_gam_thuong_nhan`) & Áo Thầy Đồ (`ao_thay_do_dai_den`)
- **Áo The & Áo Thầy Đồ**: Dáng thụng đứng, tà dài trùm gối, tay áo rộng (`sleeves: 'wide'`) tạo đường nét đĩnh đạc cho nhân vật nho sĩ / ông giáo / thầy đồ.
- **Áo Gấm Thương Nhân**: Họa tiết gấm hình học (`brocade_diamond`) phối sắc vàng đồng / đỏ thẫm đặc trưng phú ông, thương nhân.

### 1.5 Áo Bào Quan (`ao_bao_quan`) & Giáp Lính (`giap_linh`)
- **Áo Bào Quan**: Áo thụng tay rộng (`wide`), họa tiết mây & bổ tử trước ngực (`mandarin_cloud`), đai ngọc ngang bụng — kết hợp cùng `mu_canh_chuon`.
- **Giáp Lính**: Thân giáp mảnh (`armor_plates`), vai vuông rộng (`soldier_broad`) và nón chóp/mũ lính.

---

## 2. Mũ & Khăn Truyền thống (`buildHeadwear.ts`)

| ID | Tên | Đặc điểm hình học 3D |
| :--- | :--- | :--- |
| `non_la` | Nón lá | Chóp nón rộng vành nghiêng nhẹ, các vòng nan ngang và dây quai lụa vòng xuống cằm. |
| `non_cut` | Nón cụt | Mũ lá chóp cụt gọn gàng của người lao động / lính. |
| `khan_dong` | Khăn đóng | Vành khăn xếp nhiều lớp đồng tâm có nếp chéo chữ Nhân (`人`) ngay giữa trán. |
| `khan_mo_qua` | Khăn mỏ quạ | Khăn vải tối phủ đỉnh đầu tạo góc mỏ nhọn giữa trán và 2 vạt khép xuống 2 bên má. |
| `khan_van` | Khăn vấn | Vòng khăn tròn bọc tóc quấn gọn quanh đầu. |
| `mu_canh_chuon` | Mũ cánh chuồn | Chóp mũ 2 tầng kèm **2 cánh chuồn ngang** vươn sang hai bên tai với viền mực rõ nét. |

---

## 3. Đạo cụ & Phụ kiện Truyền thống (`buildAccessories.ts`)
- **Quang gánh (`shoulder_pole_baskets`)**: Đòn gánh tre gác chính xác lên anchor vai (`shoulderR`), 2 dây quang rủ dọc treo 2 thúng mây đan ở trước và sau thân người — tuyệt đối không xuyên thân.
- **Quạt giấy (`fan`), Gậy tre (`cane`), Ô (`umbrella`), Sách (`book`), Đèn lồng (`lantern`)**: Gắn trực tiếp lên anchor tay (`hand.L` / `hand.R`), di chuyển đồng bộ theo cổ tay khi nhân vật thở, nói hoặc đi bộ.
- **Khăn quàng (`scarf_wool`, `scarf_red`)**: Gồm vòng khăn cổ và đuôi khăn 3 đoạn đung đưa theo gió & chuyển động đi bộ.
