# MÉO CAM STUDIO — KẾ HOẠCH SỬA XƯỞNG NHÂN VẬT (CAMERA, KHUNG HÌNH, KHÔNG GIAN CẢNH)

> Hotfix cho tab **Nhân vật** ("Xưởng Nhân Vật 3D–2D"), mã giai đoạn **VW**. Áp dụng lên repo `meocam-3d-studio` đang chạy. **Không viết lại**, không đụng TTS/giọng đọc, không đổi bố cục các tab khác. Luật vận hành lấy từ mục 1 của `KE_HOACH_CANH_VA_NHAN_VAT_v2.md` (một task = một commit `VW-T<n>: <việc>`, tất định, không magic number, Zod, TypeScript strict, cập nhật `docs/PROGRESS.md`).

---

## A. CHẨN ĐOÁN (từ ảnh chụp: Bà Lão, biểu cảm happy, Xoay 20°)

| # | Quan sát | Nguyên nhân nhiều khả năng | Giải pháp |
|---|---|---|---|
| 1 | Chỉ thấy **nửa mặt** nhân vật ló sau mép bàn; thân, chân, mũ không thấy | Camera đặt **trong** cảnh `old_study`; bàn gỗ ở tiền cảnh chiếm gần nửa khung; không có logic tự lấy khung theo nhân vật; không xử lý vật che | Studio stage + auto-fit (VW-T02, T03) + occlusion fade (VW-T06) |
| 2 | Kéo "Xoay 20°" làm góc nhìn đi xuyên vật dụng | Tâm xoay không phải tâm nhân vật; camera không có va chạm | Slider Xoay = **xoay nhân vật** (turntable), camera giữ preset (VW-T03) |
| 3 | Vân gỗ trên bàn và họa tiết tường **to bất thường** (mảng lớn, ô thoi lớn) | Texture lặp theo UV mặc định của box, không theo mét (mật độ texel lệch) | UV theo mét + Gate G23 (VW-T07) |
| 4 | Không gian cảnh **hẹp**: tường và cột sát, sàn trống, ít vật, thấy khối tối bên phải | Vỏ phòng nhỏ, camera ở trong phòng, dressing thưa | Vỏ rộng hơn, tường thứ tư ẩn, dressing tối thiểu (VW-T07) |
| 5 | Nhiều **chấm tròn cam lơ lửng** trên tường, gây nhiễu | Hạt bụi/khí quyển quá to và sáng, hiện cả ở chế độ xưởng | Tắt khí quyển ở xưởng; ở cảnh thì giảm cỡ và độ sáng (VW-T02, T07) |
| 6 | Mặt nhân vật bị che và không có đèn riêng nên khó đánh giá biểu cảm | Dùng ánh sáng của cảnh, không có `characterLight` | Đèn 3 điểm của studio (VW-T02) |

> Đây là suy luận từ ảnh chụp. **VW-T01 phải đọc code và xác nhận hoặc bác bỏ từng dòng** trong `docs/audit-workshop.md`.

**Mục tiêu sau khi sửa:** mở tab Nhân vật là thấy **trọn người** (có lề), không vật nào che, đổi nhân vật hoặc phụ kiện thì khung tự căn lại; chế độ "Bối cảnh" vẫn còn để xem nhân vật trong cảnh nhưng vật che tự mờ đi.

---

## B. THIẾT KẾ

### B1. Hai chế độ nền
| Chế độ | Mô tả | Mặc định |
|---|---|---|
| `studio` | Sàn tròn + nền cong trung tính, đèn 3 điểm, bóng mềm dưới chân, không khí quyển | **Có** |
| `context` | Đặt nhân vật vào cảnh thật (`stage_marks`), vật che tự mờ, camera có va chạm | Nút bật |

Studio có thêm (bật/tắt): lưới sàn, **vạch cao 1,0 CH**, vật chuẩn bên cạnh (cửa 2,0 m, bàn 0,75 m theo `scale.ts`) để kiểm tỷ lệ, khung an toàn điện thoại 9:16.

### B2. Camera xưởng (`engine/creator/workshopCamera.ts`)
- **Pivot** = tâm bounding box của nhân vật đã dựng (gồm mũ, phụ kiện, đuôi).
- **Khoảng cách fit** = `max(h / (2·tan(fovV/2)), w / (2·tan(fovH/2))) × (1 + margin)`, tính theo **tỷ lệ khung thực của vùng viewport** và tính lại khi đổi kích thước panel.
- Ống kính tele (FOV 30°) để mặt ít méo; góc nhìn đổi theo preset, không đổi FOV.
- Kéo chuột = orbit trong giới hạn; cuộn = dolly có kẹp min/max theo bounding sphere; double-click = Fit; luôn nằm ngoài AABB của vật cảnh (chế độ context).
- Chuyển preset bằng nội suy **cố định số khung** (tất định, không dùng thời gian thực) để test được.

| Preset | Yaw | Pitch | Khung |
|---|---|---|---|
| `full` (toàn thân) | 0° | 8° | cả bbox |
| `three_quarter` | 35° | 8° | cả bbox |
| `bust` (nửa người) | 20° | 5° | từ ngực lên |
| `face` | 15° | 0° | đầu + cổ |
| `hands` | 25° | 15° | hai bàn tay và vật cầm |
| `back` | 180° | 8° | cả bbox |

### B3. Che khuất ở chế độ `context` (`engine/creator/occlusionFade.ts`)
- Mỗi khung bắn tia từ camera tới **9 điểm mẫu** trên nhân vật (đỉnh đầu, mặt, ngực, hông, 2 tay, 2 bàn chân). Mesh cảnh bị trúng được **làm mờ có dither** xuống `fadeOpacity` trong `fadeFrames` khung, rồi hiện lại khi hết che.
- Vật gắn thẻ `wall_4th` luôn ẩn; mọi cảnh phải khai thẻ này cho tường gần camera.
- Chỉ đổi uniform, không thêm draw call đáng kể; giữ ngân sách draw call ≤ 400.

### B4. Cảnh "đủ dùng hôm nay" (trước khi V5–V6 của kế hoạch chính làm đầy đủ)
- **Vỏ phòng rộng hơn:** mục tiêu tối thiểu **6,0 × 3,0 × 5,0 m** cho `old_study` (kiểm giá trị thật trong code ở VW-T01).
- **UV theo mét** (`tokens/materials.ts`, thêm `texelsPerMeter`): ván sàn rộng khoảng 0,12 m; giấy dán tường lặp mỗi 0,5 m; vân mặt bàn lặp mỗi 1,0 m.
- **Dressing tối thiểu** ở camera `wide`: 1 vật focal + 4 vật ngữ nghĩa + 10 vật trang trí (rèm, cửa sổ, kệ sách, thảm, đèn, sách, cốc…). Dùng Dressing Engine nếu đã có, chưa có thì danh sách khai trong SceneSpec.
- **Hạt bụi:** đường kính ≤ 1,5 px ở 1080 px, độ sáng ≤ 0,4; tắt hẳn ở xưởng.

### B5. UI (thêm, không đổi bố cục panel phải)
Thanh công cụ nổi trên viewport:

`[Studio | Bối cảnh]  [Toàn thân | 3/4 | Nửa người | Mặt | Tay | Lưng]  [Fit]  [Khung 390px]  [Lưới tỷ lệ]  [Màu nền]`

- Nhãn góc trên trái giữ nguyên (tên, biểu cảm, góc xoay).
- Đổi nguyên mẫu nhân vật → **tự Fit**. Đổi mũ, trang phục, phụ kiện → tự Fit nếu bbox đổi hơn 5%.
- Mặc định khi mở tab: `studio` + `full`.

### B6. Hằng số (`tokens/workshop.ts`)
```ts
export const WORKSHOP = {
  defaultMode: "studio",
  fit: { margin: 0.08, fullBodyFrac: [0.70, 0.88], faceHeadFrac: 0.45 },
  camera: { fovDeg: 30, pitchClampDeg: [-10, 35], transitionFrames: 8 },
  stage: { floorRadiusCH: 2.0, backdrop: "#2a2a33", shadow: "blob_soft" },
  occlusion: { fadeOpacity: 0.15, fadeFrames: 6, samplePoints: 9 },
  atmosphere: { workshopDust: false },
} as const;
```

---

## C. CỔNG KIỂM MỚI (cộng vào `char:check`)

| Gate | Loại | Kiểm tra | Ngưỡng Pass |
|---|---|---|---|
| G22 Khung xưởng | **Auto** | Với mỗi nhân vật × 6 preset × yaw {0, ±45, ±90, 180}: (a) bbox chiếu nằm trong khung với lề ≥ `fit.margin`; (b) tỷ lệ pixel nhân vật bị che bởi cảnh: `studio` = 0%, `context` ≤ 5% (đo bằng ID-pass hoặc lưới tia 32×32 trên silhouette); (c) `full`: chiều cao nhân vật/khung ∈ `fullBodyFrac`; `face`: đầu ≥ `faceHeadFrac` chiều cao khung | đạt cả 3 |
| G23 Mật độ texel | **Auto** | Mọi vật liệu thủ tục trong cảnh: texel/mét nằm trong `[min, max]` của `texelsPerMeter` (±25%) | 0 vi phạm |

Test đặt ở `studio-core/test/workshop/`; baseline hiện trạng được chụp ở VW-T01 để chứng minh trước fail, sau pass.

---

## D. LỘ TRÌNH VW

| Task | Việc | Nghiệm thu | Cỡ |
|---|---|---|---|
| **VW-T01** | `verify VW`; đọc code tab Nhân vật (component, camera, cách mount cảnh); viết `docs/audit-workshop.md` đối chiếu 6 dòng ở mục A; chụp baseline 9 nhân vật × 6 preset | audit có vị trí code; ảnh baseline trong `test/workshop/baseline/` | S |
| **VW-T02** | Studio stage: sàn tròn, nền cong, đèn 3 điểm theo `characterLight`, bóng blob, tắt khí quyển; `tokens/workshop.ts` | ảnh studio của 9 nhân vật; không còn chấm cam | M |
| **VW-T03** | `workshopCamera.ts`: bbox, fit, preset, clamp, chuyển tất định; slider Xoay = turntable | test fit: bbox trong lề với mọi preset | M |
| **VW-T04** | Thanh công cụ UI, tự Fit khi đổi nhân vật/bộ phận, khung 390px, lưới tỷ lệ | demo thao tác; mặc định `studio` + `full` | M |
| **VW-T05** | Gate G22 + test, nối vào `char:check` | `npm run char:check` xanh cho 9 nhân vật ở `studio` | M |
| **CP-VW1** | Trình bày contact sheet 9 nhân vật × (full, 3/4, mặt) ở Studio | chủ dự án duyệt | — |
| **VW-T06** | Chế độ `context`: `occlusionFade`, va chạm camera, thẻ `wall_4th`, đặt nhân vật tại `stage_marks` | G22(b) ≤ 5% trên `old_study` | L |
| **VW-T07** | Cảnh đủ dùng: vỏ rộng, UV theo mét, dressing tối thiểu, hạt bụi nhỏ; Gate G23 | `old_study` pass G11, G23; ≥ 15 vật nhìn thấy ở `wide` | L |
| **VW-T08** | Hồi quy: story shot không đổi (so golden hiện hành), `npm run perf` ≤ 400 draw call ở `context` | verify V0/V1B xanh | S |
| **CP-VW2** | Contact sheet `context` + ảnh `old_study` trước/sau | chủ dự án duyệt | — |

**Làm hôm nay (giải quyết ngay lỗi bị che):** VW-T01 → VW-T05, dừng ở CP-VW1. **Sau đó:** VW-T06 → VW-T08.

**Ranh giới:** không sửa TTS; không đổi tab Sân khấu, Kịch bản, QA, Đóng gói; render shot truyện phải giữ nguyên (VW-T08); mọi hằng số nằm trong tokens; cấm `Math.random()`/`Date.now()` trong code render.

---


