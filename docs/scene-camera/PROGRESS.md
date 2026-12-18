# Tiến độ Tác vụ: Bối Cảnh & Máy Quay — Méo Cam Studio

| Task | Trạng thái | Lệnh nghiệm thu & Kết quả thực đo |
|---|---|---|
| Chuẩn chung (Mục 2) | **DONE** | Tạo `studio-core/src/world/coords.ts`, `studio-core/src/scene/scene.tokens.ts`, `studio-core/src/camera/camera.tokens.ts` (1 CH = 1.70m, `H`↔m lấy từ `CHARACTER_TOKENS`, mulberry32 RNG, zero magic numbers). |
| **B0 — Audit & test đỏ** | **DONE** | `npm run scene:audit`: đo 72 khung hình + 216 góc orbit (0–360° bước 10°); tái hiện **L1=true** (`old_study` maxPlane 100%, minClearance 0.025m), **L2=true** (`old_study` 19/36 góc void 8.44%, `corridor_night` 36/36 góc void 100%, `bedroom_old` 29/36 góc void 100%), **L3=true** (lỗ mở giả không có thế giới ngoài). Xuất `docs/scene-camera/scene-audit.md` + 6 contact sheet `product/scene/audit/*.png`. `vitest studio-core/test/scene/audit.test.ts` pass (4/4). |
| **K0 — Audit & test đỏ** | **DONE** | `npm run camera:audit`: đo 100 tổ hợp (6 cảnh × tất cả stage marks × 4 slot, mannequin `Actor3D` CH=1.70m); tái hiện **L1=true** (5/100 fail clearance/occlusion), **L5=true** (44/100 fail bám chủ thể / cắt mắt). Xuất `docs/scene-camera/camera-audit.md`. `vitest studio-core/test/camera/audit.test.ts` pass (3/3). |
| B1 — SceneSpec & thư viện lắp ghép | IN_PROGRESS | — |
| B2 — Vỏ nhà có độ dày & lỗ mở thật | PENDING | — |
| B3 — Thế giới ngoài vỏ | PENDING | — |
| B4 — Đặc trưng kiến trúc từng cảnh | PENDING | — |
| B5 — Set dressing Poisson-disc | PENDING | — |
| B6 — Ánh sáng theo thời điểm | PENDING | — |
| B7 — Volume camera & chế độ xem Studio | PENDING | — |
| B8 — Hoàn thiện 6 cảnh + gate B-G1..B-G9 | PENDING | — |
| K1 — Toán & tiện ích tọa độ | PENDING | — |
| K2 — Stage marks & neo chủ thể | PENDING | — |
| K3 — ShotSpec & solver lõi | PENDING | — |
| K4 — Validator khung hình | PENDING | — |
| K5 — Va chạm camera & fallback | PENDING | — |
| K6 — Thư viện chuyển động | PENDING | — |
| K7 — Logic chuyển cảnh & luật quay phim | PENDING | — |
| K8 — Thư viện preset & 4 slot UI (16:9 & 9:16) | PENDING | — |
| K9 — Tích hợp CameraRig3D / ShotRunner / Demo | PENDING | — |
| K10 — Gate K-G1..K-G12 & báo cáo cuối | PENDING | — |
