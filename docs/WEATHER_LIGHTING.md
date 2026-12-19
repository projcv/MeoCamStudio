# Weather & Lighting Engine (`@weather` & `@lighting`)

## 1. Hệ thống Thời tiết 3D (`WeatherController3D`)

Triển khai tại `studio-core/src/engine/environment/WeatherController3D.ts`.

### Cú pháp
```markdown
@weather <type> [intensity=0..1] [wind=0..1] [wind_dir=0..360] [fog=0..1] [cloud=0..1] [duration=2.0]
```

### 7 loại thời tiết (`SUPPORTED`)
| Loại | Thực thi 3D |
|---|---|
| `clear` | Tắt hạt thời tiết, khôi phục sương mù & màu nền gốc của cảnh |
| `rain` | Hạt mưa nghiêng theo `wind` & `wind_dir` bằng `InstancedMesh`, giảm nhẹ độ sáng nền & tăng sương mù |
| `storm` | Mưa dày tốc độ cao + gió mạnh + sấm chớp xác định (`lightningLight`) nhấp nháy theo hàm sóng deterministic |
| `fog` | Tăng mật độ `THREE.FogExp2` mượt theo `fog` / `intensity`, làm dịu màu hậu cảnh |
| `snow` | Bông tuyết rơi chậm đung đưa ngang theo gió bằng `InstancedMesh` |
| `wind` | Lá bay xoáy theo hướng gió bằng `InstancedMesh` |
| `cloudy` | Phủ tông mây dịu cho nền trời và sương mù mà không phát hạt rơi |

### Hiệu năng & Giới hạn hạt theo `QualityTier`
- `low`: tối đa **80** hạt · `mid`: tối đa **220** hạt · `high`: tối đa **450** hạt.
- Mỗi loại hạt chỉ tốn **1 draw call** (`InstancedMesh`), có hàm `reset()` và `dispose()` giải phóng sạch bộ nhớ GPU.

---

## 2. Hệ thống Ánh sáng 3D (`LightingController3D`)

Triển khai tại `studio-core/src/engine/environment/LightingController3D.ts`, hoạt động đồng nhất trên cả **V2 `LightingRig3D`** và **V3 `BuiltSceneV3`**.

### Cú pháp
```markdown
@lighting <preset> [intensity=0.2..2.5] [temp=2000..10000] [color=#rrggbb] [direction=left|right|front|back|top] [duration=1.2]
```

### 10 Lighting Presets (`SUPPORTED`)
`daylight` (5600K), `sunset` (3200K), `sunrise` (3600K), `night` (7600K), `moonlight` (8200K), `warm_indoor` (3100K), `cool_indoor` (6200K), `dramatic` (4200K), `neon` (6800K), `storm_dark` (7200K).

### Nhiệt độ màu Kelvin & Chuyển mượt
- Hàm `kelvinToColor(kelvin)` chuyển đổi chính xác từ 1800K (vàng cam ấm) → 5600K (trắng trung tính) → 10000K (xanh lạnh).
- Nội suy smoothstep từ baseline của cảnh sang preset đích trong `duration_sec`, đảm bảo xác định ở mọi khung hình khi tua timeline hoặc xuất video.
- Tự động reset về baseline gốc khi đổi `## @scene`.
