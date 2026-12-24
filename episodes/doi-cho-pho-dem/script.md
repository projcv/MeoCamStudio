---
slug: doi-cho-pho-dem
title: "Vì Sao Lúc Đói, 3 Phút Chờ Phở Dài Như Cả Thanh Xuân?"
pack: storytelling
rig_style: capsule_noodle
formats: [short_9x16, long_16x9]
rights: original
sources: ["Tâm lý học nhận thức thời gian (Prospective Timing) & đời sống phố đêm Việt Nam"]
target_duration_sec: 90
bgm: bgm_comedy_upbeat
language: vi
description: "Câu chuyện hài hước cực đúng tâm lý tại quán phở đêm: tại sao lúc đói bụng chỉ chờ 3 phút lại thấy lâu như cả tiếng, nhưng ăn xong lại thấy vèo cái hết tối?"
tags: [pho-dem, hai-huoc, tam-ly-hoc, doi-song, capsule-noodle, explainer-3d]
highlights:
  - { id: h1, from: L001, to: L006, title: "Khách thề chờ 45 phút, cô bán phở chỉ đồng hồ đúng 2 phút!" }
  - { id: h2, from: L007, to: L014, title: "Bí mật não bẻ cong thời gian lúc đói và cái kết" }
---

## @scene quan_pho_dem time=night
@transition fade
@lighting warm_indoor
@bgm bgm_comedy_upbeat
@object furn_wooden_table x=-0.15 z=0.68 scale=0.95 anim=idle interact=none
@object furn_wooden_chair x=-0.42 z=0.22 scale=0.95 anim=idle interact=sit_on actor=speaker
@object prop_flip_counter x=0.92 z=-0.45 scale=0.95 anim=activate interact=none state=flip_counter count=2..45 label="PHUT CHO PHO"
{#L001 mood=dramatic expression=shocked speaker=hoc_tro partner=ba_lao cam=establishing_wide dolly=in visual=host action=sit act=look_at(ba_lao);point_at(prop_flip_counter) fx=exclaim sfx=cooking_sizzle pause=0.6} Sao lúc đói, ba phút chờ phở dài bằng cả thanh xuân?!

{#L002 mood=sad expression=crying speaker=hoc_tro partner=ba_lao cam=reaction visual=host action=sit fx=sweat_drop sfx=crowd_chatter pause=0.7} Cô ơi, cháu ngồi đây cảm giác như sắp qua sinh nhật tuổi hai lăm rồi mà tô phở vẫn chưa tới!

{#L003 mood=witty expression=smug speaker=ba_lao partner=hoc_tro cam=ots visual=host action=point act=look_at(prop_flip_counter);point_at(prop_flip_counter) fx=lightbulb pause=0.7} [cười nhẹ] Khéo tưởng tượng quá con ơi! Cô mới chan nước dùng có đúng hai phút mười lăm giây thôi mà!

{#L004 mood=surprised expression=confused speaker=hoc_tro partner=ba_lao cam=reaction visual=host action=point fx=question pause=0.6} Hai phút thật á cô? Sao bụng cháu réo ba hồi chuông như bị bỏ đói từ chiều hôm qua thế này!

## @scene tra_da_via_he time=night
@transition wipe
@lighting neon
@bgm bgm_modern_lofi
{#L005 mood=warm expression=confident speaker=host_meocam cam=establishing_wide visual=host action=point sfx=cricket_evening pause=0.8} Đừng vội trách cô bán phở nhé! Đây là trò đùa kinh điển của bộ não khi bạn **đang chờ đợi thứ mình thèm**.

{#L006 mood=neutral expression=thinking speaker=host_meocam cam=readable_action visual=host action=talk pause=0.8} Lúc rảnh và đang đói, não không có việc gì khác ngoài việc đếm từng giây trôi qua. Càng tập trung nhìn đồng hồ, mỗi giây lại càng bị kéo giãn ra!

{#L007 mood=witty expression=smug speaker=host_meocam cam=reaction visual=host action=talk fx=lightbulb pause=0.8} Thực tế chỉ cần ngồi quay sang trò chuyện vui vẻ thôi, cảm giác sốt ruột tụt thẳng xuống còn một phần tư so với lúc cứ ngồi nhìn chằm chằm nồi nước!

{#L008 mood=neutral expression=thinking speaker=host_meocam cam=establishing_wide visual=host action=nod pause=0.7} Ngược lại, bạn thử nhớ xem — lúc lướt điện thoại hay chơi game thì nửa tiếng lại trôi qua nhanh như một cái chớp mắt, đúng không?

{#L009 mood=warm expression=confident speaker=host_meocam cam=readable_action visual=host action=point fx=sparkle pause=0.8} Bí quyết cực đơn giản: muốn chờ đồ ăn nhanh hơn, hãy rời mắt khỏi cái bếp và đánh lạc hướng sự chú ý của mình sang chuyện khác!

## @scene quan_pho_dem time=night
@transition fade
@lighting warm_indoor
@bgm bgm_comedy_upbeat
@object furn_wooden_table x=-0.15 z=0.68 scale=0.95 anim=idle interact=none
@object furn_wooden_chair x=-0.42 z=0.22 scale=0.95 anim=idle interact=sit_on actor=partner
@object food_pho_bowl x=-0.15 y=0.72 z=0.68 scale=0.42 anim=idle interact=none
@object prop_flip_counter x=0.92 z=-0.45 scale=0.95 anim=activate interact=none state=flip_counter count=0..3 label="PHUT AN XONG"
{#L010 mood=happy expression=happy speaker=ba_lao partner=hoc_tro cam=establishing_wide visual=host action=point act=look_at(food_pho_bowl);point_at(food_pho_bowl) sfx=cooking_sizzle pause=0.7} Nào, phở tái chín nóng hổi thêm nhiều hành của chàng thanh niên chờ… hai phút rưỡi đây!

{#L011 mood=happy expression=proud speaker=hoc_tro partner=ba_lao cam=reaction visual=rice_bowl_chopsticks action=sit act=pick_up(rice_bowl_chopsticks);eat(rice_bowl_chopsticks) fx=heart sfx=crowd_chatter pause=0.7} Ôi thơm quá cô ơi! Đúng là chân ái cuộc đời — nãy cháu nói hơi quá lời, cô bỏ qua nha!

{#L012 mood=witty expression=smug speaker=ba_lao partner=hoc_tro cam=ots visual=host action=point act=look_at(prop_flip_counter);point_at(prop_flip_counter) fx=sparkle pause=0.7} Khỏi khách sáo! Mà nhìn đồng hồ kìa, con ăn hết sạch tô lớn còn nhanh hơn cả lúc cô chần bánh phở đấy!

{#L013 mood=happy expression=laugh speaker=hoc_tro partner=ba_lao cam=establishing_wide visual=host action=talk fx=exclaim pause=0.7} Cô ơi cho cháu thêm một đĩa quẩy với… một tô nữa mang về được không ạ?

{#L014 mood=happy expression=happy speaker=host_meocam cam=reveal_pullback framing=wide_shot dolly=drone_pullback visual=host action=wave fx=sparkle sfx=cricket_evening pause=1.1} Đúng là đói thì chờ lâu, no rồi lại thấy đêm trôi nhanh! Bạn đã từng ngồi chờ món gì đến phát bực chưa? Nhớ đăng ký kênh Méo Cam Studio để nhận thông báo video mới nhất nhé!
