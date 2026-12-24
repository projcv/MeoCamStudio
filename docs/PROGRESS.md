# PROGRESS
- Milestone hiện tại: Kế hoạch Nâng cấp Toàn diện Méo Cam 3D Studio — **GĐ2 (Thế giới có trạng thái, hệ tương tác tổng quát & bối cảnh/đạo cụ GĐ2B) HOÀN THÀNH — CHỜ CHỦ DỰ ÁN DUYỆT TRƯỚC KHI VÀO GĐ3**
- Task đã xong gần nhất (GĐ2 + GĐ2B):
  - **R5 / R6 / R25**: Xây dựng nguồn sự thật duy nhất `studio-core/src/world/affordances.ts` trích xuất `AffordanceSlot` từ hình học thực trên toàn bộ 37 bối cảnh V3, nối `marks.ts` & `baselineMetrics.ts`, cấm đè chỗ (`SLOT_OCCUPIED`), hiệu chuẩn `Actor3D.ts` cho tiếp xúc mông–ghế `+0.020m` (`M_SIT_CONTACT` 16/16 PASS).
  - **R3 / R4 / R7**: Xây dựng `studio-core/src/world/worldTimeline.ts` có trạng thái liên tục xuyên shot (`compileWorldTimeline` → `evaluateWorldTimeline` thuần hàm O(log N)) nối chung cho `StageEngineHost.ts`, `compileTimeline.ts`/`evaluateFrame.ts` và `scripts/render-probe.ts`; gỡ đặt prop cứng `Y=0.72m` (`M_SPEAKER_CONTINUITY` 16/16 PASS, `M_PROP_SUPPORT` 16/16 PASS).
  - **R19 / R20**: Máy trạng thái tư thế `postureStateMachine.ts` (14 tư thế + tự chèn `seated_edge` giữa đứng↔nằm), nằm bám cao độ mặt nệm `0.000m` xuyên nệm (`M_LIE_BED_CONTACT` 16/16 PASS), xoay tư thế nằm, lưới chăn `blanketCoverGroup` gắn động khi phủ chăn, và trạng thái `eyesClosed` bền vững xuyên shot.
  - **R21 / R26 / R27 / R28 / R29**: Mở rộng 77 động từ chuẩn + `interactionRegistry.ts` khai báo đầy đủ + plugin mở rộng chỉ bằng dữ liệu (`registerPropAffordanceProfile`, `registerInteraction`), khoá vận tốc đi/chạy tự nhiên (`[0.85..1.85] m/s`, `[2.0..4.2] m/s`), hỗ trợ `@cast` & `@rule` (`forbid=verb` / `forbid=verb(target)`) với chẩn đoán cấu trúc không rơi thầm lặng.
  - Nghiệm thu đầy đủ trong `docs/world/g2-report.md` và `product/world/g2/render-probe-summary.json`: **16/16 PASS** mọi chỉ số GĐ2, `springVsDirectMaxDeltaM = 0.0000m`, **37/37 file test (230/230 test) PASS**.
- NEXT: **Dừng chờ chủ dự án phê duyệt kết quả GĐ2** để chuyển sang **GĐ3 (Đạo diễn máy quay điện ảnh, chống che khuất bằng ID-mask & Framing 9:16/16:9 — R8, R18, R22, R23, R24)**.
- Lệnh nghiệm thu vừa chạy: `npm run probe -- --out-dir product/world/g2 && npm test && npm run lint && npm run build`
- Lưu ý môi trường: Workspace chưa khởi tạo `.git` nên chưa thể tạo nhánh/commit riêng.
- Lịch sử milestone trước: GĐ1 (Tách kiến trúc, một nguồn sự thật — ĐÃ DUYỆT, `docs/architecture/g1-report.md`); GĐ0 (Nền đo & lưới an toàn — ĐÃ DUYỆT, `docs/baseline/g0-report.md`); VW (Sửa Xưởng Nhân Vật VW-T01 → VW-T08).

