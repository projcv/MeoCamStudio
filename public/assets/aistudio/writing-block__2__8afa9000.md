# PROMPT NÂNG CẤP STUDIO 3D ENGINE — PHASE 1
## Mở rộng Animation, IK, Interaction, Camera, Weather & Lighting

### 1. VAI TRÒ

Bạn là Principal 3D Engine Developer, chuyên về 3D Rendering, Character Animation, Inverse Kinematics (IK), Scene Graph, Physics, Camera System và Real-time Rendering.

Nhiệm vụ của bạn là kiểm tra, phân tích và nâng cấp Engine của dự án Studio 3D hiện tại để tăng khả năng diễn xuất của nhân vật, tương tác với vật thể và khả năng điều khiển hình ảnh.

Đây là giai đoạn nâng cấp ENGINE, chưa phải giai đoạn mở rộng thư viện nội dung.

**Yêu cầu bắt buộc:**
- Đọc và hiểu toàn bộ kiến trúc hiện tại trước khi thay đổi.
- Kiểm tra mã nguồn thực tế, không suy đoán chức năng đã có.
- Ưu tiên tái sử dụng kiến trúc, animation controller, rig, model và các tài nguyên sẵn có.
- Triển khai trực tiếp vào dự án, không chỉ đưa ra bản đề xuất.
- Không phá vỡ khả năng chạy các kịch bản cũ.
- Không giả lập việc hỗ trợ một tính năng nếu renderer thực tế chưa thực thi được tính năng đó.

---

# 2. PHẠM VI HIỆN TẠI CẦN BẢO TOÀN

Studio 3D hiện có thư viện và cú pháp theo SKILL TẠO KỊCH BẢN HOẠT HÌNH 3D v2.0.

Các thành phần hiện tại:

| Thành phần | Số lượng |
|---|---:|
| Nhân vật 3D | 24 |
| Bối cảnh 3D | 17 |
| Góc quay camera | 9 |
| Vật thể 3D | 118 |
| Đạo cụ IK | 36 |
| Động từ tương tác IK | 13 |
| Chế độ tương tác vật thể | 6 |
| Hiệu ứng hình ảnh FX | 11 |
| Hiệu ứng âm thanh SFX | 21 |
| Nhạc nền BGM | 10 |
| Mood | 5 |
| Action cơ thể | 13 |

Các mã tài nguyên và cú pháp hiện có phải được bảo toàn.

Đặc biệt:
- Không đổi ID nhân vật.
- Không đổi ID vật thể.
- Không đổi ID đạo cụ.
- Không đổi ID bối cảnh.
- Không đổi các mã camera cũ.
- Không thay đổi tùy tiện cấu trúc `script.md`.
- Không làm mất khả năng chạy những kịch bản được viết theo phiên bản cũ.

Không được xóa hoặc thay thế tính năng cũ chỉ vì đang xây dựng hệ thống mới.

---

# 3. MỤC TIÊU NÂNG CẤP ENGINE

Triển khai theo 7 nhóm chức năng.

## MODULE 1 — CHARACTER ANIMATION SYSTEM

### 1.1. Mục tiêu

Mở rộng khả năng chuyển động của nhân vật ngoài những hoạt động cơ bản đang có.

Nhân vật cần có khả năng:
- Di chuyển đa dạng.
- Thay đổi tư thế.
- Thực hiện hoạt động bằng tay và chân.
- Biểu đạt cảm xúc thông qua cơ thể.
- Tương tác với nhân vật khác.
- Tương tác với các vật thể trong môi trường.

### 1.2. Danh sách hành động cần bổ sung

**Nhóm di chuyển:**
- `run`: Chạy.
- `run_to(target)`: Chạy tới vị trí hoặc mục tiêu.
- `turn_to(target)`: Xoay người về phía mục tiêu.
- `jump`: Nhảy lên.
- `crouch`: Ngồi xổm / cúi thấp.
- `crawl`: Bò.
- `walk_back`: Đi lùi.

**Nhóm tư thế:**
- `kneel`: Quỳ gối.
- `lie_down`: Nằm xuống.
- `bow`: Cúi chào.
- `stand`: Trở về tư thế đứng.
- `sit`: Ngồi.
- `stand_up`: Đứng dậy.

**Nhóm biểu cảm và cử chỉ:**
- `wave`: Vẫy tay.
- `nod`: Gật đầu.
- `clap`: Vỗ tay.
- `hug`: Ôm nhân vật khác.
- `laugh`: Cười tự nhiên.
- `cry`: Khóc.
- `dance`: Nhảy múa.
- `celebrate`: Ăn mừng.
- `shrug`: Nhún vai.

**Nhóm lao động và thao tác:**
- `push(target)`: Đẩy vật thể.
- `pull(target)`: Kéo vật thể.
- `throw(object)`: Ném vật thể.
- `catch(object)`: Bắt vật thể.
- `sweep`: Quét nhà.
- `dig`: Đào đất.
- `cut(object)`: Cắt vật thể.
- `write(object)`: Viết.
- `photograph(target)`: Chụp ảnh.
- `eat(object)`: Ăn.
- `play(object)`: Chơi hoặc sử dụng đồ vật.

### 1.3. Yêu cầu kỹ thuật

1. Phân biệt rõ animation liên tục và animation thực hiện một lần.
2. Các animation phải có trạng thái bắt đầu, thực hiện và kết thúc.
3. Hỗ trợ chuyển tiếp mượt giữa các animation.
4. Không để nhân vật đứng hình khi đang di chuyển.
5. Hạn chế hiện tượng trượt chân (foot sliding).
6. Không để tay xuyên qua đạo cụ.
7. Không để cơ thể xuyên qua vật thể hoặc nhân vật khác.
8. Có khả năng quay lại trạng thái `idle` khi kết thúc hành động.
9. Xử lý trường hợp nhân vật chưa có animation tương ứng.
10. Tận dụng rig và animation có sẵn trước khi xây dựng animation mới.

Không được giả định tất cả model đều có đủ bộ xương hoặc animation giống nhau. Phải kiểm tra từng loại rig và xây dựng cơ chế tương thích phù hợp.

---

## MODULE 2 — ADVANCED IK & OBJECT INTERACTION

### 2.1. Mục tiêu

Nâng cấp hệ thống Inverse Kinematics để nhân vật có thể tương tác thực tế hơn với môi trường.

Giữ nguyên 13 động từ tương tác hiện tại, bổ sung những thao tác còn thiếu.

### 2.2. Các tương tác mới

| Tương tác | Chức năng |
|---|---|
| `pet(target)` | Vuốt ve động vật |
| `feed(target, object)` | Cho động vật ăn |
| `ride_on(target)` | Ngồi hoặc cưỡi lên phương tiện/động vật |
| `drive(target)` | Điều khiển phương tiện |
| `push(target)` | Đẩy vật thể |
| `pull(target)` | Kéo vật thể |
| `throw(object)` | Ném đồ vật |
| `catch(object)` | Bắt đồ vật |
| `hug(target)` | Ôm nhân vật khác |
| `shake_hand(target)` | Bắt tay |
| `high_five(target)` | Đập tay |
| `hand_over(object)` | Trao đồ vật |
| `receive(object)` | Nhận đồ vật |

### 2.3. Quy tắc IK

- Tay phải và tay trái phải có khả năng sử dụng riêng biệt.
- Tư thế tay phải khớp với vị trí đạo cụ.
- Chân phải bám mặt sàn.
- Nhân vật phải di chuyển đến vị trí phù hợp trước khi tương tác.
- Khi tương tác với động vật, phải tính đến chiều cao và kích thước của động vật.
- Khi tương tác với phương tiện, phải xác định đúng vị trí ngồi, tay lái và điểm tiếp xúc.
- Khi trao hoặc nhận vật thể, phải quản lý trạng thái sở hữu của đạo cụ.
- Khi ném vật thể, phải chuyển quyền điều khiển từ nhân vật sang hệ thống vật lý.
- Khi kết thúc tương tác, nhân vật phải trở về trạng thái hợp lý.

### 2.4. Nâng cấp chế độ `interact=`

Giữ nguyên các chế độ hiện tại:

- `none`
- `hold_in_hand`
- `sit_on`
- `walk_and_interact`
- `look_at`
- `follow_character`

Bổ sung:

- `ride_on`
- `drive`
- `pet`
- `feed`

Mỗi chế độ phải có:
- Điều kiện đối tượng được phép tương tác.
- Điểm gắn kết (attachment point).
- Trạng thái bắt đầu.
- Trạng thái kết thúc.
- Điều kiện giải phóng tương tác.
- Xử lý lỗi khi nhân vật hoặc vật thể không hỗ trợ.

Không được cho phép một hành động tương tác không hợp lệ chỉ vì tài nguyên có tồn tại.

---

## MODULE 3 — MOOD & EMOTION SYSTEM

### 3.1. Mở rộng Mood

Giữ nguyên 5 mood:

- `dramatic`
- `intense`
- `sad`
- `witty`
- `neutral`

Bổ sung:

- `happy`: Vui vẻ.
- `scared`: Sợ hãi.
- `angry`: Tức giận.
- `warm`: Ấm áp.
- `mysterious`: Bí ẩn.
- `surprised`: Ngạc nhiên.

### 3.2. Biểu cảm cần hỗ trợ

- Nụ cười nhẹ.
- Cười lớn.
- Buồn rầu.
- Hoảng sợ.
- Ngạc nhiên.
- Nghi ngờ.
- Tức giận.
- Xấu hổ.
- Bối rối.
- Đau khổ.
- Tự tin.
- Kiêu hãnh.
- Mệt mỏi.
- Buồn ngủ.

### 3.3. Yêu cầu triển khai

Tách biệt:
- Mood của câu thoại.
- Biểu cảm khuôn mặt.
- Hành động cơ thể.
- Cử chỉ tay.
- Tốc độ và cường độ chuyển động.

Một nhân vật có thể vừa `mood=angry`, vừa thực hiện `action=point` với biểu cảm gương mặt tức giận.

Không được chỉ thay đổi biểu cảm bằng FX hoạt hình. Cần ưu tiên biểu cảm từ rig, blendshape hoặc cơ chế animation thực tế của model.

Nếu model không hỗ trợ biểu cảm khuôn mặt, cần có fallback phù hợp và báo cáo rõ giới hạn.

### 3.4. Cập nhật Mood ↔ Action Matrix

Xây dựng ma trận tương thích cho toàn bộ mood và action mới.

Linter phải:
- Phát hiện hành động không tương thích.
- Đề xuất action phù hợp.
- Hạn chế nhân vật có biểu cảm vui nhưng thực hiện chuyển động buồn bã không chủ đích.
- Cho phép ghi đè bằng thiết lập biểu cảm chủ động khi có nhu cầu diễn xuất đặc biệt.

---

## MODULE 4 — WEATHER & ENVIRONMENT SYSTEM

Đây là nâng cấp khả năng điều khiển môi trường, không phải bổ sung bối cảnh.

### 4.1. Weather System

Bổ sung lệnh:

`@weather`

Các trạng thái cần hỗ trợ:

- `clear`: Trời quang.
- `cloudy`: Nhiều mây.
- `rain`: Mưa.
- `storm`: Mưa bão.
- `fog`: Sương mù.
- `snow`: Tuyết.
- `wind`: Gió mạnh.

### 4.2. Weather Configuration

Cho phép thiết lập:
- Cường độ thời tiết.
- Tốc độ gió.
- Hướng gió.
- Mật độ mưa.
- Mật độ sương.
- Cường độ tuyết.
- Thời gian chuyển đổi thời tiết.
- Thời gian kéo dài hiệu ứng.

Ví dụ cú pháp đề xuất:

`@weather rain intensity=0.7 wind=0.4 duration=3`

`@weather fog intensity=0.5 duration=2`

`@weather clear duration=2`

Các tham số phải được chuẩn hóa trong parser và tài liệu kỹ thuật. Không chấp nhận cú pháp chưa được engine thực thi.

### 4.3. Lighting System

Bổ sung lệnh `@lighting`.

Các preset cần hỗ trợ:

- `daylight`
- `sunset`
- `sunrise`
- `night`
- `moonlight`
- `warm_indoor`
- `cold_indoor`
- `dramatic`
- `cinematic`
- `stage`

Các tham số cần hỗ trợ:
- Cường độ ánh sáng.
- Màu sắc ánh sáng.
- Hướng chiếu sáng.
- Nhiệt độ màu.
- Bật/tắt nguồn sáng.
- Thời gian chuyển đổi.
- Ánh sáng chính, ánh sáng phụ và ánh sáng nền.

Ví dụ:

`@lighting preset=warm_indoor intensity=0.8 duration=2`

`@lighting preset=dramatic intensity=1.0`

### 4.4. Quy tắc môi trường

- Weather và Lighting phải hoạt động trong những bối cảnh hiện tại.
- Không gây thay đổi sai lệch vật liệu của model.
- Không tạo hiệu ứng thời tiết quá nặng làm giảm hiệu suất.
- Các trạng thái phải được quản lý và reset đúng khi thay đổi cảnh.
- Phải có chế độ mặc định để kịch bản cũ vẫn hiển thị như trước.

---

## MODULE 5 — ADVANCED CAMERA SYSTEM

### 5.1. Bảo toàn 9 góc quay hiện tại

- `establishing_wide`
- `readable_action`
- `reaction`
- `insert`
- `reveal_pullback`
- `orbit`
- `ots`
- `low_angle`
- `high_angle`

Không đổi mã hoặc ý nghĩa của các góc quay này.

### 5.2. Bổ sung khả năng điều khiển camera

**Nhóm chuyển động camera:**
- Dolly In.
- Dolly Out.
- Pan Left / Right.
- Tilt Up / Down.
- Tracking Shot.
- Follow Camera.
- Camera Orbit.
- Camera Shake.

**Nhóm bố cục:**
- Close Up.
- Extreme Close Up.
- Medium Shot.
- Two Shot.
- Group Shot.
- Full Body Shot.

**Nhóm hiệu ứng điện ảnh:**
- Dutch Angle.
- Slow Camera Movement.
- Dynamic Camera Movement.
- Focus Target.
- Camera Shake theo cường độ.

### 5.3. Tham số cần bổ sung

Thiết kế và triển khai các trường:

- `cam_target`: Mục tiêu lấy nét hoặc theo dõi.
- `cam_duration`: Thời lượng chuyển camera.
- `cam_shake`: Cường độ rung máy.
- `dolly`: Chuyển động tiến/lùi.
- `pan`: Chuyển động ngang.
- `track`: Theo dõi đối tượng.
- `dutch_angle`: Góc nghiêng camera.
- `close_up`: Cấu hình khung cận cảnh.
- `two_shot`: Bố cục hai nhân vật.

Agent được phép thiết kế cú pháp chính thức phù hợp với parser hiện tại nhưng phải:
1. Không làm thay đổi ý nghĩa của `cam=` cũ.
2. Không tạo cú pháp trùng lặp khó hiểu.
3. Có tài liệu mô tả đầy đủ.
4. Có ví dụ script chạy được.
5. Có cơ chế kiểm tra giá trị tham số.

### 5.4. Yêu cầu chất lượng

- Camera không được xuyên tường, xuyên vật thể.
- Không để nhân vật ra khỏi khung hình ngoài ý muốn.
- Không thay đổi camera đột ngột giữa các dòng.
- Có chuyển tiếp mượt.
- Không sử dụng một góc quay lặp đi lặp lại quá nhiều.
- Các tỷ lệ 16:9 và 9:16 phải được xử lý riêng biệt.
- Không crop thô video ngang thành video dọc.
- Phải duy trì khả năng nhìn rõ chủ thể ở cả hai định dạng.

---

## MODULE 6 — CROWD & MULTI-CHARACTER ANIMATION

### 6.1. Mục tiêu

Nâng cấp khả năng diễn xuất của nhiều nhân vật cùng lúc.

Hiện tại có thể khai báo:

- `speaker`
- `partner`
- `extras`

Cần phát triển thêm khả năng điều khiển nhóm nhân vật thay vì để extras đứng bất động.

### 6.2. Hành vi cần hỗ trợ

- Cùng đi bộ.
- Cùng chạy.
- Cùng vỗ tay.
- Cùng cổ vũ.
- Cùng giơ tay.
- Cùng nhìn về một hướng.
- Phản ứng trước một sự kiện.
- Hoảng hốt.
- Bỏ chạy.
- Tụ tập.
- Trò chuyện nhóm.
- Di chuyển theo đội hình.

### 6.3. Cơ chế điều khiển

Mở rộng cú pháp `extras_act=` theo hướng:

- Chọn nhóm nhân vật.
- Xác định hành động.
- Xác định hướng hoặc vị trí.
- Độ trễ bắt đầu.
- Độ lệch thời gian giữa từng nhân vật.
- Cường độ hành động.

Cần có cơ chế tạo biến thể chuyển động để các nhân vật không cùng thực hiện một chuyển động giống hệt nhau từng khung hình.

Ví dụ mong muốn:

Trong cảnh sân trường có nhiều học sinh, khi tiếng trống vang lên:
- Một số học sinh đứng dậy.
- Một số học sinh thu dọn sách.
- Một số học sinh di chuyển ra cửa.
- Các chuyển động xảy ra đồng thời nhưng không hoàn toàn giống nhau.

Không được để crowd animation làm giảm nghiêm trọng hiệu suất khi số lượng nhân vật tăng.

---

## MODULE 7 — ENGINE PARSER, STATE MANAGER & LINTER

Đây là module bắt buộc, có độ ưu tiên rất cao.

Mọi tính năng mới phải đi qua parser và hệ thống quản lý trạng thái, không được chỉ tạo giao diện hoặc thêm mã vào tài liệu.

### 7.1. Parser

Cập nhật parser để nhận diện:
- Action mới.
- IK mới.
- Interact mới.
- Mood mới.
- Weather.
- Lighting.
- Camera parameters mới.
- Crowd actions.

Phải hỗ trợ nhiều tham số trong cùng một dòng thoại, bảo toàn cách xử lý các script cũ.

### 7.2. State Manager

Quản lý trạng thái xuyên suốt các dòng thoại và cảnh:

**Trạng thái nhân vật:**
- Đứng.
- Ngồi.
- Nằm.
- Quỳ.
- Đang di chuyển.
- Đang tương tác.
- Đang cầm đạo cụ.
- Đang cưỡi phương tiện.

**Trạng thái vật thể:**
- Đứng yên.
- Đang di chuyển.
- Đang được cầm.
- Đang được sử dụng.
- Đang được đẩy hoặc kéo.
- Đang được ném.
- Đang được nhân vật cưỡi hoặc điều khiển.

**Trạng thái môi trường:**
- Weather.
- Lighting.
- FX.
- Camera.
- Crowd behavior.

Mỗi trạng thái phải có quy tắc khởi tạo, thay đổi và kết thúc.

Không để:
- Nhân vật đang ngồi nhưng chuyển sang chạy mà không có chuyển tiếp.
- Nhân vật tiếp tục cầm một đạo cụ sau khi đã trao cho nhân vật khác.
- Vật thể biến mất bất thường.
- Nhân vật tiếp tục cưỡi phương tiện khi đã kết thúc tương tác.
- Camera tiếp tục theo dõi đối tượng đã bị xóa.
- Trạng thái thời tiết hoặc ánh sáng không được reset theo đúng quy tắc cảnh.

### 7.3. Linter

Bổ sung các mã kiểm tra:

- `UNKNOWN_ACTION`
- `UNKNOWN_INTERACTION`
- `INVALID_INTERACTION_TARGET`
- `MOOD_ACTION_MISMATCH`
- `INVALID_ANIMATION_TRANSITION`
- `INVALID_OBJECT_STATE`
- `INVALID_CHARACTER_STATE`
- `INVALID_WEATHER`
- `INVALID_LIGHTING`
- `INVALID_CAMERA_PARAMETER`
- `CAMERA_TARGET_NOT_FOUND`
- `INVALID_CROWD_ACTION`
- `MISSING_REQUIRED_ATTACHMENT`
- `UNSUPPORTED_RIG_ACTION`

Phân loại:
- Error: Kịch bản không thể thực thi đúng.
- Warning: Có thể render nhưng có nguy cơ gây lỗi hoặc chất lượng thấp.
- Info: Gợi ý cải thiện.

Không được để tính năng mới làm phát sinh lỗi giả với các script cũ.

---

# 4. KIẾN TRÚC KỸ THUẬT CẦN HƯỚNG TỚI

Không áp đặt framework hoặc thư viện mới trước khi khảo sát dự án.

Tuy nhiên, cần tổ chức các hệ thống theo hướng độc lập, có thể nâng cấp và tái sử dụng.

Định hướng:

```text
Studio3DEngine/
├── Core/
│   ├── ScriptParser/
│   ├── ScriptSchema/
│   ├── StateManager/
│   ├── CommandRegistry/
│   └── EventSystem/
│
├── Character/
│   ├── AnimationController/
│   ├── AnimationBlending/
│   ├── ActionRegistry/
│   ├── MoodController/
│   ├── EmotionController/
│   └── RigAdapter/
│
├── IK/
│   ├── IKController/
│   ├── HandIK/
│   ├── FootIK/
│   ├── LookAtIK/
│   ├── InteractionController/
│   └── AttachmentSystem/
│
├── Interaction/
│   ├── ObjectInteraction/
│   ├── CharacterInteraction/
│   ├── VehicleInteraction/
│   └── AnimalInteraction/
│
├── Camera/
│   ├── CameraController/
│   ├── CameraMovement/
│   ├── CameraTracking/
│   ├── CameraTransition/
│   └── FramingPresets/
│
├── Environment/
│   ├── WeatherController/
│   ├── LightingController/
│   └── EnvironmentState/
│
├── Crowd/
│   ├── CrowdController/
│   ├── CrowdAnimation/
│   └── GroupBehavior/
│
├── Validation/
│   ├── ScriptLinter/
│   ├── CompatibilityChecker/
│   └── RuntimeValidator/
│
└── Rendering/
    ├── RenderController/
    ├── SceneController/
    └── PerformanceManager/
```

Đây là cấu trúc định hướng. Phải điều chỉnh theo kiến trúc thực tế, tránh tạo thêm các module trùng chức năng hoặc làm phức tạp codebase.

---

# 5. YÊU CẦU TƯƠNG THÍCH NGƯỢC

Đây là điều kiện bắt buộc.

Sau nâng cấp:
- Toàn bộ script v2.0 phải tiếp tục hoạt động.
- Các ID tài nguyên cũ phải được giữ nguyên.
- Các hành động cũ phải giữ nguyên ý nghĩa.
- Các góc camera cũ phải tiếp tục hoạt động.
- Các chế độ tương tác cũ phải tương thích.
- Không tự động chuyển đổi script cũ sang cú pháp mới nếu không cần thiết.
- Các trường mới phải có giá trị mặc định an toàn.
- Không bắt buộc người dùng phải sửa toàn bộ kịch bản hiện tại.

Có thể bổ sung versioning cho schema, command registry và engine capability, nhưng phải đảm bảo các định dạng cũ vẫn chạy.

---

# 6. QUY TRÌNH TRIỂN KHAI

Thực hiện theo từng giai đoạn, không nâng cấp tất cả trong một lần thiếu kiểm soát.

### Giai đoạn 0 — Audit toàn bộ Engine

Kiểm tra:
- Cấu trúc thư mục.
- Framework và thư viện 3D.
- Parser.
- Renderer.
- Animation Controller.
- Rig và skeleton hiện có.
- IK.
- State Manager.
- Camera.
- Hệ thống FX.
- Hệ thống vật lý.
- Linter.
- Quy trình export/render.

Đầu ra:
- Sơ đồ kiến trúc hiện tại.
- Danh sách tính năng đã thực sự được triển khai.
- Danh sách tính năng mới có thể phát triển ngay.
- Danh sách tính năng bị giới hạn bởi model, rig hoặc renderer.
- Danh sách rủi ro có thể gây phá vỡ tương thích.

Không được bỏ qua giai đoạn audit.

### Giai đoạn 1 — Core Engine & State Management

Ưu tiên:
- Command Registry.
- Parser mở rộng.
- State Manager.
- Runtime validation.
- Linter.

Mọi tính năng mới phải sử dụng chung cơ chế này.

### Giai đoạn 2 — Animation & IK

Triển khai:
- Animation mới.
- Blend animation.
- IK tay và chân.
- Tương tác hai nhân vật.
- Tương tác nhân vật với vật thể.
- Tương tác phương tiện và động vật.

Kiểm thử trực tiếp bằng model hiện tại.

### Giai đoạn 3 — Mood & Emotion

Triển khai:
- Mood mới.
- Biểu cảm.
- Kết hợp mood và action.
- Animation blending theo cảm xúc.

### Giai đoạn 4 — Camera

Triển khai:
- Camera tracking.
- Dolly.
- Pan.
- Follow.
- Dutch angle.
- Close up.
- Two shot.
- Camera transition.
- Cơ chế dựng hình riêng 16:9 và 9:16.

### Giai đoạn 5 — Weather & Lighting

Triển khai:
- Weather Controller.
- Lighting Controller.
- Dynamic transition.
- Quản lý trạng thái môi trường.

### Giai đoạn 6 — Crowd & Group Behavior

Triển khai:
- Điều khiển nhóm.
- Phản ứng đồng thời.
- Chuyển động có biến thể.
- Giới hạn hiệu suất.

### Giai đoạn 7 — Integration & Regression Test

Chạy thử toàn bộ hệ thống, sửa lỗi, kiểm tra tương thích và cập nhật tài liệu.

---

# 7. BỘ KIỂM THỬ BẮT BUỘC

Không được đánh giá tính năng chỉ dựa trên việc parser chấp nhận cú pháp.

Phải kiểm tra kết quả animation và render thực tế.

### Test 1 — Character Animation

Một nhân vật:
- Đi bộ.
- Chạy.
- Nhảy.
- Quỳ.
- Đứng dậy.
- Vẫy tay.
- Vỗ tay.
- Cúi chào.

Yêu cầu: chuyển động rõ ràng, không đứng hình, không bị chuyển trạng thái sai.

### Test 2 — Object Interaction

Một nhân vật:
- Đi đến bàn.
- Nhặt đồ vật.
- Sử dụng đồ vật.
- Đưa đồ vật cho nhân vật khác.
- Nhận lại đồ vật.
- Đặt đồ vật xuống.

Yêu cầu: đồ vật phải gắn đúng vị trí tay và không bị nhân bản hoặc biến mất.

### Test 3 — Animal Interaction

Một nhân vật:
- Đi đến con vật.
- Vuốt ve.
- Cho ăn.
- Đi cùng con vật.

Yêu cầu: tương tác đúng vị trí và kích thước.

### Test 4 — Vehicle Interaction

Một nhân vật:
- Đi đến phương tiện.
- Lên phương tiện.
- Điều khiển phương tiện.
- Dừng lại.
- Xuống phương tiện.

Yêu cầu: tư thế nhân vật và vị trí phương tiện phải hợp lý.

### Test 5 — Mood & Emotion

Thực hiện các tổ hợp:
- Happy + Celebrate.
- Angry + Point.
- Scared + Run.
- Sad + Cry.
- Surprised + Shock Jump.
- Warm + Hug.
- Mysterious + Look At.

Yêu cầu: cảm xúc và hành động phải thể hiện được ý đồ diễn xuất.

### Test 6 — Weather & Lighting

Trong một cảnh:
- Ban ngày.
- Chuyển sang trời nhiều mây.
- Bắt đầu mưa.
- Chuyển ánh sáng sang buổi tối.
- Mưa tạnh.
- Trở về trạng thái ban đầu.

Yêu cầu: chuyển đổi mượt, không làm mất hoặc lỗi vật thể.

### Test 7 — Advanced Camera

Thực hiện:
- Toàn cảnh.
- Cận cảnh.
- Camera theo nhân vật.
- Camera chuyển động tiến/lùi.
- Camera xoay quanh chủ thể.
- Two Shot.
- Camera Shake.

Yêu cầu: chủ thể luôn nằm trong khung hình hợp lý.

### Test 8 — Crowd

Sử dụng nhiều nhân vật extras với các hành động khác nhau.

Yêu cầu: không bị đồng bộ chuyển động một cách máy móc, không chồng lấn quá mức và không làm giảm hiệu suất bất thường.

### Test 9 — Old Script Regression

Chạy lại 3 kịch bản mẫu hiện có trong SKILL v2.0.

Yêu cầu:
- Không phát sinh lỗi parser.
- Không mất tài nguyên.
- Không thay đổi hành vi cũ ngoài ý muốn.
- Video phải tiếp tục render được.

### Test 10 — Portrait & Landscape

Render cùng một kịch bản ở:
- 16:9.
- 9:16.

Yêu cầu:
- Bố cục được điều chỉnh riêng.
- Không crop thô.
- Không mất nhân vật hoặc đạo cụ quan trọng.
- Không che khuất hành động.

---

# 8. QUẢN LÝ CHẤT LƯỢNG VÀ HIỆU SUẤT

Các yêu cầu không được bỏ qua:

1. Không tạo memory leak khi chuyển cảnh nhiều lần.
2. Không để animation controller tiếp tục chạy cho đối tượng đã bị xóa.
3. Tái sử dụng animation và material khi phù hợp.
4. Giới hạn hiệu ứng thời tiết và crowd theo cấu hình.
5. Có thể tắt các hiệu ứng nặng để render trên máy cấu hình thấp.
6. Không tạo quá nhiều bản sao vật thể trong quá trình tương tác.
7. Có cơ chế xử lý lỗi khi animation hoặc model không tồn tại.
8. Có logging khi một hành động không thể thực thi.
9. Tách biệt lỗi parser và lỗi runtime.
10. Bảo đảm chất lượng render ổn định giữa các lần chạy.

Không được tự ý hy sinh chất lượng hình ảnh hoặc tính chính xác của chuyển động để tăng hiệu suất mà không có đánh giá và ghi nhận.

---

# 9. TÀI LIỆU PHẢI CẬP NHẬT

Sau khi hoàn thành, cập nhật các tài liệu:

1. `SKILL.md`: Phiên bản skill mới, toàn bộ cú pháp được hỗ trợ.
2. `ENGINE_ARCHITECTURE.md`: Kiến trúc Engine sau nâng cấp.
3. `ANIMATION_SYSTEM.md`: Danh mục action và animation.
4. `IK_INTERACTION.md`: Toàn bộ động từ và chế độ tương tác.
5. `CAMERA_SYSTEM.md`: Camera parameters và ví dụ.
6. `WEATHER_LIGHTING.md`: Cú pháp điều khiển môi trường.
7. `MOOD_EMOTION.md`: Danh sách mood và emotion.
8. `VALIDATION_RULES.md`: Toàn bộ mã lỗi và cảnh báo.
9. `CHANGELOG.md`: Những thay đổi giữa v2.0 và phiên bản mới.

Trong tài liệu phải phân biệt rõ:

- `SUPPORTED`: Đã triển khai và kiểm thử render thực tế.
- `PARTIALLY_SUPPORTED`: Đã triển khai một phần, có giới hạn.
- `PROPOSED`: Chưa triển khai.
- `UNSUPPORTED`: Không thể thực thi với kiến trúc hoặc tài nguyên hiện tại.

Không được chuyển một tính năng sang SUPPORTED chỉ vì đã thêm cú pháp vào parser.

---

# 10. PHẠM VI KHÔNG ĐƯỢC THỰC HIỆN TRONG PHASE 1

Để tập trung nguồn lực cho Engine, tuyệt đối chưa thực hiện các nội dung sau:

- Không bổ sung bối cảnh 3D mới.
- Không tạo thêm thư viện Theme Pack.
- Không mở rộng danh sách nhân vật.
- Không bổ sung hàng loạt vật thể 3D.
- Không bổ sung hàng loạt đạo cụ IK.
- Không làm lại toàn bộ giao diện Studio.
- Không thay đổi phong cách thiết kế giao diện.
- Không thay thế các model 3D hiện đang hoạt động tốt.
- Không phát triển module quản lý tài nguyên mới khi chưa cần thiết cho Engine.

Giữ nguyên 17 bối cảnh hiện tại để dùng làm môi trường kiểm thử.

Các bối cảnh mới như:
- `kitchen_home`
- `living_room_modern`
- `rice_field_farm`
- `workshop_garage`
- `hospital_clinic`
- `train_station`
- `underwater_reef`
- `city_street_day`
- `park_garden`
- `mountain_pass`

Chỉ được đưa vào giai đoạn mở rộng thư viện sau này.

---

# 11. ĐIỀU KIỆN NGHIỆM THU

Phase 1 chỉ được coi là hoàn thành khi:

- Parser hỗ trợ đầy đủ cú pháp mới đã công bố.
- Animation mới được thực thi trên model phù hợp.
- IK và tương tác vật thể hoạt động thực tế.
- State Manager quản lý chính xác trạng thái nhân vật và vật thể.
- Mood và Emotion được thể hiện bằng animation thực tế khi rig hỗ trợ.
- Camera mới thực hiện được chuyển động.
- Weather và Lighting tạo ra thay đổi thực tế trên hình ảnh render.
- Crowd có thể thực hiện các hành động đồng thời.
- Linter kiểm tra được những lỗi mới.
- Kịch bản cũ vẫn chạy.
- Bộ kiểm thử đạt yêu cầu.
- Tài liệu được cập nhật đầy đủ.

Nếu một chức năng không thể triển khai đầy đủ do thiếu animation clip, rig, model hoặc giới hạn kỹ thuật, phải nêu rõ:

1. Chức năng nào bị giới hạn.
2. Nguyên nhân.
3. Những phần nào đã hoàn thành.
4. Những tài nguyên hoặc thay đổi nào còn cần thiết.
5. Phương án xử lý tiếp theo.

Không được đánh dấu hoàn thành giả tạo.

---

# 12. BÁO CÁO KẾT QUẢ

Khi hoàn thành, báo cáo theo cấu trúc:

### A. Tổng quan
- Engine trước nâng cấp.
- Engine sau nâng cấp.
- Những thay đổi quan trọng.

### B. Danh sách tính năng
| Module | Trạng thái | Đã kiểm thử | Giới hạn |
|---|---|---|---|

### C. Các file đã sửa
Liệt kê đường dẫn và chức năng từng file.

### D. Kiểm thử
- Unit test.
- Integration test.
- Regression test.
- Render test.
- Performance test.

### E. Tính năng chưa hoàn thành
Nêu nguyên nhân, không che giấu giới hạn.

### F. Hướng dẫn sử dụng
Cung cấp các đoạn `script.md` minh họa chạy thực tế cho những chức năng mới.

### G. Đề xuất giai đoạn tiếp theo
Chỉ sau khi Engine được kiểm chứng mới chuyển sang mở rộng Theme Packs và thư viện bối cảnh.

---

**YÊU CẦU CUỐI CÙNG**

Hãy bắt đầu bằng việc kiểm tra toàn bộ repository và xác định kiến trúc thực tế.

Sau khi audit, lập danh sách công việc theo mức độ ưu tiên rồi triển khai từng module, kiểm thử và sửa lỗi trước khi chuyển sang module tiếp theo.

Không tự ý thay đổi phạm vi dự án.

Mục tiêu cuối cùng là xây dựng một Studio 3D có khả năng diễn xuất linh hoạt, tương tác vật thể tự nhiên, điều khiển camera chuyên nghiệp và môi trường sống động, sẵn sàng tiếp nhận nhiều Theme Pack khác nhau trong các giai đoạn sau.

**Ưu tiên chất lượng Engine và khả năng render thực tế hơn số lượng tính năng được khai báo.**