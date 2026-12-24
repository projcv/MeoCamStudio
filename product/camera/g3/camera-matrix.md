# GĐ0 — Camera Matrix Baseline Report (37 Scenes)

Total canonical scenes evaluated: **37**

## 1. Framing Height Ratio (Standing, 9:16 vs 16:9 — R22)

| Framing | Aspect | Actors | Mean Subject H/Frame | Min | Max | Wall Clamp % |
|---|---|---:|---:|---:|---:|---:|
| extreme_close_up | 9x16 | 1 | 1.718 | 1.7 | 1.998 | 0% |
| close_up | 9x16 | 1 | 1.29 | 1.284 | 1.349 | 0% |
| medium_close_up | 9x16 | 1 | 1.184 | 1.172 | 1.391 | 0% |
| medium_shot | 9x16 | 1 | 1.102 | 1.093 | 1.184 | 0% |
| full_body | 9x16 | 1 | 0.788 | 0.761 | 0.935 | 0% |
| two_shot | 9x16 | 2 | 0.741 | 0.525 | 1.635 | 0% |
| group_shot | 9x16 | 4 | 0.662 | 0.484 | 1.436 | 0% |
| wide_shot | 9x16 | 1 | 0.435 | 0.304 | 0.688 | 0% |
| extreme_close_up | 16x9 | 1 | 2.295 | 2.258 | 2.371 | 0% |
| close_up | 16x9 | 1 | 1.384 | 1.35 | 1.431 | 0% |
| medium_close_up | 16x9 | 1 | 1.432 | 1.423 | 1.501 | 0% |
| medium_shot | 16x9 | 1 | 1.178 | 1.139 | 1.206 | 0% |
| full_body | 16x9 | 1 | 0.793 | 0.765 | 0.979 | 0% |
| two_shot | 16x9 | 2 | 0.816 | 0.627 | 1.439 | 0% |
| group_shot | 16x9 | 4 | 0.697 | 0.515 | 1.488 | 0% |
| wide_shot | 16x9 | 1 | 0.477 | 0.347 | 0.729 | 0% |

## 2. Intent Height Ratio & 4s Displacement (R23)

| Intent | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) | Wall Clamp % |
|---|---|---:|---:|---:|
| establishing_wide | 9x16 | 0.585 | 0.405 | 0% |
| readable_action | 9x16 | 0.591 | 0.35 | 0% |
| reaction | 9x16 | 0.843 | 0.3 | 0% |
| insert | 9x16 | 0.943 | 0.3 | 0% |
| reveal_pullback | 9x16 | 0.566 | 1.886 | 0% |
| orbit | 9x16 | 0.569 | 3.412 | 0% |
| ots | 9x16 | 1.313 | 0.318 | 0% |
| low_angle | 9x16 | 0.602 | 0.383 | 0% |
| high_angle | 9x16 | 0.547 | 0.384 | 0% |
| establishing_wide | 16x9 | 0.484 | 0.361 | 0% |
| readable_action | 16x9 | 0.647 | 0.35 | 0% |
| reaction | 16x9 | 0.959 | 0.3 | 0% |
| insert | 16x9 | 1.074 | 0.3 | 0% |
| reveal_pullback | 16x9 | 0.609 | 1.778 | 0% |
| orbit | 16x9 | 0.621 | 3.094 | 0% |
| ots | 16x9 | 1.813 | 0.33 | 0% |
| low_angle | 16x9 | 0.669 | 0.383 | 0% |
| high_angle | 16x9 | 0.582 | 0.362 | 0% |

## 3. OTS Two-Actor Foreground Coverage (R18 / R24)

- **9:16**: **0/37** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **0%**).
- **16:9**: **0/37** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **0.52%**).

## 4. Camera Modes & Moves (10-Scene Sample)

| Kind | Name | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) |
|---|---|---|---:|---:|
| cam_mode | standard | 9x16 | 0.589 | 0.35 |
| cam_mode | interior | 9x16 | 2.757 | 0.35 |
| cam_mode | pov | 9x16 | 0 | 0.342 |
| cam_mode | macro | 9x16 | 5.862 | 0.315 |
| move | static | 9x16 | 0.589 | 0.35 |
| move | dolly_in | 9x16 | 0.621 | 0.525 |
| move | dolly_out | 9x16 | 0.572 | 0.366 |
| move | pan_right | 9x16 | 0.584 | 0.136 |
| move | tilt_up | 9x16 | 0.583 | 0 |
| move | orbit | 9x16 | 0.568 | 3.286 |
| move | crane_up | 9x16 | 0.554 | 1.206 |
| cam_mode | standard | 16x9 | 0.646 | 0.35 |
| cam_mode | interior | 16x9 | 3.472 | 0.35 |
| cam_mode | pov | 16x9 | 0 | 0.342 |
| cam_mode | macro | 16x9 | 7.344 | 0.315 |
| move | static | 16x9 | 0.646 | 0.35 |
| move | dolly_in | 16x9 | 0.683 | 0.525 |
| move | dolly_out | 16x9 | 0.622 | 0.421 |
| move | pan_right | 16x9 | 0.646 | 0.141 |
| move | tilt_up | 16x9 | 0.644 | 0 |
| move | orbit | 16x9 | 0.619 | 2.98 |
| move | crane_up | 16x9 | 0.605 | 1.163 |

## 5. Contact Sheets

- `product/camera/g3/camera-matrix-framings-9x16.png`
- `product/camera/g3/camera-matrix-framings-16x9.png`
- `product/camera/g3/camera-matrix-intents-9x16.png`
- `product/camera/g3/camera-matrix-ots-9x16.png`
