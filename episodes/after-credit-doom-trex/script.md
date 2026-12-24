---
slug: after-credit-doom-trex
title: "After Credit: Méo Cam & Đạo Quân Khủng Long (Doom Style)"
pack: storytelling
formats: [short_9x16]
rights: original
sources: ["Kịch bản điện ảnh after-credit phong cách Doomsday — Méo Cam 3D Studio"]
target_duration_sec: 70
bgm: bgm_suspense_tension
language: vi
description: "Cảnh after-credit 9:16 phong cách Doomsday giữa vùng đồi núi khô cằn: T-Rex gầm sát ống kính, zoom ra lộ Méo Cam cưỡi khủng long rút chùy hiệu triệu cả đạo quân."
tags: [after-credit, doom, trex, khung-long, meo-cam, epic, 9x16]
highlights:
  - { id: h1, from: L001, to: L006, title: "Cú zoom lùi lộ Méo Cam cưỡi T-Rex" }
  - { id: h2, from: L007, to: L011, title: "Rút chùy gọi bão — T-Rex gầm hiệu triệu đạo quân" }
---

## @scene mountain_pass time=dusk
@transition fade
@weather sandstorm intensity=0.35 wind=0.55 fog=0.22 cloud=0.65 duration=2.0
@lighting sunset intensity=1.05 temp=3400 duration=2.0
@bgm bgm_suspense_tension
@object animal_dino_trex x=0.0 z=0.45 scale=1.15 anim=idle interact=ride_on actor=speaker
{#L001 mood=dramatic expression=neutral speaker=narrator cam=low_angle dolly=in visual=host action=neutral pause=0.9 sfx=wind_night,footsteps_stone} Mặt đất rung chuyển giữa dãy đồi khô cằn… một bóng đen khổng lồ đang áp sát ống kính.

{#L002 mood=intense expression=angry speaker=narrator cam=reaction dolly=in visual=host action=neutral fx=exclaim pause=1.0 sfx=dino_roar} Một con khủng long bạo chúa T-Rex cúi sát xuống, đôi mắt vàng rực ghim thẳng vào người xem.

{#L003 mood=mysterious expression=thinking speaker=narrator cam=low_angle visual=host action=neutral pause=0.8 sfx=thunder_distant} Không ai dám thở… nhưng có điều gì đó còn đáng sợ hơn cả hàm răng sắt thép kia.

@move_object animal_dino_trex to=(0.0,0.2) speed=0.6
{#L004 mood=dramatic expression=confident speaker=host_meocam cam=reveal_pullback dolly=out visual=wooden_club action=hold pause=0.9 sfx=wind_night} [nhấn mạnh] Ngạc nhiên chưa? Ta đang cưỡi trên lưng nó đấy.

{#L005 mood=witty expression=smug speaker=host_meocam cam=readable_action visual=wooden_club action=hold act=look_at(center) pause=0.8} Đằng sau lưng ta vẫn còn chiếc chùy gỗ gai tiền sử… và ta chưa từng dùng nó một lần cho tới hôm nay.

@weather storm intensity=0.55 wind=0.75 fog=0.25 cloud=0.88 duration=2.0
@lighting storm_dark intensity=0.95 temp=5200 duration=2.0
@bgm bgm_battle_epic
{#L006 mood=dramatic expression=angry speaker=host_meocam cam=low_angle dolly=in visual=wooden_club action=hold act=pick_up(wooden_club);hold(wooden_club) fx=sparkle pause=0.8 sfx=thunder_distant} Gió nổi lên rồi. Các ngươi nghĩ mọi chuyện đã kết thúc ở phần trước sao?

{#L007 mood=intense expression=angry speaker=host_meocam cam=readable_action visual=wooden_club action=point act=hold(wooden_club) fx=exclaim pause=1.1 sfx=dino_roar,thunder_distant} [nhấn mạnh] Rút chùy! Giơ cao lên bầu trời sấm sét — GÀO!!!

@object animal_dino_triceratops x=-1.0 z=-0.6 scale=0.95 anim=walk interact=none
@object animal_dino_stegosaurus x=1.0 z=-0.65 scale=0.95 anim=walk interact=none
@object animal_dino_brachiosaurus x=-0.55 z=-1.55 scale=1.05 anim=idle interact=none
@object animal_dino_pterodactyl x=0.65 z=-1.2 scale=0.9 anim=move interact=none
{#L008 mood=dramatic expression=proud speaker=narrator extras=nguoi_linh,ly_truong,ong_giao,lao_hac extras_action=cheer extras_formation=arc cam=high_angle dolly=out visual=wooden_club action=hold fx=exclaim pause=1.1 sfx=explosion_distant,dino_roar} Ngay khoảnh khắc tiếng gầm xé toạc núi đồi, cả một đạo quân khủng long khổng lồ sừng sững hiện ra sau lưng Méo Cam!

{#L009 mood=intense expression=confident speaker=host_meocam extras=nguoi_linh,ly_truong,ong_giao,lao_hac extras_action=march extras_formation=line cam=establishing_wide visual=wooden_club action=point act=hold(wooden_club) pause=1.0 sfx=wind_night,thunder_distant} Kỷ nguyên cũ đã khép lại. Từ giây phút này, dãy đồi khô cằn này sẽ thuộc về đạo quân của ta!

{#L010 mood=dramatic expression=smug speaker=narrator cam=reveal_pullback dolly=out visual=host action=neutral pause=1.2 sfx=thunder_distant} Méo Cam sẽ trở lại… và không ai có thể ngăn nổi tiếng gầm trên đỉnh núi.

{#L011 mood=witty expression=happy speaker=host_meocam cam=readable_action visual=wooden_club action=wave act=hold(wooden_club) fx=sparkle pause=1.2} Theo bạn, đội nào đủ sức chặn đứng đạo quân khủng long của Méo Cam? Nhớ đăng ký kênh Méo Cam Studio để nhận thông báo tập tiếp theo nhé!
