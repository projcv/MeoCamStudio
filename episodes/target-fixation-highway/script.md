---
slug: target-fixation-highway
title: "Bản Năng Khiến Bạn Đâm Xe — Hội Chứng Khóa Mục Tiêu (9:16 Capsule-Noodle)"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Kịch bản 9:16 phong cách Capsule-Noodle 3D minh họa hiện tượng tâm lý Target Fixation trên đại lộ cao tốc"]
target_duration_sec: 60
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L012, title: "Tại Sao Đường Thẳng Mà Xe Cứ Đâm Đúng Một Cái Cây?" }
---

## @scene endless_highway time=day
@lighting daylight
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.05 anim=idle interact=none state=grow
@fx3d dust_cloud at=plant_ancient_tree scale=1.0

{#L001 mood=happy speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot dolly=in visual=host action=stand act=plant(plant_ancient_tree) sfx=footsteps_wood} Có anh chàng trồng đúng một cái cây bên con đường thẳng tắp.

@clear_fx3d
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.15 anim=idle interact=none
@object vehicle_sedan_car x=0.0 z=1.6 scale=1.02 anim=move interact=none path=(0.0,3.4)>(0.25,0.9)>(1.30,-0.45) crash_at=0.72 state=crash_damage
@fx3d dust_cloud at=plant_ancient_tree scale=1.35
@fx3d debris_shockwave at=plant_ancient_tree scale=1.25

{#L002 mood=intense expression=shocked speaker=host_meocam partner=ong_giao cam=low_angle cam_shake=0.65 track=vehicle_sedan_car cam_target=vehicle_sedan_car visual=host action=shock_jump fx=impact_star sfx=door_creak} Cây vừa lớn, chiếc xe đầu tiên liền đâm thẳng vào gốc!

@clear_fx3d
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.15 anim=idle interact=none
@object vehicle_sedan_car x=1.15 z=-0.35 scale=1.02 anim=idle interact=none state=crash_damage
@fx3d smoke_plume at=vehicle_sedan_car scale=1.0

{#L003 mood=surprised speaker=host_meocam partner=ong_giao cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=point sfx=wind_night} Đường rộng thênh thang mà ai đi qua cũng lao trúng gốc cây ấy.

@clear_fx3d
@object prop_flip_counter x=-0.25 z=-0.45 scale=1.05 anim=activate interact=none state=flip_counter count=7..0
@object vehicle_taxi x=1.10 z=-0.40 scale=1.0 anim=idle interact=none state=crash_damage
@fx3d smoke_plume at=vehicle_taxi scale=0.95

{#L004 mood=witty speaker=ong_giao partner=host_meocam cam=insert cam_mode=macro cam_target=prop_flip_counter dolly=in visual=host action=point sfx=paper_rustle} Bảng an toàn vừa lên số bảy, taxi lao tới lật ngay về không!

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.35 z=-0.65 scale=1.15 anim=idle interact=none
@object prop_ladder x=0.55 z=-0.65 scale=1.0 anim=idle interact=none
@object prop_marquee_arrow x=1.20 z=-0.15 scale=1.05 anim=activate interact=none state=marquee_flash label="DUNG DAM VAO CAY"

{#L005 mood=warm speaker=shipper partner=ong_giao cam=establishing_wide framing=medium_shot pan=right visual=host action=stand act=climb(prop_ladder);hammer(prop_marquee_arrow) sfx=footsteps_wood} Thị trấn bèn đóng biển đèn nhấp nháy thật to: Đừng đâm vào cây!

@object vehicle_taxi x=0.85 z=-0.25 scale=1.0 anim=idle interact=none state=flip_crash
@object vehicle_sedan_car x=1.65 z=0.25 scale=1.0 anim=idle interact=none state=crash_damage
@fx3d debris_shockwave at=plant_ancient_tree scale=1.2
@fx3d smoke_plume at=vehicle_taxi scale=1.1

{#L006 mood=dramatic expression=dizzy speaker=ong_giao partner=shipper cam=low_angle cam_shake=0.72 track=vehicle_taxi visual=host action=shock_jump fx=impact_star sfx=door_creak} Trớ trêu thay, từ lúc gắn biển cảnh báo, tai nạn lại tăng gấp đôi!

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.15 anim=idle interact=none
@object prop_marquee_arrow x=1.38 z=-0.18 scale=1.05 anim=activate interact=none state=marquee_flash label="DUNG DAM VAO CAY"
@object vehicle_tow_truck x=-2.25 z=-0.55 scale=1.05 anim=idle interact=none
@object prop_lawn_chair x=-0.55 z=0.20 scale=1.0 anim=idle interact=sit_on actor=speaker
@fx3d cash_rain at=speaker scale=1.1

{#L007 mood=witty expression=cool_shades speaker=thuong_nhan partner=host_meocam cam=reaction framing=medium_shot dolly=in visual=host action=sit act=lounge(prop_lawn_chair);toss_items(prop_lawn_chair) sfx=paper_rustle} Chỉ có chủ xe cứu hộ là sướng, kéo ghế nằm cạnh cây đếm tiền mỏi tay.

@clear_objects
@clear_fx3d
@object plant_ancient_tree x=1.55 z=-0.65 scale=1.15 anim=idle interact=none
@object prop_speed_radar x=-1.15 z=-0.55 scale=1.02 anim=activate interact=none state=speed_radar count=15..15
@object vehicle_police_suv x=0.0 z=1.2 scale=1.05 anim=move interact=drive actor=speaker path=(0.0,2.2)>(0.35,0.5)>(1.25,-0.35) crash_at=0.78 state=speed_radar

{#L008 mood=surprised speaker=nguoi_linh partner=thuong_nhan cam=insert cam_mode=macro cam_target=prop_speed_radar dolly=in visual=host action=sit act=steer(vehicle_police_suv) sfx=wind_night} Cảnh sát trưởng chạy mười lăm cây số một giờ, chậm hơn chạy bộ, vẫn đâm trúng!

@clear_fx3d
@object plant_ancient_tree x=1.35 z=-0.55 scale=1.12 anim=idle interact=none state=chop_fall
@object tool_axe x=0.55 z=-0.20 scale=0.98 anim=idle interact=hold_in_hand actor=speaker
@object prop_lawn_chair x=-1.45 z=0.30 scale=1.0 anim=idle interact=none
@fx3d leaf_burst at=plant_ancient_tree scale=1.25
@fx3d debris_shockwave at=plant_ancient_tree scale=1.15

{#L009 mood=intense expression=angry_fire speaker=nguoi_linh partner=thuong_nhan cam=low_angle cam_shake=0.80 framing=medium_shot visual=host action=hold act=chop(tool_axe,plant_ancient_tree) fx=impact_star sfx=door_creak} Tức giận, ông vung rìu chặt phăng cái cây khiến tiệm cứu hộ phá sản ngay!

## @scene endless_highway time=dusk
@transition dissolve
@lighting cinematic
@object vehicle_police_suv x=0.0 z=1.4 scale=1.05 anim=move interact=drive actor=speaker path=(0.0,2.8)>(0.25,0.6)>(1.15,-0.40) crash_at=0.72 state=crash_damage
@fx3d dust_cloud at=vehicle_police_suv scale=1.25

{#L010 mood=dramatic expression=shocked speaker=nguoi_linh partner=host_meocam cam=readable_action dolly=out cam_shake=0.55 visual=host action=sit act=steer(vehicle_police_suv) sfx=footsteps_wood} Hôm sau đường trống trơn, ông lái xe qua và lại đâm trúng đúng gốc cụt!

## @scene endless_highway time=night
@transition dissolve
@lighting dramatic
@weather rain intensity=0.65 wind=0.35
@object plant_ancient_tree x=1.45 z=-1.35 scale=1.15 anim=idle interact=none
@object prop_marquee_arrow x=1.30 z=-0.95 scale=1.05 anim=activate interact=none state=marquee_flash label="DUNG DAM VAO CAY"
@object vehicle_sedan_car x=0.0 z=0.6 scale=1.05 anim=move interact=drive actor=speaker path=(0.0,1.6)>(0.15,0.1)>(0.55,-1.1) state=wipers_on

{#L011 mood=mysterious expression=target_lock speaker=host_meocam partner=nguoi_linh cam=ots cam_mode=pov mount=vehicle_sedan_car visual=host action=sit act=steer(vehicle_sedan_car) sfx=wind_night} Đó là hội chứng khóa mục tiêu: mắt nhìn chằm chằm vật cản, tay tự lái lao vào.

@weather clear
@lighting cinematic

{#L012 mood=happy speaker=host_meocam partner=nguoi_linh cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=wave sfx=wind_night} Muốn né nguy hiểm, hãy nhìn vào khoảng trống an toàn nơi bạn muốn đi tới!
