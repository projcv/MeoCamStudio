# K10 — Camera V3 Automated QA Report (K-G1…K-G12)

## Gate Summary

| Gate | Check | Value | Threshold | Status | Detail |
|---|---|---|---|---|---|
| K-G1 | Focus trong vùng an toàn 10% & đầu trọn khung | 192/192 | 100% | PASS | All 192 cells passed |
| K-G2 | Đường mắt 0.28–0.40 & headroom 4–14% | 192/192 | 100% | PASS | All 192 cells passed |
| K-G3 | Tỷ lệ chủ thể chiếm khung (±8%) | 192/192 | ±8% | PASS | All 192 cells passed |
| K-G4 | Va chạm camera >= 0.35m, không cắt near | 0 lỗi / 192 | 0 lỗi | PASS | All 192 cells passed |
| K-G5 | Mặt chủ thể thấy >= 95% (trừ fgOccluder) | 192/192 | 100% | PASS | All 192 cells passed |
| K-G6 | Luật trục 180° | 0 vi phạm | 0 vi phạm | PASS | Dev-CameraLogicDemo (12 shots) |
| K-G7 | Luật 30° / đổi cỡ cảnh | 0 vi phạm | 0 vi phạm | PASS | 11 shot pairs audited |
| K-G8 | Giới hạn tốc độ / jerk / easing / settle | 15/15 moves | 0 vi phạm | PASS | All 15 moves pass velocity/accel/jerk/settle |
| K-G9 | Chuyển cảnh hợp lệ & shot thiết lập đầu cảnh | 0 vi phạm | 0 vi phạm | PASS | cut, dissolve(8f), fade(16f), reveal_pullback(24f), whip_pan(8f) |
| K-G10 | Cả 16:9 và 9:16 pass K-G1…K-G5 | 192/192 | 100% | PASS | 6 scenes × 16 presets × 2 aspects |
| K-G11 | Tất định (băm keyframe + chuỗi shot) | b0c57a63 | 100% khớp | PASS | Run1=b0c57a63, Run2=b0c57a63 |
| K-G12 | FOV trong khoảng cho phép của scale | 192/192 | 100% | PASS | All 192 cells passed |

## Preset × Scene × Aspect Matrix (6 × 16 × 2 = 192 cells)

| Scene | Preset | Aspect | FOV | Clearance | Collision Step | K-G1..5 & K-G12 |
|---|---|---|---:|---:|---|---|
| old_study | slot_wide_overview | 16:9 | 44° | 3.17m | wall_cutaway | PASS |
| old_study | slot_wide_overview | 9:16 | 44° | 3.17m | wall_cutaway | PASS |
| old_study | slot_desk_medium | 16:9 | 35° | 0.58m | clear_initial | PASS |
| old_study | slot_desk_medium | 9:16 | 35° | 0.58m | clear_initial | PASS |
| old_study | slot_ots_window | 16:9 | 32° | 1.44m | clear_initial | PASS |
| old_study | slot_ots_window | 9:16 | 32° | 1.44m | clear_initial | PASS |
| old_study | slot_expression_cu | 16:9 | 29° | 0.40m | clear_initial | PASS |
| old_study | slot_expression_cu | 9:16 | 31.09° | 0.38m | fov_boost_step_in | PASS |
| old_study | low_hero | 16:9 | 40.88° | 0.69m | azimuth_sweep | PASS |
| old_study | low_hero | 9:16 | 40.88° | 0.69m | azimuth_sweep | PASS |
| old_study | high_overview | 16:9 | 44° | 4.52m | wall_cutaway | PASS |
| old_study | high_overview | 9:16 | 44° | 4.52m | wall_cutaway | PASS |
| old_study | profile_two_shot | 16:9 | 35° | 0.74m | clear_initial | PASS |
| old_study | profile_two_shot | 9:16 | 35° | 0.74m | clear_initial | PASS |
| old_study | ots_A | 16:9 | 31° | 0.41m | clear_initial | PASS |
| old_study | ots_A | 9:16 | 31° | 0.41m | clear_initial | PASS |
| old_study | ots_B | 16:9 | 31° | 1.51m | clear_initial | PASS |
| old_study | ots_B | 9:16 | 31° | 1.51m | clear_initial | PASS |
| old_study | insert_prop | 16:9 | 28° | 0.50m | clear_initial | PASS |
| old_study | insert_prop | 9:16 | 28° | 0.72m | clear_initial | PASS |
| old_study | pov | 16:9 | 36° | 0.64m | clear_initial | PASS |
| old_study | pov | 9:16 | 36° | 0.64m | clear_initial | PASS |
| old_study | doorway_push_through | 16:9 | 39° | 1.41m | clear_initial | PASS |
| old_study | doorway_push_through | 9:16 | 39° | 1.41m | clear_initial | PASS |
| old_study | window_look_out | 16:9 | 32° | 0.50m | clear_initial | PASS |
| old_study | window_look_out | 9:16 | 32° | 0.50m | clear_initial | PASS |
| old_study | establishing_exterior | 16:9 | 48° | 20.00m | wall_cutaway | PASS |
| old_study | establishing_exterior | 9:16 | 48° | 20.00m | wall_cutaway | PASS |
| old_study | crowd_wide | 16:9 | 44° | 3.28m | wall_cutaway | PASS |
| old_study | crowd_wide | 9:16 | 44° | 3.28m | wall_cutaway | PASS |
| old_study | reaction_cu | 16:9 | 28° | 1.35m | clear_initial | PASS |
| old_study | reaction_cu | 9:16 | 28° | 1.34m | clear_initial | PASS |
| corridor_night | slot_wide_overview | 16:9 | 48.73° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | slot_wide_overview | 9:16 | 48.73° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | slot_desk_medium | 16:9 | 42.43° | 0.36m | azimuth_sweep | PASS |
| corridor_night | slot_desk_medium | 9:16 | 42.43° | 0.36m | azimuth_sweep | PASS |
| corridor_night | slot_ots_window | 16:9 | 38.37° | 0.36m | azimuth_sweep | PASS |
| corridor_night | slot_ots_window | 9:16 | 38.37° | 0.36m | azimuth_sweep | PASS |
| corridor_night | slot_expression_cu | 16:9 | 29° | 0.39m | clear_initial | PASS |
| corridor_night | slot_expression_cu | 9:16 | 31.08° | 0.38m | fov_boost_step_in | PASS |
| corridor_night | low_hero | 16:9 | 40.23° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | low_hero | 9:16 | 40.23° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | high_overview | 16:9 | 50.04° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | high_overview | 9:16 | 50.04° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | profile_two_shot | 16:9 | 43.57° | 0.36m | azimuth_sweep | PASS |
| corridor_night | profile_two_shot | 9:16 | 43° | 0.36m | azimuth_sweep | PASS |
| corridor_night | ots_A | 16:9 | 33.22° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | ots_A | 9:16 | 33.22° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | ots_B | 16:9 | 35.23° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | ots_B | 9:16 | 35.23° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | insert_prop | 16:9 | 28.78° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | insert_prop | 9:16 | 29.27° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | pov | 16:9 | 36° | 0.77m | clear_initial | PASS |
| corridor_night | pov | 9:16 | 36° | 0.77m | clear_initial | PASS |
| corridor_night | doorway_push_through | 16:9 | 40.77° | 0.63m | fov_boost_step_in | PASS |
| corridor_night | doorway_push_through | 9:16 | 40.77° | 0.63m | fov_boost_step_in | PASS |
| corridor_night | window_look_out | 16:9 | 33.31° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | window_look_out | 9:16 | 33.31° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | establishing_exterior | 16:9 | 48° | 20.00m | wall_cutaway | PASS |
| corridor_night | establishing_exterior | 9:16 | 48° | 20.00m | wall_cutaway | PASS |
| corridor_night | crowd_wide | 16:9 | 50.38° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | crowd_wide | 9:16 | 50.38° | 0.36m | fov_boost_step_in | PASS |
| corridor_night | reaction_cu | 16:9 | 32.34° | 0.48m | fov_boost_step_in | PASS |
| corridor_night | reaction_cu | 9:16 | 35.03° | 0.47m | fov_boost_step_in | PASS |
| alley_fog | slot_wide_overview | 16:9 | 44° | 0.66m | azimuth_sweep | PASS |
| alley_fog | slot_wide_overview | 9:16 | 44° | 0.66m | azimuth_sweep | PASS |
| alley_fog | slot_desk_medium | 16:9 | 35° | 0.65m | clear_initial | PASS |
| alley_fog | slot_desk_medium | 9:16 | 35° | 0.65m | clear_initial | PASS |
| alley_fog | slot_ots_window | 16:9 | 32° | 0.84m | clear_initial | PASS |
| alley_fog | slot_ots_window | 9:16 | 32° | 0.84m | clear_initial | PASS |
| alley_fog | slot_expression_cu | 16:9 | 29° | 1.11m | clear_initial | PASS |
| alley_fog | slot_expression_cu | 9:16 | 29° | 0.88m | clear_initial | PASS |
| alley_fog | low_hero | 16:9 | 40.63° | 0.75m | fov_boost_step_in | PASS |
| alley_fog | low_hero | 9:16 | 40.63° | 0.75m | fov_boost_step_in | PASS |
| alley_fog | high_overview | 16:9 | 44° | 1.31m | azimuth_sweep | PASS |
| alley_fog | high_overview | 9:16 | 44° | 1.31m | azimuth_sweep | PASS |
| alley_fog | profile_two_shot | 16:9 | 35° | 0.60m | azimuth_sweep | PASS |
| alley_fog | profile_two_shot | 9:16 | 35° | 0.60m | azimuth_sweep | PASS |
| alley_fog | ots_A | 16:9 | 31° | 0.87m | clear_initial | PASS |
| alley_fog | ots_A | 9:16 | 31° | 0.87m | clear_initial | PASS |
| alley_fog | ots_B | 16:9 | 31° | 0.84m | clear_initial | PASS |
| alley_fog | ots_B | 9:16 | 31° | 0.84m | clear_initial | PASS |
| alley_fog | insert_prop | 16:9 | 28° | 0.86m | azimuth_sweep | PASS |
| alley_fog | insert_prop | 9:16 | 28° | 0.93m | azimuth_sweep | PASS |
| alley_fog | pov | 16:9 | 36° | 1.16m | clear_initial | PASS |
| alley_fog | pov | 9:16 | 36° | 1.16m | clear_initial | PASS |
| alley_fog | doorway_push_through | 16:9 | 41.69° | 0.58m | fov_boost_step_in | PASS |
| alley_fog | doorway_push_through | 9:16 | 41.69° | 0.58m | fov_boost_step_in | PASS |
| alley_fog | window_look_out | 16:9 | 32° | 0.76m | clear_initial | PASS |
| alley_fog | window_look_out | 9:16 | 32° | 0.76m | clear_initial | PASS |
| alley_fog | establishing_exterior | 16:9 | 48° | 1.31m | azimuth_sweep | PASS |
| alley_fog | establishing_exterior | 9:16 | 48° | 1.31m | azimuth_sweep | PASS |
| alley_fog | crowd_wide | 16:9 | 44° | 0.77m | azimuth_sweep | PASS |
| alley_fog | crowd_wide | 9:16 | 44° | 0.77m | azimuth_sweep | PASS |
| alley_fog | reaction_cu | 16:9 | 28° | 1.11m | clear_initial | PASS |
| alley_fog | reaction_cu | 9:16 | 28° | 1.03m | clear_initial | PASS |
| village_yard | slot_wide_overview | 16:9 | 44° | 1.83m | clear_initial | PASS |
| village_yard | slot_wide_overview | 9:16 | 44° | 1.83m | clear_initial | PASS |
| village_yard | slot_desk_medium | 16:9 | 35° | 1.59m | clear_initial | PASS |
| village_yard | slot_desk_medium | 9:16 | 35° | 1.59m | clear_initial | PASS |
| village_yard | slot_ots_window | 16:9 | 32° | 1.59m | clear_initial | PASS |
| village_yard | slot_ots_window | 9:16 | 32° | 1.59m | clear_initial | PASS |
| village_yard | slot_expression_cu | 16:9 | 29° | 1.54m | clear_initial | PASS |
| village_yard | slot_expression_cu | 9:16 | 29° | 1.54m | clear_initial | PASS |
| village_yard | low_hero | 16:9 | 38° | 1.20m | clear_initial | PASS |
| village_yard | low_hero | 9:16 | 38° | 1.20m | clear_initial | PASS |
| village_yard | high_overview | 16:9 | 44° | 2.62m | clear_initial | PASS |
| village_yard | high_overview | 9:16 | 44° | 2.62m | clear_initial | PASS |
| village_yard | profile_two_shot | 16:9 | 35° | 1.56m | clear_initial | PASS |
| village_yard | profile_two_shot | 9:16 | 35° | 1.56m | clear_initial | PASS |
| village_yard | ots_A | 16:9 | 31° | 1.59m | clear_initial | PASS |
| village_yard | ots_A | 9:16 | 31° | 1.59m | clear_initial | PASS |
| village_yard | ots_B | 16:9 | 31° | 1.59m | clear_initial | PASS |
| village_yard | ots_B | 9:16 | 31° | 1.59m | clear_initial | PASS |
| village_yard | insert_prop | 16:9 | 28° | 0.65m | clear_initial | PASS |
| village_yard | insert_prop | 9:16 | 28° | 0.81m | clear_initial | PASS |
| village_yard | pov | 16:9 | 36° | 1.55m | clear_initial | PASS |
| village_yard | pov | 9:16 | 36° | 1.55m | clear_initial | PASS |
| village_yard | doorway_push_through | 16:9 | 39° | 1.61m | clear_initial | PASS |
| village_yard | doorway_push_through | 9:16 | 39° | 1.61m | clear_initial | PASS |
| village_yard | window_look_out | 16:9 | 32° | 1.57m | clear_initial | PASS |
| village_yard | window_look_out | 9:16 | 32° | 1.57m | clear_initial | PASS |
| village_yard | establishing_exterior | 16:9 | 54.74° | 2.52m | fov_boost_step_in | PASS |
| village_yard | establishing_exterior | 9:16 | 54.74° | 2.52m | fov_boost_step_in | PASS |
| village_yard | crowd_wide | 16:9 | 44° | 1.89m | clear_initial | PASS |
| village_yard | crowd_wide | 9:16 | 44° | 1.89m | clear_initial | PASS |
| village_yard | reaction_cu | 16:9 | 28° | 1.54m | clear_initial | PASS |
| village_yard | reaction_cu | 9:16 | 28° | 1.55m | clear_initial | PASS |
| market_edge | slot_wide_overview | 16:9 | 46.96° | 0.93m | fov_boost_step_in | PASS |
| market_edge | slot_wide_overview | 9:16 | 46.96° | 0.93m | fov_boost_step_in | PASS |
| market_edge | slot_desk_medium | 16:9 | 35° | 1.16m | clear_initial | PASS |
| market_edge | slot_desk_medium | 9:16 | 35° | 1.16m | clear_initial | PASS |
| market_edge | slot_ots_window | 16:9 | 32° | 1.07m | clear_initial | PASS |
| market_edge | slot_ots_window | 9:16 | 32° | 1.07m | clear_initial | PASS |
| market_edge | slot_expression_cu | 16:9 | 29° | 1.54m | clear_initial | PASS |
| market_edge | slot_expression_cu | 9:16 | 29° | 1.54m | clear_initial | PASS |
| market_edge | low_hero | 16:9 | 38° | 1.20m | clear_initial | PASS |
| market_edge | low_hero | 9:16 | 38° | 1.20m | clear_initial | PASS |
| market_edge | high_overview | 16:9 | 44° | 0.48m | clear_initial | PASS |
| market_edge | high_overview | 9:16 | 44° | 0.48m | clear_initial | PASS |
| market_edge | profile_two_shot | 16:9 | 40.27° | 1.25m | fov_boost_step_in | PASS |
| market_edge | profile_two_shot | 9:16 | 40.27° | 1.25m | fov_boost_step_in | PASS |
| market_edge | ots_A | 16:9 | 31° | 1.54m | clear_initial | PASS |
| market_edge | ots_A | 9:16 | 31° | 1.54m | clear_initial | PASS |
| market_edge | ots_B | 16:9 | 31° | 1.32m | clear_initial | PASS |
| market_edge | ots_B | 9:16 | 31° | 1.32m | clear_initial | PASS |
| market_edge | insert_prop | 16:9 | 35.03° | 0.68m | fov_boost_step_in | PASS |
| market_edge | insert_prop | 9:16 | 28° | 0.61m | azimuth_sweep | PASS |
| market_edge | pov | 16:9 | 36° | 1.24m | clear_initial | PASS |
| market_edge | pov | 9:16 | 36° | 1.24m | clear_initial | PASS |
| market_edge | doorway_push_through | 16:9 | 39° | 1.05m | clear_initial | PASS |
| market_edge | doorway_push_through | 9:16 | 39° | 1.05m | clear_initial | PASS |
| market_edge | window_look_out | 16:9 | 32° | 0.69m | clear_initial | PASS |
| market_edge | window_look_out | 9:16 | 32° | 0.69m | clear_initial | PASS |
| market_edge | establishing_exterior | 16:9 | 48° | 4.58m | azimuth_sweep | PASS |
| market_edge | establishing_exterior | 9:16 | 48° | 4.58m | azimuth_sweep | PASS |
| market_edge | crowd_wide | 16:9 | 50.33° | 0.66m | fov_boost_step_in | PASS |
| market_edge | crowd_wide | 9:16 | 50.33° | 0.66m | fov_boost_step_in | PASS |
| market_edge | reaction_cu | 16:9 | 28° | 1.24m | clear_initial | PASS |
| market_edge | reaction_cu | 9:16 | 28° | 1.09m | clear_initial | PASS |
| bedroom_old | slot_wide_overview | 16:9 | 44° | 2.98m | wall_cutaway | PASS |
| bedroom_old | slot_wide_overview | 9:16 | 44° | 2.98m | wall_cutaway | PASS |
| bedroom_old | slot_desk_medium | 16:9 | 35° | 0.50m | azimuth_sweep | PASS |
| bedroom_old | slot_desk_medium | 9:16 | 35° | 0.50m | azimuth_sweep | PASS |
| bedroom_old | slot_ots_window | 16:9 | 36.1° | 0.51m | azimuth_sweep | PASS |
| bedroom_old | slot_ots_window | 9:16 | 36.1° | 0.51m | azimuth_sweep | PASS |
| bedroom_old | slot_expression_cu | 16:9 | 37.91° | 0.38m | fov_boost_step_in | PASS |
| bedroom_old | slot_expression_cu | 9:16 | 37° | 0.38m | fov_boost_step_in | PASS |
| bedroom_old | low_hero | 16:9 | 38° | 2.08m | wall_cutaway | PASS |
| bedroom_old | low_hero | 9:16 | 38° | 2.08m | wall_cutaway | PASS |
| bedroom_old | high_overview | 16:9 | 44° | 4.54m | wall_cutaway | PASS |
| bedroom_old | high_overview | 9:16 | 44° | 4.54m | wall_cutaway | PASS |
| bedroom_old | profile_two_shot | 16:9 | 46° | 0.42m | azimuth_sweep | PASS |
| bedroom_old | profile_two_shot | 9:16 | 43° | 0.42m | azimuth_sweep | PASS |
| bedroom_old | ots_A | 16:9 | 38.22° | 0.38m | fov_boost_step_in | PASS |
| bedroom_old | ots_A | 9:16 | 38.22° | 0.38m | fov_boost_step_in | PASS |
| bedroom_old | ots_B | 16:9 | 31° | 0.48m | clear_initial | PASS |
| bedroom_old | ots_B | 9:16 | 31° | 0.48m | clear_initial | PASS |
| bedroom_old | insert_prop | 16:9 | 28° | 0.88m | clear_initial | PASS |
| bedroom_old | insert_prop | 9:16 | 30.02° | 0.87m | fov_boost_step_in | PASS |
| bedroom_old | pov | 16:9 | 36° | 0.55m | azimuth_sweep | PASS |
| bedroom_old | pov | 9:16 | 36° | 0.55m | azimuth_sweep | PASS |
| bedroom_old | doorway_push_through | 16:9 | 42.19° | 0.45m | azimuth_sweep | PASS |
| bedroom_old | doorway_push_through | 9:16 | 42.19° | 0.45m | azimuth_sweep | PASS |
| bedroom_old | window_look_out | 16:9 | 32° | 1.15m | wall_cutaway | PASS |
| bedroom_old | window_look_out | 9:16 | 32° | 1.15m | wall_cutaway | PASS |
| bedroom_old | establishing_exterior | 16:9 | 48° | 20.00m | wall_cutaway | PASS |
| bedroom_old | establishing_exterior | 9:16 | 48° | 20.00m | wall_cutaway | PASS |
| bedroom_old | crowd_wide | 16:9 | 44° | 3.58m | wall_cutaway | PASS |
| bedroom_old | crowd_wide | 9:16 | 44° | 3.58m | wall_cutaway | PASS |
| bedroom_old | reaction_cu | 16:9 | 30.02° | 0.57m | fov_boost_step_in | PASS |
| bedroom_old | reaction_cu | 9:16 | 32.34° | 0.57m | fov_boost_step_in | PASS |
