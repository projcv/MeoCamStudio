  ---
  slug: lao-hac-ban-cau-vang-thoi-4-0-full
  title: "Nếu Lão Hạc bán Cậu Vàng thời 4.0 (Bản Chi Tiết 9:16)"
  pack: storytelling
  formats: [short_9x16, long_16x9]
  rights: original
  sources: ["Kịch bản hài xuyên không thời đại 4.0 - Méo Cam 3D Studio"]
  target_duration_sec: 120
  bgm: bgm_sad_piano
  language: vi
  description: "Khi Lý Trưởng định ép giá Cậu Vàng thì Bé Tí lỡ bấm nhầm nút livestream, đưa Lão Hạc và chú chó cưng trở thành hiện tượng mạng rồi lên sóng podcast."
  tags: [lao-hac, cau-vang, ly-truong, hai-huoc, thoi-4-0, storytelling]
  highlights:
    - { id: h1, from: L001, to: L010, title: "Lý Trưởng bị bóc phốt ép giá ngay trên livestream" }
    - { id: h2, from: L011, to: L019, title: "Lý Trưởng học đòi livestream bán bắp cải và cái kết" }
    - { id: h3, from: L020, to: L026, title: "Lão Hạc lên podcast nhận hợp đồng đại sứ thú cưng" }
  ---

  ## @scene village_yard time=dusk
  @weather cloudy intensity=0.3 wind=0.25 fog=0.1 cloud=0.5 duration=2.5
  @lighting sunset intensity=1.0 temp=3200 duration=2.5
  @bgm bgm_sad_piano
  @object animal_corgi_dog x=0.85 z=0.45 scale=0.95 anim=walk interact=follow_character actor=speaker
  @object furn_wooden_table x=-1.8 z=-1.1 scale=1.0 rot=12 anim=idle interact=none
  {#L001 mood=intense expression=thinking speaker=host_meocam cam=establishing_wide dolly=in visual=host action=talk act=point_at(desk_front) fx=exclaim sfx=cricket_evening} Nếu Lão Hạc bán Cậu Vàng giữa thời đại bốn chấm không, chuyện gì sẽ xảy ra?
  {#L002 mood=sad expression=suffering speaker=lao_hac partner=ong_giao cam=reaction visual=smartphone action=hold act=look_at(ong_giao);pick_up(smartphone) fx=sweat_drop} [thở dài] Ông Giáo ơi, vườn mất mùa quá, mái nhà lại dột cả mảng rồi…
  {#L003 mood=sad expression=sad speaker=lao_hac partner=ong_giao cam=readable_action visual=smartphone action=talk act=read(smartphone) fx=sweat_drop} Tôi đành chụp ảnh Cậu Vàng, đăng lên nhóm mua bán của làng thôi.
  {#L004 mood=warm expression=sad speaker=ong_giao partner=lao_hac cam=readable_action visual=host action=point act=look_at(lao_hac);point_at(lao_hac) fx=sweat_drop} Lão nghĩ kỹ đi! Bán người bạn lúc tuổi già, rồi mai này còn ai quấn quýt bên lão?
  {#L005 mood=witty expression=smug speaker=ly_truong partner=lao_hac cam=readable_action visual=paper_fan action=point act=pick_up(paper_fan);point_at(lao_hac) fx=sparkle} [cười nhẹ] Khỏi đăng bài mất công! Để lại cho tôi năm trăm nghìn, tôi chuyển khoản ngay!
  {#L006 mood=intense expression=angry speaker=ong_giao partner=ly_truong cam=reaction visual=host action=point act=point_at(ly_truong) fx=anger_vein} Ông Lý nói thế mà nghe được à? Cậu Vàng khôn thế kia sao lại ép giá bèo bọt vậy!
  {#L007 mood=surprised expression=confused speaker=be_ti partner=lao_hac cam=reaction visual=smartphone action=shock_jump act=look_at(lao_hac);point_at(smartphone) fx=exclaim sfx=phone_ring} Khoan đã ông ơi! Con lỡ chạm nút đỏ, điện thoại đang [nhấn mạnh] phát trực tiếp rồi kìa!
  {#L008 mood=intense expression=surprised speaker=ong_giao partner=lao_hac cam=readable_action dolly=in visual=smartphone action=point act=pick_up(smartphone);read(smartphone) fx=exclaim} Trời đất ơi! Mười nghìn người đang xem, họ thấy Cậu Vàng vẫy đuôi nên thả quà rào rào!
  {#L009 mood=scared expression=embarrassed speaker=ly_truong cam=reaction dutch_angle=5 visual=paper_fan action=walk_back act=put_down(paper_fan) fx=sweat_drop} [ngập ngừng] Sao bình luận toàn chê tôi ép giá thế này? Thôi tôi bận, tôi về trước đây!
  {#L010 mood=happy expression=laugh speaker=lao_hac partner=ong_giao cam=reveal_pullback visual=smartphone action=wave act=put_down(smartphone);pet(animal_corgi_dog) fx=heart} [cười] Không bán nữa đâu! Cậu Vàng ở lại với bố, mai hai bố con mở kênh triệu người theo dõi!

  ## @scene market_edge time=day
  @transition wipe
  @weather clear intensity=0.1 wind=0.15 fog=0.0 cloud=0.2 duration=2.0
  @lighting daylight intensity=1.25 temp=5600 duration=2.0
  @bgm bgm_comedy_upbeat
  @object animal_corgi_dog x=0.85 z=0.45 scale=0.95 anim=jump interact=follow_character actor=speaker
  {#L011 mood=happy expression=proud speaker=lao_hac partner=ong_giao extras=be_ti extras_action=cheer extras_formation=line cam=establishing_wide visual=host action=wave act=wave(partner) fx=sparkle sfx=crowd_chatter,birds_morning} Hai tuần sau, ra đầu chợ thôi mà bà con đã xin chụp ảnh cùng Cậu Vàng chật kín lối!
  {#L012 mood=witty expression=happy speaker=ong_giao partner=lao_hac cam=readable_action visual=newspaper_folded action=hold act=pick_up(newspaper_folded);read(newspaper_folded) fx=heart} Báo mạng gọi lão là ông bầu quốc dân, đi tới đâu cũng nghe bà con réo tên!
  {#L013 mood=happy expression=happy speaker=be_ti partner=lao_hac cam=reaction visual=smartphone action=laugh_bounce act=hold(smartphone);point_at(lao_hac) fx=sparkle} Ông ơi, kênh của mình vừa cán mốc năm trăm nghìn người theo dõi luôn rồi đấy ạ!

  ## @scene market_edge time=day
  @weather clear intensity=0.1 wind=0.15 fog=0.0 cloud=0.2 duration=1.0
  @lighting daylight intensity=1.25 temp=5600 duration=1.0
  @bgm bgm_comedy_upbeat
  @object animal_rooster x=-1.6 z=-0.9 scale=1.0 anim=walk interact=none
  @object plant_cabbage x=1.4 z=-0.8 scale=1.05 anim=idle interact=none
  {#L014 mood=intense expression=angry speaker=ly_truong cam=readable_action visual=smartphone action=point act=pick_up(smartphone);hold(smartphone) fx=anger_vein} Ghen tị gì chứ! Tôi cũng phát trực tiếp bán bắp cải với gà trống, bà con vào chốt đơn đi!
  {#L015 mood=sad expression=confused speaker=ly_truong cam=reaction visual=smartphone action=shrug act=read(smartphone) fx=sweat_drop sfx=crowd_chatter} [thở dài] Quái lạ thật, hò hét khản cả cổ mà mắt xem cứ đứng im số không tròn trĩnh…
  {#L016 mood=witty expression=smug speaker=be_ti partner=ly_truong cam=readable_action visual=host action=point act=point_at(ly_truong) fx=exclaim} Chắc tại con gà trống của ông không biết vẫy đuôi thả tim giống Cậu Vàng đâu ạ!

  ## @scene market_edge time=day
  @weather clear intensity=0.1 wind=0.15 fog=0.0 cloud=0.2 duration=1.0
  @lighting daylight intensity=1.25 temp=5600 duration=1.0
  @bgm bgm_comedy_upbeat
  @object animal_corgi_dog x=0.85 z=0.45 scale=0.95 anim=walk interact=follow_character actor=speaker
  {#L017 mood=witty expression=smug speaker=lao_hac partner=ly_truong cam=readable_action visual=host action=laugh_bounce act=feed(animal_corgi_dog);look_at(ly_truong) fx=sparkle} [cười nhẹ] Làm nội dung phải có tâm ông Lý ạ, chứ ép giá như hôm trước ai mà thả tim!
  {#L018 mood=happy expression=surprised speaker=shipper partner=lao_hac cam=readable_action visual=smartphone action=run act=run_to(center);hand_over(smartphone) fx=exclaim} Chú Hạc ơi! Nhãn hàng thức ăn thú cưng mời Cậu Vàng lên truyền hình ngay tối nay!
  {#L019 mood=happy expression=happy speaker=lao_hac partner=shipper cam=reaction visual=smartphone action=wave act=pick_up(smartphone);read(smartphone) fx=heart} Trời ơi, thật hả cháu? Đúng là ở hiền gặp lành, Cậu Vàng sắp thành ngôi sao rồi!

  ## @scene podcast_studio time=night
  @transition fade
  @weather clear intensity=0.0 wind=0.0 fog=0.0 cloud=0.0 duration=1.5
  @lighting warm_indoor intensity=1.15 temp=3600 duration=1.5
  @bgm bgm_modern_lofi
  @object animal_corgi_dog x=1.25 z=-0.6 scale=0.95 anim=idle interact=none
  @object prop_gift_box x=-1.6 z=-0.9 scale=0.95 anim=activate interact=none
  {#L020 mood=happy expression=happy speaker=host_meocam cam=establishing_wide visual=hand_mic action=talk act=pick_up(hand_mic);hold(hand_mic) fx=sparkle} Chào mừng hai khách mời siêu hot tối nay: [nhấn mạnh] Lão Hạc và ngôi sao Cậu Vàng!
  {#L021 mood=warm expression=proud speaker=lao_hac partner=host_meocam cam=readable_action visual=host action=nod act=look_at(host_meocam);nod(partner) fx=sparkle} [cười nhẹ] Cảm ơn chú Méo Cam, giờ tôi vừa giữ được Cậu Vàng vừa sửa xong mái nhà mới rồi.
  {#L022 mood=dramatic expression=confident speaker=nhan_vien_van_phong partner=lao_hac cam=readable_action visual=briefcase_folder action=hold act=pick_up(briefcase_folder);hand_over(briefcase_folder) fx=sparkle sfx=paper_rustle} Thay mặt nhãn hàng, chúng tôi trao hợp đồng đại sứ một năm kèm quỹ cứu trợ thú cưng!
  {#L023 mood=warm expression=happy speaker=lao_hac cam=reaction dolly=in visual=briefcase_folder action=nod act=hold(briefcase_folder) fx=heart} Tiền thưởng này tôi chia nửa ủng hộ chó mèo cơ nhỡ, để chẳng ai phải xa bạn thân nữa!
  {#L024 mood=happy expression=laugh speaker=ong_giao partner=lao_hac cam=readable_action visual=host action=clap act=clap(partner) fx=sparkle} Tuyệt vời quá lão ơi! Lòng tốt gặp đúng công nghệ, đúng là phép màu có thật!
  {#L025 mood=witty expression=smug speaker=host_meocam partner=lao_hac cam=readable_action visual=hand_mic action=laugh_bounce act=hold(hand_mic);point_at(lao_hac) fx=sparkle} Còn nghe đồn Lý Trưởng đang đăng ký học khóa bán hàng online cấp tốc nữa đấy!
  {#L026 mood=witty expression=happy speaker=host_meocam cam=reveal_pullback visual=hand_mic action=wave act=hold(hand_mic) fx=sparkle pause=1.0} Bạn muốn nhân vật văn học nào bước sang thời bốn chấm không tiếp theo? Bình luận và đăng ký kênh Méo Cam Studio ngay nhé!
