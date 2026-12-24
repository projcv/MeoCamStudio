---
slug: bench-04-street-walk-vehicle
title: "Chuẩn 04 — Ngoài Đường: Đi Bộ & Lái Xe"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Bộ kịch bản chuẩn GĐ0 — Ngoài đường đi bộ và xe"]
target_duration_sec: 28
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L006, title: "Phố Đông & Cao Tốc" }
---

## @scene city_street_day time=day
@lighting daylight

{#L001 mood=happy speaker=host_meocam partner=ong_giao cam=establishing_wide framing=wide_shot visual=host action=walk act=walk_to(chair_spot) sfx=traffic_city} Đi nhanh thôi!

{#L002 mood=neutral speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot visual=host action=walk act=walk_to(center) sfx=traffic_city} Hôm nay trời nắng đẹp, gió thổi nhẹ dọc hai bên hàng cây ven đường nên mình cứ tản bộ thật chậm rãi ngắm phố phường buổi sáng một chút.

{#L003 mood=warm speaker=ong_giao partner=host_meocam cam=ots framing=two_shot visual=letter action=wave act=wave(host_meocam) sfx=crowd_chatter} Xe đón chúng ta đã tới đầu đại lộ rồi, mình ra cao tốc để kịp chuyến đi sáng nay nhé!

## @scene endless_highway time=day
@transition cut
@lighting daylight
@object vehicle_sedan_car x=0.0 z=1.4 scale=1.04 anim=move interact=drive actor=speaker path=(0.0,3.0)>(0.0,0.4)>(0.0,-1.8)

{#L004 mood=happy speaker=host_meocam partner=ong_giao cam=establishing_wide framing=medium_shot dolly=in visual=host action=sit act=steer(vehicle_sedan_car) sfx=traffic_city} Cầm lái chiếc sedan bon bon trên cao tốc thoáng đãng, tốc độ ổn định và tầm nhìn rộng mở.

@clear_objects
@object vehicle_sedan_car x=0.25 z=-0.20 scale=1.04 anim=idle interact=drive actor=speaker state=door_open

{#L005 mood=warm speaker=host_meocam partner=ong_giao cam=readable_action framing=medium_shot visual=host action=stand act=dismount(vehicle_sedan_car) sfx=door_creak} Tấp xe sát lề an toàn, mở rộng cánh cửa rồi bước chân xuống mặt đường hít thở khí trời.

{#L006 mood=happy speaker=host_meocam partner=ong_giao cam=reveal_pullback framing=wide_shot visual=host action=wave sfx=wind_night} Chuyến đi đường trường kết thúc gọn gàng, mọi cột mốc giao thông đều đi qua trọn vẹn!
