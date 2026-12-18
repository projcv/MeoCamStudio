# MÉO CAM 3D STUDIO — STYLE BIBLE

## 1. Hình khối & Tỷ lệ (tham chiếu Token)
- Đơn vị chuẩn: `TOKENS.H` (đường kính dọc đầu), đầu ellipsoid `TOKENS.head.scale`.
- Tông đầu chuẩn: `TOKENS.colors.head`; trạng thái giận/căng thẳng pha `TOKENS.colors.angry`.
- Viền Inverted-Hull: `TOKENS.colors.outline`, độ dày bù theo khoảng cách camera (`TOKENS.toon.outlineWidthRatio`, `outlineMinScale`, `outlineMaxScale`).
- Biến thể thân hình `LatheGeometry`: `standard`, `belly_chief`, `elder`, `woman_tuthan` lấy từ `TOKENS.body`.

## 2. Nhận diện Host Méo Cam
- Mũ len cam (`TOKENS.colors.hostBeanie`) có hai tai mèo đối xứng đặt trên đỉnh ellipsoid đầu.
- Khăn quàng cổ cam (`TOKENS.colors.hostScarf`) kèm vạt khăn rủ phía ngực phải.
- Áo tunic xanh đá (`TOKENS.colors.hostTunic`) viền vàng (`TOKENS.colors.hostTrim`) vẽ trên `CanvasTexture` 512² có cache.

## 3. Ánh sáng & Tương phản (Gate 4)
- Tối đa 2 đèn đổ bóng (`TOKENS.lighting.maxShadowCasters`); key light ấm đối lập Hemisphere fill lạnh + rim light tách silhouette.
- Tương phản giữa mặt (`TOKENS.colors.head`) và nền cảnh ≥ `TOKENS.shot.minContrastRatioHeadBg` (3.0:1).
