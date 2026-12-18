# Scene & Camera V3 — Final Verification Report

## 1. Executive Summary

The **Méo Cam 3D Studio** Scene (`Xưởng Bối Cảnh Đóng Vỏ`) and Camera (`CameraRig3D` / `ShotRunner`) overhaul (tasks **B0–B8** and **K0–K10**) is complete and verified against all automated gates:

- **Scene V3 (`B-G1…B-G9`)**: **18/18** scene-time evaluations (6 canonical scenes × `day`/`dusk`/`night`) PASS, with **0%** clear-color/void leaks, **0%** opening aperture void leaks, **0** dressing violations across 1,200 seeded layouts (6 scenes × 200 seeds), and **18/18** still PNGs exported to `product/scene/<scene>_<time>.png`.
- **Camera V3 (`K-G1…K-G12`)**: **192/192** preset cells (6 scenes × 16 presets × 2 aspects `16:9` & `9:16`, solved independently) PASS, **480/480** collision stress tests resolve with `0` unresolved collisions, **15/15** camera moves pass velocity/acceleration/jerk/settle bounds, and the 12-shot `Dev-CameraLogicDemo` sequence renders deterministically (`hash = b0c57a63`, `0` continuity violations).
- **Studio UI & QA Preservation**: Scene V3, Camera V3 (4 UI slots + 12 cinematic presets), `StudioOrbitModeBar` (`Shot | FreeLook | Dollhouse`), Stage Mark selector, 16:9 / 9:16 toggle, composition overlay, and live `B-G1…B-G9` / `K-G1…K-G12` QA tabs are wired into the Studio UI while keeping all **21 existing episode QA gates (`G1–G21`)** intact.

---

## 2. Before vs. After (Red Baseline vs. V3)

| Metric | Legacy Baseline (`B0` / `K0`) | V3 Measured Result (`B8` / `K10`) |
|---|---|---|
| Wall blocking / flat plane > 30% (`L1`) | **9 / 72** views failed | **0 / 18** scenes failed (`maxPlane <= 19.69%`) |
| Void / clear-color leak > 0.5% (`L2`) | **12 / 72** views + **8** orbit angles failed | **0%** across all views & Dollhouse 360° sweeps |
| Flat closed box `< 3` depth layers (`L3`) | **39 / 72** views failed | **0 / 18** failed (`depthLayers = 8..19`) |
| Camera misses subject / bad eye-line (`L5`) | **50 / 100** legacy checks failed | **0 / 192** preset cells failed (`192/192 PASS`) |

---

## 3. Automated Gate Verification Table

### 3.1 Scene V3 Gates (`B-G1…B-G9`)

| Gate | Requirement | Worst Measured Across 6×3 Matrix | Threshold | Status |
|---|---|---|---|---|
| **B-G1** | Zero clear-color / void leak (incl. Dollhouse orbit) | `0%` | `<= 0.5%` | PASS |
| **B-G2** | No single flat wall plane dominating frame | `19.69%` (`old_study`) | `<= 30%` | PASS |
| **B-G3** | Camera clearance to walls & props | `0.448m` (`bedroom_old`) | `>= 0.35m` | PASS |
| **B-G4** | Depth layers in wide / medium views | `8` layers (`corridor_night`) | `>= 3` layers | PASS |
| **B-G5** | Real-world architectural dimensions | `0%–3.12%` error (6/6 specs) | `<= ±10%` | PASS |
| **B-G6** | World-meter UV scale & texture sharpness | `cycle <= 1.0m`, `lap >= 242.78` | `<= 1.0m`, `lap >= 25` | PASS |
| **B-G7** | Opening apertures (windows/doors) zero void | `0%` across all openings | `= 0%` | PASS |
| **B-G8** | Set dressing walkway & stageMark clearance | `0` violations (1,200 seeds) | `0` violations | PASS |
| **B-G9** | Deterministic seeded layout hash | 100% identical across runs | `100%` match | PASS |

### 3.2 Camera V3 Gates (`K-G1…K-G12`)

| Gate | Requirement | Measured Value | Threshold | Status |
|---|---|---|---|---|
| **K-G1** | Focus inside 10% safe area & head unclipped | `192/192` | `100%` | PASS |
| **K-G2** | Eye-line `0.28–0.40` & headroom `4%–14%` | `192/192` | `100%` | PASS |
| **K-G3** | Subject fill within scale target (`±8%`) | `192/192` | `±8%` | PASS |
| **K-G4** | Camera collision clearance `>= 0.35m`, no near-clip | `0` errors / `192` (plus `0/480` stress) | `0` errors | PASS |
| **K-G5** | Subject face visibility `>= 95%` | `192/192` | `100%` | PASS |
| **K-G6** | 180° line-of-action continuity | `0` violations (`Dev-CameraLogicDemo`) | `0` violations | PASS |
| **K-G7** | 30° angle rule / scale-change rule | `0` violations (11 pairs) | `0` violations | PASS |
| **K-G8** | Velocity / acceleration / jerk / settle bounds | `15/15` moves pass | `0` violations | PASS |
| **K-G9** | Valid transitions & establishing shot | `0` violations (5 transition types) | `0` violations | PASS |
| **K-G10** | Dual-aspect (`16:9` & `9:16`) independent solve | `192/192` | `100%` | PASS |
| **K-G11** | Determinism (keyframe + sequence hash) | `b0c57a63` (Run1 = Run2) | `100%` match | PASS |
| **K-G12** | FOV inside allowed range for shot scale | `192/192` | `100%` | PASS |

---

## 4. Deliverables Matrix

### 4.1 6 Canonical Scenes × 3 Times (`product/scene/<scene>_<time>.png`)

| Scene | `day` | `dusk` | `night` | Layout Hash (`seed=245`) |
|---|---|---|---|---|
| `old_study` | `product/scene/old_study_day.png` | `product/scene/old_study_dusk.png` | `product/scene/old_study_night.png` | `31e8aa34` |
| `corridor_night` | `product/scene/corridor_night_day.png` | `product/scene/corridor_night_dusk.png` | `product/scene/corridor_night_night.png` | `756e8de4` |
| `alley_fog` | `product/scene/alley_fog_day.png` | `product/scene/alley_fog_dusk.png` | `product/scene/alley_fog_night.png` | `e12293f8` |
| `village_yard` | `product/scene/village_yard_day.png` | `product/scene/village_yard_dusk.png` | `product/scene/village_yard_night.png` | `ef98be1b` |
| `market_edge` | `product/scene/market_edge_day.png` | `product/scene/market_edge_dusk.png` | `product/scene/market_edge_night.png` | `a48e7cc9` |
| `bedroom_old` | `product/scene/bedroom_old_day.png` | `product/scene/bedroom_old_dusk.png` | `product/scene/bedroom_old_night.png` | `815f0b86` |

### 4.2 `Dev-CameraLogicDemo` Sequence (`product/camera/dev_camera_logic_demo.png`)

- **12 shots**, **694 frames** at 24 fps across `old_study` and `village_yard` (2 characters: `host_meocam` + `lao_hac`), exercising all 5 transition types (`cut`, `dissolve` 8f, `fade` 16f, `reveal_pullback` 24f, `whip_pan` 8f).
- **Deterministic Sequence Hash**: `b0c57a63` (Run 1 == Run 2).
- **Full per-cell matrix**: See `docs/scene-camera/scene-report.md` and `docs/scene-camera/camera-report.md`.

---

## 5. UNVERIFIED Items (Rule 2 Transparency)

1. **Live GPU WebGL Browser Visual Inspection**: All automated raster checks (`B-G1`, `B-G2`, `B-G4`, `B-G7`) and exported PNG stills (`product/scene/*.png`, `product/camera/dev_camera_logic_demo.png`) were rendered and measured via the deterministic Node CPU software rasterizer (`studio-core/src/world/rasterizer.ts`), not an interactive hardware-accelerated browser WebGL2 context. WebGL shader/shadow visual appearance in Chrome/Safari should be spot-checked by the user in the live preview pane.
2. **Pre-existing Character Option-Effect Suite**: `studio-core/src/character/tests/option-effect.test.ts` (character customization C0 tests outside the Scene/Camera overhaul scope) was not modified and was excluded from the Scene/Camera verification suite.
3. **Git Commit History (Rule 8)**: No `.git` repository is initialized in this workspace container, so per-task commits were not made.
