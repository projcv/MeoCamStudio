# Audit Xưởng Nhân Vật 3D–2D (VW-T01)

Đối chiếu 6 chẩn đoán ở mục A của `KE_HOACH_SUA_XUONG_NHAN_VAT.md` trực tiếp với mã nguồn hiện tại của `meocam-3d-studio`:

| # | Chẩn đoán mục A | Trạng thái | Vị trí mã nguồn & Bằng chứng thực tế |
|---|---|---|---|
| 1 | Chỉ thấy một phần nhân vật, bị vật cảnh che, thiếu tự lấy khung theo bbox | **XÁC NHẬN** | `src/components/StudioViewport3D.tsx:287-339` gắn `old_study` (`dusk`) cho `mode === 'character'`, đặt camera cứng tại `dist = 3.25`, `y = 1.38`, `lookAt(0, 1.18, 0.35)`, `fov = 34`, hoàn toàn không tính `Box3` nhân vật, không có Studio Stage riêng và không xử lý che khuất (`occlusionFade`). |
| 2 | Kéo xoay / orbit bị xuyên vật dụng, tâm xoay sai | **XÁC NHẬN MỘT PHẦN** | Slider `turnaroundYawDeg` (`StudioViewport3D.tsx:314`) đã xoay nhân vật theo trục Y, nhưng thao tác kéo chuột orbit (`StudioViewport3D.tsx:332-338`) quay camera ở bán kính `3.25` không có kẹp va chạm trong khi nửa chiều rộng `old_study` chỉ là `3.24` world units (`5.4m × 1.2 / 2`), nên camera đi xuyên tường/rèm/tủ sách; tâm ngắm `y = 1.18` bị hardcode thay vì tâm bbox nhân vật. |
| 3 | Vân gỗ và họa tiết tường to bất thường | **XÁC NHẬN** | `studio-core/src/engine/scene/SceneBuilder.ts:154-157` đặt `floorTex.repeat.set(Math.round(W/2), Math.round(D/2))` (ván sàn rộng ~0.21m thay vì 0.12m) và `wallTex.repeat.set(Math.round(W/2.2), 1.5)` (giấy dán tường lặp ~1.8m/ô thay vì 0.5m/ô → họa tiết ô thoi phóng to gấp ~3.5 lần); `tokens/materials.ts` chưa có bảng `texelsPerMeter`. |
| 4 | Không gian cảnh `old_study` hẹp, tường gần camera chưa gắn thẻ ẩn, dressing thưa | **XÁC NHẬN** | `studio-core/src/content/scenes/presets.ts:15` khai báo `old_study.shell.size_m = [5.4, 2.8, 4.8]` (nhỏ hơn mục tiêu `6.0 × 3.0 × 5.0m`); tường trước `wall_front_backface` (`SceneBuilder.ts:218`) chưa gắn `userData.wall_4th = true`; `decor_count = [6, 10]` có thể dưới ngưỡng 10 vật trang trí. |
| 5 | Chấm tròn cam lơ lửng gây nhiễu trên tường ở xưởng | **XÁC NHẬN** | `studio-core/src/engine/scene/SceneBuilder.ts:878-895` dựng `moteGeo = new THREE.SphereGeometry(0.024, 5, 4)` với màu `palette.focalHighlight` (`#ff9f43`) và `opacity = 0.45`, scale tới `1.4x` (tạo chấm cam 8–14px ở 1080p) và vẫn bật `built.updateAtmosphere(frame)` trong `mode === 'character'` (`StudioViewport3D.tsx:296`). |
| 6 | Không có hệ đèn 3 điểm riêng (`characterLight`) ở Xưởng Nhân Vật | **XÁC NHẬN** | `StudioViewport3D.tsx:294` dùng trực tiếp ánh sáng `old_study` hoàng hôn (ánh sáng cam đậm, sương mù tối `#6d5762`) cho Xưởng Nhân Vật, không có hệ đèn studio trung tính 3 điểm để kiểm tra chính xác màu da, mắt 3D và biểu cảm. |

## Baseline trước khi sửa (9 nhân vật × 6 preset)
- Không tồn tại `studio` mode (0/9 nhân vật dùng Studio Stage; nền là `old_study` dusk + 42 hạt bụi cam).
- Không có 6 camera preset xưởng (`full`, `three_quarter`, `bust`, `face`, `hands`, `back`); tất cả dùng 1 góc nhìn cố định `dist = 3.25`, `fov = 34°`, `lookAt.y = 1.18`.
- Với `be_ti` (`0.78 CH`, cao `1.59` world units) và `ly_truong` (`1.04 CH`, cao `2.12` world units + mũ), camera cứng không đạt ngưỡng Gate G22 (`fullBodyFrac [0.70, 0.88]`, `faceHeadFrac >= 0.45`, `occlusion = 0%`).
- Kết quả baseline được lưu tại `studio-core/test/workshop/baseline/baseline-metrics.json`.
