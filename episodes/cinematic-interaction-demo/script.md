---
slug: cinematic-interaction-demo
title: "Demo Góc Máy & Tương Tác Vật Lý (Universal Cinematography Showcase)"
pack: storytelling
formats: [long_16x9, short_9x16]
rights: original
sources: ["Kịch bản demo chuẩn hóa góc máy quay & tương tác nhân vật - đạo cụ - bối cảnh"]
target_duration_sec: 48
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L007, title: "Demo Góc Máy & Tương Tác Vật Lý" }
---

## @scene village_yard time=dusk
@lighting dramatic
@object env_campfire x=0 z=-0.4 scale=0.95 anim=fire_burn interact=none
@object prop_soccer_ball x=-0.15 z=0.35 scale=0.85 anim=idle interact=none
@object prop_ammo_crate x=-1.1 z=-0.5 scale=0.85 anim=idle interact=none
@object furn_wooden_chair x=1.35 z=0.2 scale=0.95 rot=-35 anim=idle interact=sit_on actor=partner

{#L001 mood=dramatic speaker=host_meocam partner=ong_giao extras=lao_hac,hoc_tro extras_action=sit cam=establishing_wide framing=wide_shot dolly=crane_up visual=host action=point look_at=env_campfire sfx=wind_night} Chiều tà buông xuống sân rộng, máy quay nâng cần cẩu mở rộng toàn cảnh nhóm nhân vật ngồi quây quần quanh ánh lửa bập bùng.
{#L002 mood=surprised speaker=host_meocam partner=ong_giao extras=lao_hac,hoc_tro extras_action=look_at cam=low_angle track=prop_soccer_ball cam_target=prop_soccer_ball visual=host action=crouch act=roll(prop_soccer_ball,partner) sfx=footsteps_wood} Bất ngờ một quả bóng lăn sát mặt đất thẳng về phía người đối diện, góc máy thấp bám sát nhịp lăn trong khi ánh mắt mọi người đồng loạt dõi theo.
{#L003 mood=witty speaker=ong_giao partner=host_meocam cam=reaction framing=close_up expression=confused visual=host action=hold act=pick_up(prop_soccer_ball);inspect(prop_soccer_ball) sfx=paper_rustle} Ông Giáo cúi thấp người nhặt vật thể lên, nâng bằng cả hai tay rồi xoay nghiêng quan sát đầy tò mò ở góc cận cảnh sắc nét.
{#L004 mood=happy speaker=ong_giao partner=host_meocam cam=readable_action framing=two_shot visual=tea_cup action=throw act=throw(tea_cup,partner) sfx=wind_night} Chuyển sang khung hai người góc ba phần tư tự nhiên, chiếc chén nhỏ được tung qua đường parabol chuẩn xác để người bên kia đón bắt bằng cả hai tay.
{#L005 mood=scared speaker=host_meocam partner=ong_giao cam=ots expression=scared visual=host action=crouch act=hide_behind(prop_ammo_crate);peek(partner) fx=sweat_drop sfx=footsteps_wood} Ngay lập tức Méo Cam lách nhanh ra sau thùng gỗ né tránh, rồi khẽ nhô đầu ló mặt quan sát tình hình từ góc máy qua vai đầy kịch tính.

## @scene market_edge time=day
@transition fade
@lighting cinematic
@object prop_ammo_crate x=0.55 z=0.35 scale=0.85 anim=idle interact=none
@object prop_treasure_chest x=-1.15 z=-0.4 scale=0.85 anim=idle interact=none

{#L006 mood=intense speaker=host_meocam partner=ly_truong cam=low_angle framing=medium_shot visual=bamboo_pipe action=hold act=strike(bamboo_pipe,prop_ammo_crate) sfx=door_creak} Sang góc chợ buổi sớm, cú vung mạnh từ trên cao giáng xuống thùng gỗ tạo lực chấn động rung máy quay đồng bộ chính xác từng khung hình.
{#L007 mood=witty speaker=ly_truong partner=host_meocam cam=reveal_pullback framing=full_body dolly=crane_down visual=host action=dizzy act=fall_over sfx=cricket_evening} Lý Trưởng mất đà ngã bật ngửa ra sàn với bụi đất tung lên, khép lại màn trình diễn góc máy và tương tác vật lý hoàn chỉnh cho mọi thể loại.
