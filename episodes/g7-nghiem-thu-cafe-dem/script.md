---
slug: g7-nghiem-thu-cafe-dem
title: "Bài Test Nghiệm Thu GĐ7: Quán Cà Phê & Giấc Ngủ Đêm"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Kịch bản nghiệm thu GĐ3-GĐ7 cho Méo Cam 3D Studio"]
target_duration_sec: 70
bgm: bgm_storytelling_lantern
language: vi
description: "Kịch bản kiểm tra máy quay (beat/OTS 9:16), độ mượt 30/60fps, tương tác ghế/bàn/giường, chữ tiếng Việt/@impact và quy tắc @cast/@rule."
tags: [qa, g7, nghiem-thu, doi-song]
highlights:
  - { id: h1, from: L001, to: L008, title: "Tại quán cà phê: góc máy, ngồi ghế & quy tắc vai" }
  - { id: h2, from: L009, to: L014, title: "Về phòng ngủ: nằm giường, thức dậy & kết thúc" }
---

## @scene cafe_corner time=day
@bgm bgm_storytelling_lantern
@lighting warm_indoor intensity=1.1 temp=4200 direction=front
@cast host_meocam role=customer home=walk_cafe
@cast shipper role=owner home=counter_front may_not=sit
@rule role=owner forbid=sit

{#L001 mood=neutral speaker=host_meocam partner=shipper cam=establishing_wide framing=wide_shot visual=host act=walk_to(cafe_chair_1) pause=0.3} Sáng nay tôi ghé quán quen để thử một bí kíp quản lý thời gian cực đơn giản.
{#L002 mood=happy speaker=host_meocam partner=shipper cam=readable_action framing=medium_shot visual=host act=sit(cafe_chair_1)} Chỉ cần ngồi đúng chỗ, hít thở sâu và lên danh sách ba việc quan trọng nhất.
{#L003 mood=witty speaker=host_meocam partner=shipper cam=readable_action framing=medium_shot visual=host act=wave} Nhiều người cứ nghĩ bận rộn cả ngày mới là hiệu quả, nhưng sự thật hoàn toàn ngược lại.
{#L004 mood=surprised speaker=shipper partner=host_meocam cam=reaction framing=close_up visual=host act=nod} Thật hả? Chủ quán như tôi đứng quầy suốt sáng mà việc vẫn chất đống nè.
{#L005 mood=warm speaker=host_meocam partner=shipper cam=readable_action framing=two_shot visual=host act=point_at(bistro_tbl_1)} Vì ông làm nhiều việc nhỏ cùng lúc. Cứ đặt điện thoại xuống bàn và dồn sức từng việc một.
{#L006 mood=happy speaker=shipper partner=host_meocam cam=reaction framing=medium_close_up visual=host act=wave} Nghe hợp lý đấy! Để tôi thử áp dụng ngay cho ca sáng hôm nay xem sao.
{#L007 mood=neutral speaker=host_meocam partner=shipper cam=readable_action framing=medium_shot visual=host act=stand_up} Còn một bí quyết nữa rất nhiều người quên, đó là nghỉ ngơi đúng giờ vào buổi tối.
{#L008 mood=witty speaker=host_meocam cam=reveal_pullback framing=full_body visual=host act=walk_to(door_entry)} Bây giờ mình về phòng ngủ xem cách tắt báo thức bằng đầu óc tỉnh táo nhé.

## @scene bedroom_old time=night
@bgm bgm_storytelling_lantern
@lighting warm_indoor intensity=0.95 temp=3100 direction=front
@cast host_meocam role=customer home=walk_bed

{#L009 mood=neutral speaker=host_meocam cam=establishing_wide framing=wide_shot visual=host act=walk_to(wooden_bed) pause=0.3} Tối đến, việc đầu tiên không phải cầm điện thoại, mà là để đầu óc thực sự hạ nhiệt.
{#L010 mood=warm speaker=host_meocam cam=readable_action framing=medium_shot visual=host act=lie_down(wooden_bed)} Nằm thẳng trên giường, thả lỏng vai và nhắm mắt lại vài nhịp thở đều đặn.
{#L011 mood=neutral speaker=host_meocam cam=reaction framing=close_up visual=host act=close_eyes} Khi bạn không cố ép mình phải ngủ, giấc ngủ tự nhiên lại đến rất nhanh.
{#L012 mood=happy speaker=host_meocam cam=readable_action framing=medium_shot visual=host act=wake_up} Sáng hôm sau thức dậy, cảm giác nhẹ nhàng khác hẳn những hôm thức khuya lướt mạng.
{#L013 mood=warm speaker=host_meocam cam=readable_action framing=medium_shot visual=host act=stand_up} Thử giữ thói quen này trong đúng bảy ngày, bạn sẽ thấy năng lượng buổi sáng đổi khác rõ rệt.
{#L014 mood=happy speaker=host_meocam cam=reveal_pullback framing=full_body visual=host act=wave} Còn bạn thường làm gì để bắt đầu một ngày mới thật tỉnh táo? Hãy bình luận phía dưới và đăng ký Méo Cam Studio để nhận thông báo video mới nhất nhé!
