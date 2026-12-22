---
slug: spike-style-showcase
title: "Demo Điện Ảnh Toàn Diện — Khoang Xe, POV, Macro, Biển Đếm & Montage"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản demo tổng hợp 6 trụ cột nâng cấp toàn diện theo chuẩn video 3D explainer hiện đại"]
target_duration_sec: 54
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L008, title: "Demo Toàn Diện 6 Trụ Cột Điện Ảnh 3D" }
---

## @scene market_edge time=day
@lighting cinematic
@object vehicle_sedan_car x=-1.4 z=-0.2 scale=1.05 anim=move interact=drive actor=speaker path=(-2.2,-0.2)>(0.0,-0.2)>(1.6,-0.2) brake_at=0.72 state=spike_on
@object prop_traffic_light x=1.9 z=-0.9 scale=0.95 anim=activate interact=none state=traffic_cycle
@object prop_diegetic_sign x=-1.8 z=-1.1 scale=0.95 anim=idle interact=none label="CHU Y GAI NHON"

{#L001 mood=dramatic speaker=host_meocam partner=ong_giao cam=readable_action cam_mode=interior mount=vehicle_sedan_car beats=0.0:establishing_wide|0.42:reaction:interior|0.76:insert:macro:vehicle_sedan_car visual=host action=sit act=buckle(vehicle_sedan_car);steer(vehicle_sedan_car) sfx=wind_night} Hãy tưởng tượng chiếc vô-lăng trước mặt có gắn mũi gai thép, góc máy gắn chặt trong khoang lái rỗng theo từng nhịp cắt nhanh qua vô-lăng và đèn tín hiệu.
{#L002 mood=surprised speaker=host_meocam partner=ong_giao cam=insert cam_mode=macro cam_target=vehicle_sedan_car visual=host action=hold act=operate(vehicle_sedan_car) sfx=door_creak} Góc máy macro tiến sát vào trục bánh xe và bảng điều khiển để làm nổi bật từng chi tiết cơ khí chính xác.

## @scene village_yard time=dusk
@transition dissolve
@lighting dramatic
@object prop_flip_counter x=0.0 z=-0.4 scale=1.05 anim=activate interact=none state=flip_counter count=0..30 label="NGAY KHONG VA CHAM"
@object vehicle_taxi x=-1.9 z=0.45 scale=1.0 anim=move interact=none path=(-2.1,0.45)>(0.25,0.45)>(1.5,0.45) crash_at=0.78 state=airbag_inflate
@object prop_ammo_crate x=0.45 z=0.45 scale=0.8 anim=idle interact=none

{#L003 mood=witty speaker=ong_giao partner=host_meocam cam=reaction cam_mode=macro cam_target=prop_flip_counter visual=host action=point sfx=paper_rustle} Chuyển cảnh mờ chồng kiểu montage sang bảng đếm cơ học tự lật số từ không lên ba mươi ngày không va chạm.
{#L004 mood=intense speaker=host_meocam partner=ong_giao cam=low_angle track=vehicle_taxi cam_target=vehicle_taxi visual=host action=shock_jump fx=impact_star sfx=footsteps_wood} Một chiếc xe khác lao tới đâm thẳng vào thùng gỗ làm bật túi khí và văng đạo cụ kèm rung chấn động máy quay.

## @scene old_study time=night
@transition dissolve
@lighting warm_indoor
@object prop_window_blinds x=0.95 z=-0.85 scale=1.0 anim=open interact=walk_and_interact actor=speaker state=blinds_open
@object prop_phone_display x=-0.25 z=0.55 scale=0.95 anim=activate interact=hold_in_hand actor=partner state=phone_notify screen="Kev: Ban on khong?|Kev: Tra loi ngay di!|Kev: Alo??"

{#L005 mood=mysterious speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot visual=host action=stand act=pull_cord(prop_window_blinds) sfx=door_creak} Đêm xuống trong gian phòng ấm, Méo Cam kéo dây mở rèm sáo cửa sổ nhìn ra ngoài phố vắng.
{#L006 mood=surprised speaker=ong_giao partner=host_meocam cam=insert cam_mode=pov cam_target=prop_phone_display visual=host action=check_phone sfx=paper_rustle} Góc nhìn thứ nhất trực diện vào màn hình điện thoại 3D khi từng dòng tin nhắn cảnh báo lần lượt hiện lên.
{#L007 mood=happy speaker=host_meocam partner=ong_giao cam=ots framing=two_shot visual=tea_cup action=hold act=inspect(tea_cup) sfx=cricket_evening} Từ khoang xe rỗng, góc máy macro, POV điện thoại cho đến vật lý va chạm và bảng đếm 3D đều vận hành đồng bộ trong một hệ thống chung.
{#L008 mood=warm speaker=ong_giao partner=host_meocam cam=reveal_pullback framing=wide_shot dolly=crane_up visual=host action=wave sfx=wind_night} Dù kể chuyện đời thường, khoa học giải thích hay hành động kịch tính, toàn bộ đạo cụ và góc máy đều sẵn sàng chuyển cảnh mượt mà.
