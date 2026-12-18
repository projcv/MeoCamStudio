# B0 — Legacy Scene Audit Report (Red Baseline)

Total views audited: **72** (6 scenes × 3 times × 4 legacy slots) + 360° orbit sweeps (step 10°).
- **L1 (Wall blocking / clearance < 0.35m or flat plane > 30%)**: 9 views
- **L2 (Void / clear-color leak > 0.5%)**: 12 views (+ 8 orbit angles)
- **L3 (Flat closed box / depth layers < 3)**: 39 views

| Scene | Time | Slot | void% | maxPlane% | minClearance(m) | depthLayers | Defect Flags |
|---|---|---|---:|---:|---:|---:|---|
| old_study | day | establishing_wide | 0% | 26.05% | 1.15 | 2 | L3 |
| old_study | day | desk_medium | 0% | 22.62% | 1.62 | 2 | L3 |
| old_study | day | window_ots | 0.864% | 23.7% | 0.71 | 2 | L2, L3 |
| old_study | day | hero_close | 0% | 36.17% | 1.55 | 2 | L1, L3 |
| old_study | dusk | establishing_wide | 0% | 26.05% | 1.15 | 2 | L3 |
| old_study | dusk | desk_medium | 0% | 22.62% | 1.62 | 2 | L3 |
| old_study | dusk | window_ots | 0.864% | 23.7% | 0.71 | 2 | L2, L3 |
| old_study | dusk | hero_close | 0% | 36.17% | 1.55 | 2 | L1, L3 |
| old_study | night | establishing_wide | 0% | 26.05% | 1.15 | 2 | L3 |
| old_study | night | desk_medium | 0% | 22.62% | 1.62 | 2 | L3 |
| old_study | night | window_ots | 0.864% | 23.7% | 0.71 | 2 | L2, L3 |
| old_study | night | hero_close | 0% | 36.17% | 1.55 | 2 | L1, L3 |
| corridor_night | day | corridor_deep | 0.451% | 18.53% | 1.58 | 2 | L3 |
| corridor_night | day | lamp_medium | 4.688% | 19.52% | 1.51 | 2 | L2, L3 |
| corridor_night | day | door_reveal | 0.985% | 30.84% | 1.25 | 2 | L1, L2, L3 |
| corridor_night | day | close_suspense | 0.065% | 24.78% | 1.52 | 2 | L3 |
| corridor_night | dusk | corridor_deep | 0.451% | 18.53% | 1.58 | 2 | L3 |
| corridor_night | dusk | lamp_medium | 4.688% | 19.52% | 1.51 | 2 | L2, L3 |
| corridor_night | dusk | door_reveal | 0.985% | 30.84% | 1.25 | 2 | L1, L2, L3 |
| corridor_night | dusk | close_suspense | 0.065% | 24.78% | 1.52 | 2 | L3 |
| corridor_night | night | corridor_deep | 0.451% | 18.53% | 1.58 | 2 | L3 |
| corridor_night | night | lamp_medium | 4.688% | 19.52% | 1.51 | 2 | L2, L3 |
| corridor_night | night | door_reveal | 0.985% | 30.84% | 1.25 | 2 | L1, L2, L3 |
| corridor_night | night | close_suspense | 0.065% | 24.78% | 1.52 | 2 | L3 |
| alley_fog | day | alley_wide | 0% | 0% | 1.95 | 6 | OK |
| alley_fog | day | lantern_medium | 0% | 0% | 1.25 | 5 | OK |
| alley_fog | day | dialogue_ots | 0% | 0% | 1.10 | 4 | OK |
| alley_fog | day | fog_close | 0% | 0% | 1.54 | 5 | OK |
| alley_fog | dusk | alley_wide | 0% | 0% | 1.95 | 6 | OK |
| alley_fog | dusk | lantern_medium | 0% | 0% | 1.25 | 5 | OK |
| alley_fog | dusk | dialogue_ots | 0% | 0% | 1.10 | 4 | OK |
| alley_fog | dusk | fog_close | 0% | 0% | 1.54 | 5 | OK |
| alley_fog | night | alley_wide | 0% | 0% | 1.95 | 6 | OK |
| alley_fog | night | lantern_medium | 0% | 0% | 1.25 | 5 | OK |
| alley_fog | night | dialogue_ots | 0% | 0% | 1.10 | 4 | OK |
| alley_fog | night | fog_close | 0% | 0% | 1.54 | 5 | OK |
| village_yard | day | yard_wide | 0% | 0% | 2.05 | 7 | OK |
| village_yard | day | porch_medium | 0% | 0% | 1.27 | 9 | OK |
| village_yard | day | tea_two_shot | 0% | 0% | 1.50 | 9 | OK |
| village_yard | day | sunset_close | 0% | 0% | 1.46 | 2 | L3 |
| village_yard | dusk | yard_wide | 0% | 0% | 2.05 | 7 | OK |
| village_yard | dusk | porch_medium | 0% | 0% | 1.27 | 9 | OK |
| village_yard | dusk | tea_two_shot | 0% | 0% | 1.50 | 9 | OK |
| village_yard | dusk | sunset_close | 0% | 0% | 1.46 | 2 | L3 |
| village_yard | night | yard_wide | 0% | 0% | 2.05 | 7 | OK |
| village_yard | night | porch_medium | 0% | 0% | 1.27 | 9 | OK |
| village_yard | night | tea_two_shot | 0% | 0% | 1.50 | 9 | OK |
| village_yard | night | sunset_close | 0% | 0% | 1.46 | 2 | L3 |
| market_edge | day | market_wide | 0% | 0% | 2.00 | 9 | OK |
| market_edge | day | stall_medium | 0% | 0% | 1.20 | 5 | OK |
| market_edge | day | bargain_ots | 0% | 0% | 1.40 | 6 | OK |
| market_edge | day | merchant_close | 0% | 0% | 1.54 | 5 | OK |
| market_edge | dusk | market_wide | 0% | 0% | 2.00 | 9 | OK |
| market_edge | dusk | stall_medium | 0% | 0% | 1.20 | 5 | OK |
| market_edge | dusk | bargain_ots | 0% | 0% | 1.40 | 6 | OK |
| market_edge | dusk | merchant_close | 0% | 0% | 1.54 | 5 | OK |
| market_edge | night | market_wide | 0% | 0% | 2.00 | 9 | OK |
| market_edge | night | stall_medium | 0% | 0% | 1.20 | 5 | OK |
| market_edge | night | bargain_ots | 0% | 0% | 1.40 | 6 | OK |
| market_edge | night | merchant_close | 0% | 0% | 1.54 | 5 | OK |
| bedroom_old | day | bedroom_wide | 0% | 26.09% | 1.06 | 2 | L3 |
| bedroom_old | day | bedside_medium | 0% | 25.11% | 1.33 | 2 | L3 |
| bedroom_old | day | quiet_ots | 1.438% | 20.64% | 0.91 | 2 | L2, L3 |
| bedroom_old | day | lamp_close | 0% | 47.13% | 1.52 | 2 | L1, L3 |
| bedroom_old | dusk | bedroom_wide | 0% | 26.09% | 1.06 | 2 | L3 |
| bedroom_old | dusk | bedside_medium | 0% | 25.11% | 1.33 | 2 | L3 |
| bedroom_old | dusk | quiet_ots | 1.438% | 20.64% | 0.91 | 2 | L2, L3 |
| bedroom_old | dusk | lamp_close | 0% | 47.13% | 1.52 | 2 | L1, L3 |
| bedroom_old | night | bedroom_wide | 0% | 26.09% | 1.06 | 2 | L3 |
| bedroom_old | night | bedside_medium | 0% | 25.11% | 1.33 | 2 | L3 |
| bedroom_old | night | quiet_ots | 1.438% | 20.64% | 0.91 | 2 | L2, L3 |
| bedroom_old | night | lamp_close | 0% | 47.13% | 1.52 | 2 | L1, L3 |
