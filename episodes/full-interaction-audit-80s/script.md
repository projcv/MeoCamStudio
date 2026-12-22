---
slug: full-interaction-audit-80s
title: "Chuyến Phiêu Lưu Toàn Diện 85s — Kiểm Thử Góc Máy & Tương Tác 3D (9:16)"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Kịch bản kiểm thử kỹ thuật ~85 giây 18 cảnh: lái xe, mở cửa bước xuống, trồng cây, leo thang đóng biển, va chạm, chặt cây, nghỉ ghế, bắt tay, đưa thư, đập tay, quán trà đá và ném vật thể"]
target_duration_sec: 85
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L018, title: "Kiểm Thử Toàn Bộ Góc Máy & Tương Tác Capsule-Noodle 3D" }
---

## @scene endless_highway time=day
@lighting daylight
@object vehicle_sedan_car x=0.0 z=1.4 scale=1.04 anim=move interact=drive actor=speaker path=(0.0,3.2)>(0.0,0.4)>(0.0,-1.8)

{#L001 mood=happy speaker=host_meocam partner=ong_giao cam=establishing_wide framing=medium_shot dolly=in visual=host action=sit act=steer(vehicle_sedan_car) sfx=wind_night} Khởi hành trên đường cao tốc, xe sedan lao mượt qua góc toàn cảnh!

@weather rain intensity=0.55 wind=0.25
@object vehicle_sedan_car x=0.0 z=0.8 scale=1.04 anim=move interact=drive actor=speaker path=(0.0,1.8)>(0.1,0.2)>(0.25,-1.2) state=wipers_on

{#L002 mood=mysterious expression=target_lock speaker=host_meocam partner=ong_giao cam=ots cam_mode=pov mount=vehicle_sedan_car visual=host action=sit act=steer(vehicle_sedan_car) sfx=wind_night} Chuyển sang góc nhìn thứ nhất sau kính lái dưới cơn mưa rào.

@weather clear
@object vehicle_sedan_car x=0.0 z=0.4 scale=1.04 anim=move interact=drive actor=speaker path=(0.0,0.8)>(0.0,-0.2)

{#L003 mood=witty speaker=host_meocam partner=ong_giao cam=reaction cam_mode=interior mount=vehicle_sedan_car visual=host action=sit act=steer(vehicle_sedan_car) sfx=paper_rustle} Trong khoang lái cận cảnh, tài xế quyết định tấp xe vào lề.

@clear_objects
@object vehicle_sedan_car x=0.25 z=-0.20 scale=1.04 anim=idle interact=drive actor=speaker state=door_open

{#L004 mood=warm speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot visual=host action=stand act=dismount(vehicle_sedan_car) sfx=door_creak} Xe dừng hẳn, cửa lái mở rộng ra ngoài để anh bước xuống!

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.45 z=-0.60 scale=1.05 anim=idle interact=none state=grow
@fx3d dust_cloud at=plant_ancient_tree scale=1.0

{#L005 mood=happy speaker=host_meocam partner=ong_giao cam=low_angle framing=medium_shot dolly=in visual=host action=stand act=plant(plant_ancient_tree) sfx=footsteps_wood} Bước sát gốc đất, anh quỳ xuống vỗ đất trồng một cây xanh.

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.35 z=-0.65 scale=1.15 anim=idle interact=none
@object prop_ladder x=0.55 z=-0.65 scale=1.0 anim=idle interact=none
@object prop_marquee_arrow x=1.20 z=-0.15 scale=1.05 anim=activate interact=none state=marquee_flash label="CHU Y CAY XANH"

{#L006 mood=warm speaker=shipper partner=ong_giao cam=high_angle framing=medium_shot pan=right visual=host action=stand act=climb(prop_ladder);hammer(prop_marquee_arrow) sfx=footsteps_wood} Anh shipper trèo thang lên cao, cầm búa đóng biển đèn cảnh báo.

@clear_fx3d
@object prop_flip_counter x=-0.20 z=-0.45 scale=1.05 anim=activate interact=none state=flip_counter count=7..0

{#L007 mood=witty speaker=ong_giao partner=host_meocam cam=insert cam_mode=macro cam_target=prop_flip_counter dolly=in visual=host action=point sfx=paper_rustle} Cận macro bảng đếm an toàn vừa lên số bảy liền tụt về không!

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.15 anim=idle interact=none
@object vehicle_taxi x=0.0 z=1.5 scale=1.0 anim=move interact=none path=(0.0,3.2)>(0.25,0.8)>(1.25,-0.40) crash_at=0.72 state=crash_damage
@fx3d debris_shockwave at=plant_ancient_tree scale=1.25
@fx3d smoke_plume at=vehicle_taxi scale=1.1

{#L008 mood=dramatic expression=shocked speaker=ong_giao partner=shipper cam=readable_action cam_shake=0.72 track=vehicle_taxi cam_target=vehicle_taxi visual=host action=shock_jump fx=impact_star sfx=door_creak} Chiếc taxi đâm sầm vào gốc cây, khói bụi bay mù mịt!

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.35 z=-0.55 scale=1.12 anim=idle interact=none state=chop_fall
@object tool_axe x=0.55 z=-0.20 scale=0.98 anim=idle interact=hold_in_hand actor=speaker
@fx3d leaf_burst at=plant_ancient_tree scale=1.25
@fx3d debris_shockwave at=plant_ancient_tree scale=1.15

{#L009 mood=intense expression=angry_fire speaker=nguoi_linh partner=thuong_nhan cam=low_angle cam_shake=0.80 framing=medium_shot visual=host action=hold act=chop(tool_axe,plant_ancient_tree) fx=impact_star sfx=door_creak} Tức giận, bác bảo vệ bước sát vung rìu chặt đổ phăng cái cây!

@clear_objects
@clear_fx3d
@object prop_lawn_chair x=-0.45 z=0.15 scale=1.0 anim=idle interact=sit_on actor=speaker
@object vehicle_tow_truck x=-2.25 z=-0.55 scale=1.05 anim=idle interact=none
@fx3d cash_rain at=speaker scale=1.15

{#L010 mood=witty expression=cool_shades speaker=thuong_nhan partner=host_meocam cam=reaction framing=medium_shot dolly=in visual=host action=sit act=lounge(prop_lawn_chair);toss_items(prop_lawn_chair) sfx=paper_rustle} Ông chủ xe cứu hộ ngả ghế đeo kính râm tung tiền cực ngầu.

## @scene city_street_day time=day
@transition dissolve
@lighting daylight
@clear_objects
@clear_fx3d

{#L011 mood=happy speaker=host_meocam partner=ong_giao cam=readable_action framing=two_shot visual=host action=stand act=shake_hand(partner) sfx=footsteps_wood} Vào phố lớn, hai người bạn bước lại bắt tay đúng cự ly.

{#L012 mood=warm speaker=host_meocam partner=ong_giao cam=ots framing=two_shot visual=letter action=hold act=hand_over(letter) sfx=paper_rustle} Góc qua vai ghi lại cảnh trao tận tay bức thư quan trọng.

{#L013 mood=happy speaker=host_meocam partner=shipper cam=readable_action framing=two_shot visual=host action=stand act=high_five(partner) sfx=paper_rustle} Xong việc, hai anh em bước sát đập tay ăn mừng phấn khích!

## @scene tra_da_via_he time=day
@transition wipe
@lighting daylight
@clear_objects
@clear_fx3d

{#L014 mood=happy speaker=host_meocam partner=ong_giao cam=establishing_wide framing=wide_shot pan=left visual=host action=wave sfx=wind_night} Chiều mát ghé quán Trà Đá Méo Cam rộn ràng bàn ghế vỉa hè.

{#L015 mood=warm speaker=host_meocam partner=ong_giao cam=readable_action framing=two_shot visual=tea_cup action=stand act=walk_to(stall_front);pick_up(tea_cup);drink(tea_cup);put_down(tea_cup) sfx=footsteps_wood} Bước tới quầy cầm ly trà đá nhấp một ngụm rồi đặt xuống.

{#L016 mood=witty speaker=ong_giao partner=shipper cam=reaction framing=medium_close_up visual=host action=laugh_bounce act=wave(partner) sfx=paper_rustle} Chém gió ngoài quán trà đá, tiếng cười giòn tan vang cả góc phố!

## @scene village_yard time=dusk
@transition dissolve
@lighting sunset
@clear_objects
@clear_fx3d

{#L017 mood=happy speaker=host_meocam partner=ong_giao cam=orbit framing=medium_shot visual=tea_cup action=stand act=throw(tea_cup,partner) sfx=wind_night} Sang sân làng hoàng hôn, máy quay vòng bắt trọn cú ném vật thể.

{#L018 mood=warm speaker=host_meocam partner=ong_giao cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=stand act=hug(partner) sfx=wind_night} Kết hành trình bằng cái ôm ấm áp khi máy bay rút toàn cảnh!
