# GĐ0 — Camera Matrix Baseline Report (37 Scenes)

Total canonical scenes evaluated: **37**

## 1. Framing Height Ratio (Standing, 9:16 vs 16:9 — R22)

| Framing | Aspect | Actors | Mean Subject H/Frame | Min | Max | Wall Clamp % |
|---|---|---:|---:|---:|---:|---:|
| extreme_close_up | 9x16 | 1 | 0.998 | 0.884 | 1.064 | 0% |
| close_up | 9x16 | 1 | 0.756 | 0.704 | 0.809 | 0% |
| medium_close_up | 9x16 | 1 | 0.645 | 0.619 | 0.838 | 0% |
| medium_shot | 9x16 | 1 | 0.589 | 0.524 | 0.868 | 0% |
| full_body | 9x16 | 1 | 0.557 | 0.461 | 0.889 | 0% |
| two_shot | 9x16 | 2 | 0.531 | 0.417 | 1.057 | 0% |
| group_shot | 9x16 | 4 | 0.493 | 0.338 | 1.18 | 0% |
| wide_shot | 9x16 | 1 | 0.534 | 0.365 | 0.914 | 0% |
| extreme_close_up | 16x9 | 1 | 1.147 | 1.012 | 1.201 | 0% |
| close_up | 16x9 | 1 | 0.862 | 0.814 | 0.886 | 0% |
| medium_close_up | 16x9 | 1 | 0.73 | 0.7 | 0.888 | 0% |
| medium_shot | 16x9 | 1 | 0.639 | 0.605 | 0.919 | 0% |
| full_body | 16x9 | 1 | 0.59 | 0.528 | 0.939 | 0% |
| two_shot | 16x9 | 2 | 0.57 | 0.48 | 1.434 | 0% |
| group_shot | 16x9 | 4 | 0.514 | 0.387 | 1.359 | 0% |
| wide_shot | 16x9 | 1 | 0.547 | 0.427 | 0.985 | 0% |

## 2. Intent Height Ratio & 4s Displacement (R23)

| Intent | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) | Wall Clamp % |
|---|---|---:|---:|---:|
| establishing_wide | 9x16 | 0.511 | 0.199 | 0% |
| readable_action | 9x16 | 0.571 | 0.204 | 0% |
| reaction | 9x16 | 0.658 | 0.185 | 0% |
| insert | 9x16 | 0.691 | 0.18 | 0% |
| reveal_pullback | 9x16 | 0.628 | 1.916 | 0% |
| orbit | 9x16 | 0.562 | 3.344 | 0% |
| ots | 9x16 | 0.572 | 0.194 | 0% |
| low_angle | 9x16 | 0.579 | 0.195 | 0% |
| high_angle | 9x16 | 0.516 | 0.202 | 0% |
| establishing_wide | 16x9 | 0.539 | 0.188 | 0% |
| readable_action | 16x9 | 0.611 | 0.19 | 0% |
| reaction | 16x9 | 0.754 | 0.169 | 0% |
| insert | 16x9 | 0.795 | 0.165 | 0% |
| reveal_pullback | 16x9 | 0.667 | 1.807 | 0% |
| orbit | 16x9 | 0.597 | 3.084 | 0% |
| ots | 16x9 | 0.633 | 0.174 | 0% |
| low_angle | 16x9 | 0.632 | 0.177 | 0% |
| high_angle | 16x9 | 0.562 | 0.189 | 0% |

## 3. OTS Two-Actor Foreground Coverage (R18 / R24)

- **9:16**: **1/37** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **7.78%**).
- **16:9**: **1/37** scenes have foreground actor closer than speaker with body bbox > 25% of frame (mean bbox area: **6.48%**).

## 4. Camera Modes & Moves (10-Scene Sample)

| Kind | Name | Aspect | Mean Subject H/Frame | Mean 4s Disp (m) |
|---|---|---|---:|---:|
| cam_mode | standard | 9x16 | 0.57 | 0.201 |
| cam_mode | interior | 9x16 | 2.597 | 0.035 |
| cam_mode | pov | 9x16 | 0 | 0.05 |
| cam_mode | macro | 9x16 | 5.798 | 0.021 |
| move | static | 9x16 | 0.57 | 0.201 |
| move | dolly_in | 9x16 | 0.594 | 0.525 |
| move | dolly_out | 9x16 | 0.549 | 0.351 |
| move | pan_right | 9x16 | 0.559 | 0.133 |
| move | tilt_up | 9x16 | 0.558 | 0 |
| move | orbit | 9x16 | 0.561 | 3.292 |
| move | crane_up | 9x16 | 0.532 | 1.227 |
| cam_mode | standard | 16x9 | 0.607 | 0.186 |
| cam_mode | interior | 16x9 | 3.393 | 0.031 |
| cam_mode | pov | 16x9 | 0 | 0.05 |
| cam_mode | macro | 16x9 | 7.181 | 0.017 |
| move | static | 16x9 | 0.607 | 0.186 |
| move | dolly_in | 16x9 | 0.634 | 0.525 |
| move | dolly_out | 16x9 | 0.583 | 0.357 |
| move | pan_right | 16x9 | 0.601 | 0.137 |
| move | tilt_up | 16x9 | 0.6 | 0 |
| move | orbit | 16x9 | 0.593 | 2.952 |
| move | crane_up | 16x9 | 0.564 | 1.249 |

## 5. Contact Sheets

- `product/baseline/g0/camera-matrix-framings-9x16.png`
- `product/baseline/g0/camera-matrix-framings-16x9.png`
- `product/baseline/g0/camera-matrix-intents-9x16.png`
- `product/baseline/g0/camera-matrix-ots-9x16.png`
