---
slug: capsule-explainer-showcase
title: "Demo Capsule-Noodle 3D — Đa Chủ Đề: Tương Tác Đạo Cụ, Hạt 3D & Cao Tốc Drone"
pack: storytelling
rig_style: capsule_noodle
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản demo tổng quát 5 nhóm nâng cấp Capsule-Noodle 3D, mỏ neo đạo cụ, vòng đời vật thể, hạt vật lý 3D và đại lộ drone"]
target_duration_sec: 56
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L008, title: "Demo Capsule-Noodle 3D & Tương Tác Đa Chủ Đề" }
---

## @scene park_garden time=day
@lighting cinematic
@object plant_ancient_tree x=1.25 z=-0.35 scale=1.0 anim=idle interact=none state=grow
@fx3d dust_cloud at=plant_ancient_tree scale=1.0

{#L001 mood=happy speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot visual=host action=stand act=plant(plant_ancient_tree) sfx=footsteps_wood} Nhân vật thân trụ Capsule với tay chân ống mềm tự động cúi gieo hạt, kích hoạt bụi đất ba chiều và làm thân cây bật lớn ngay trong khung hình.

@object plant_ancient_tree x=1.25 z=-0.35 scale=1.0 anim=idle interact=none state=chop_fall
@object tool_axe x=0.55 z=-0.15 scale=0.95 anim=idle interact=hold_in_hand actor=speaker
@fx3d leaf_burst at=plant_ancient_tree scale=1.1

{#L002 mood=intense expression=angry_fire speaker=host_meocam partner=ong_giao cam=low_angle framing=medium_shot visual=host action=hold act=chop(tool_axe,plant_ancient_tree) sfx=door_creak} Khi chuyển sang biểu cảm mắt rực lửa, nhân vật vung rìu hai tay chặt đổ thân cây tạo mảnh gỗ bay và mưa lá ba chiều sống động.

@clear_fx3d
@object prop_lawn_chair x=-1.15 z=0.25 scale=1.0 anim=idle interact=sit_on actor=speaker
@fx3d cash_rain at=speaker scale=1.05

{#L003 mood=witty expression=cool_shades speaker=host_meocam partner=ong_giao cam=reaction framing=medium_shot visual=host action=sit act=lounge(prop_lawn_chair);toss_items(prop_lawn_chair) sfx=paper_rustle} Chỉ cần đổi sang kính râm ngầu và ghế xếp thư giãn, nhân vật ngả lưng tung mưa tiền ba chiều phục vụ hoàn hảo cho các chủ đề kinh tế và giải trí.

## @scene city_street_day time=day
@transition dissolve
@lighting daylight
@object prop_ladder x=-0.35 z=-0.75 scale=1.0 anim=idle interact=none
@object prop_marquee_arrow x=0.45 z=-0.95 scale=1.0 anim=activate interact=none state=marquee_flash label="UU DAI 90%"

{#L004 mood=warm speaker=ong_giao partner=host_meocam cam=readable_action framing=medium_shot visual=host action=stand act=climb(prop_ladder);hammer(prop_marquee_arrow) sfx=footsteps_wood} Chuyển sang bối cảnh phố thị, hệ thống mỏ neo tự động giúp tay chân bám chuẩn từng bậc thang để leo lên đóng biển hiệu đèn nhấp nháy.

## @scene endless_highway time=day
@transition dissolve
@lighting dramatic
@weather rain intensity=0.55 wind=0.35
@object vehicle_sedan_car x=0.0 z=0.4 scale=1.05 anim=move interact=drive actor=speaker path=(0.0,1.4)>(0.0,-0.4)>(0.0,-2.2) state=wipers_on

{#L005 mood=dramatic expression=target_lock speaker=host_meocam partner=ong_giao cam=ots cam_mode=pov mount=vehicle_sedan_car visual=host action=sit act=drive(vehicle_sedan_car);steer(vehicle_sedan_car) sfx=wind_night} Trên đại lộ cao tốc bất tận dưới cơn mưa ba chiều, góc nhìn sau kính lái kết hợp cần gạt nước và đôi mắt khóa mục tiêu tạo cảm giác nhập vai tức thì.

@weather clear
@object vehicle_police_suv x=-2.45 z=-1.15 scale=1.05 anim=idle interact=none state=speed_radar
@object prop_speed_radar x=2.25 z=-1.05 scale=1.0 anim=activate interact=none state=speed_radar count=58..118

{#L006 mood=surprised speaker=ong_giao partner=host_meocam cam=insert cam_mode=macro cam_target=prop_speed_radar visual=host action=point sfx=paper_rustle} Bảng radar tốc độ điện tử tự động nhảy số thời gian thực ngay bên cạnh xe cảnh sát nháy đèn xanh đỏ luân phiên.

## @scene endless_highway time=dusk
@transition dissolve
@lighting cinematic
@object vehicle_taxi x=-0.45 z=-0.35 scale=1.0 anim=idle interact=none state=crash_damage
@object vehicle_tow_truck x=2.45 z=-0.45 scale=1.05 anim=idle interact=none
@fx3d smoke_plume at=vehicle_taxi scale=1.1

{#L007 mood=intense speaker=host_meocam partner=ong_giao cam=low_angle cam_target=vehicle_taxi visual=host action=shock_jump fx=impact_star sfx=door_creak} Các trạng thái hư hại vật thể như nắp ca-pô móp méo, kính nứt và cột khói bốc lên phối hợp cùng xe cứu hộ giúp minh họa mọi tình huống thực tế.

{#L008 mood=happy speaker=host_meocam partner=ong_giao cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=wave sfx=wind_night} Kết thúc bằng cú máy bay drone kéo lùi lên cao bao quát toàn bộ đại lộ, sẵn sàng ứng dụng linh hoạt cho mọi chủ đề video sáng tạo.
