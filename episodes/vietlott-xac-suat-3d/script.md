---
slug: vietlott-xac-suat-3d
title: "Xác Suất Trúng Vietlott Thực Sự Khó Tới Mức Nào? (Biểu Đồ 3D Quay Số)"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Toán xác suất tổ hợp C(45,6) = 8.145.060 (Mega 6/45) và C(55,6) = 28.989.675 (Power 6/55 Jackpot 1)"]
target_duration_sec: 65
bgm: bgm_storytelling_lantern
language: vi
highlights:
  - { id: h1, from: L001, to: L013, title: "1 / 28.989.675 — Sét Đánh Còn Dễ Hơn Trúng Vietlott 58 Lần!" }
---

## @scene tra_da_via_he time=day
@lighting daylight

{#L001 mood=happy speaker=host_meocam partner=ong_giao cam=establishing_wide framing=two_shot dolly=in visual=letter action=wave sfx=crowd_chatter} Hôm nay tôi vừa mua tờ Vietlott, tối nay trúng độc đắc là nghỉ làm luôn!

@diagram stat style=slot title="Xác suất Mega 6/45" value="1 / 8.145.060" subtitle="Tổ hợp chọn 6 số trong 45 số" pos=top accent=#f59e0b

{#L002 mood=witty speaker=ong_giao partner=host_meocam cam=readable_action framing=medium_shot dolly=in visual=host action=point look_at=diagram fx=sparkle sfx=paper_rustle} Khoan đã! Với Mega sáu trên bốn lăm, xác suất trúng là một phần tám triệu một trăm bốn lăm nghìn!

@diagram stat style=slot title="Jackpot 1 Power 6/55" value="1 / 28.989.675" subtitle="Gần 29 triệu vé mới có 1 vé trúng" pos=top accent=#ef4444

{#L003 mood=dramatic expression=surprised speaker=ong_giao partner=host_meocam cam=low_angle framing=medium_shot dolly=in visual=host action=point look_at=diagram fx=exclaim sfx=door_creak} Còn Power sáu trên năm lăm thì số nhảy vọt lên tận một phần gần hai mươi chín triệu!

{#L004 mood=surprised expression=shocked speaker=host_meocam partner=ong_giao cam=reaction framing=medium_close_up visual=host action=shock_jump fx=sweat_drop sfx=footsteps_wood} Trời ơi, gần ba chục triệu vé mà tôi cứ tưởng sáng mai đổi đời rồi!

## @scene podcast_studio time=night
@transition dissolve
@lighting neon
@clear_objects
@clear_fx3d

@diagram bar style=3d title="Độ dễ xảy ra (So với Power 6/55)" data="Sét đánh:58|Mega 6/45:3.6|Power 6/55:1" unit="x" pos=top accent=#38bdf8

{#L005 mood=witty speaker=ong_giao cam=readable_action framing=medium_shot dolly=in visual=host action=point look_at=diagram sfx=keyboard_typing} Nhìn biểu đồ cột ba chiều này sẽ thấy ngay con số hai mươi chín triệu khó tới cỡ nào.

@diagram stat style=slot title="Sét đánh vs Power 6/55" value="58 LẦN" subtitle="Bị sét đánh dễ hơn trúng Jackpot 1 tới 58 lần" pos=top accent=#f59e0b

{#L006 mood=intense expression=shocked speaker=ong_giao cam=low_angle framing=medium_shot cam_shake=0.35 visual=host action=point look_at=diagram fx=impact_star sfx=thunder_distant} Xác suất bị sét đánh trong năm còn cao gấp năm mươi tám lần trúng Jackpot một!

@diagram compare style=3d title="Thử thách tung đồng xu" data="Power 6/55:1 / 28.989.675 tổ hợp|Tung xu 25 lần:Ngửa liên tiếp 25 phát (1 / 33,5 triệu)" pos=top accent=#a855f7

{#L007 mood=neutral speaker=ong_giao cam=reaction framing=medium_shot dolly=out visual=host action=point look_at=diagram sfx=paper_rustle} Nó gần y hệt việc bạn tung đồng xu ra đúng mặt ngửa hai mươi lăm lần liên tiếp không trượt phát nào!

## @scene city_street_day time=day
@transition wipe
@lighting daylight
@clear_objects
@clear_fx3d

{#L008 mood=happy speaker=host_meocam partner=shipper cam=establishing_wide framing=two_shot pan=right visual=letter action=walk act=walk_to(center) sfx=traffic_city} Vậy nếu mỗi ngày tôi kiên trì mua một tờ vé khác nhau thì bao lâu mới trúng chắc?

@diagram stat style=slot title="Mua 1 vé/ngày để chắc trúng" value="79.423 NĂM" subtitle="28.989.675 ngày liên tục không nghỉ" pos=top accent=#ef4444

{#L009 mood=witty expression=dizzy speaker=shipper partner=host_meocam cam=readable_action framing=medium_shot dolly=in visual=host action=point look_at=diagram fx=dizzy_stars sfx=phone_ring} Chia cho ba trăm sáu lăm ngày, bạn cần gần tám mươi nghìn năm mua liên tục không sót hôm nào!

@diagram pie style=3d title="10.000đ mua vé đi đâu?" data="Quỹ thưởng:55|Ngân sách:30|Vận hành:15" pos=top accent=#22c55e

{#L010 mood=neutral speaker=ong_giao partner=host_meocam cam=high_angle framing=medium_shot visual=host action=point look_at=diagram sfx=paper_rustle} Trong mỗi tờ mười nghìn, năm mươi lăm phần trăm vào quỹ thưởng, phần còn lại là ngân sách và vận hành.

@diagram gauge style=3d title="Tỷ lệ hoàn vốn kỳ vọng" format=percent data="Hoàn vốn:55|Tối đa:100" pos=top accent=#f59e0b

{#L011 mood=warm speaker=ong_giao partner=host_meocam cam=reaction framing=medium_close_up dolly=in visual=host action=point look_at=diagram sfx=keyboard_typing} Nghĩa là về mặt toán học dài hạn, bỏ một trăm nghìn ra thì giá trị kỳ vọng thu về khoảng năm mươi lăm nghìn.

@diagram ledger style=3d title="Chi phí mua vui vs Nuôi số" format=vnd data="1 vé cuối tuần:-10.000đ|10 vé mỗi ngày/năm:-36.500.000đ|Tích lũy 1 năm:= 36.500.000đ" pos=top accent=#38bdf8

{#L012 mood=witty speaker=ong_giao partner=host_meocam cam=low_angle framing=medium_shot visual=host action=point look_at=diagram sfx=paper_rustle} Mua một tờ mười nghìn cuối tuần cho vui thì nhẹ nhàng, còn nuôi mười vé mỗi ngày tốn hơn ba mươi sáu triệu mỗi năm!

## @scene tra_da_via_he time=dusk
@transition dissolve
@lighting sunset
@clear_objects
@clear_fx3d
@fx3d cash_rain at=speaker scale=1.15

{#L013 mood=happy expression=cool_shades speaker=host_meocam cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=wave fx=sparkle sfx=crowd_chatter} Tóm lại mua một tờ trà đá giải trí thì vui, còn muốn giàu thật thì cứ chăm chỉ cày việc nhé!
