# Scene & Camera V3 Overhaul — Progress Log (B0–B8 & K0–K10)

> **Environment Note (Rule 8)**: This AI Studio workspace container does not contain an initialized `.git` repository, so per-task git commits were not created. Every milestone below was verified directly via its acceptance command(s) and recorded with real measured outputs.

---

## Shared Foundation (Section 2)

- **Coordinate & Unit Bridge**: `studio-core/src/world/coords.ts` (dynamic `H <-> meters` via `CHARACTER_TOKENS.H` & `SCALE.standardHumanMeters = 1.70`, `actorNativeUnitsToMetersScale`, orbit & FOV projection math).
- **Single-Source Tokens**: `studio-core/src/tokens/scene.tokens.ts`, `studio-core/src/tokens/camera.tokens.ts`.
- **Deterministic Headless Software Rasterizer**: `studio-core/src/world/rasterizer.ts` (signed near-plane clipping, 3-band toon shading, DataTexture sampling, mesh-ID pass, 5m depth bins, opening aperture void mask, Laplacian sharpness, 14-ray `measureMinClearance`, zero-dep PNG & contact sheet encoder).
- **Strict Canonical Scene IDs (Rule 5)**: `old_study`, `corridor_night`, `alley_fog`, `village_yard` (alias `village_yard_dusk`), `market_edge` (alias `market_dawn`), `bedroom_old` (alias `old_bedroom`) — unknown IDs throw explicitly in both `getSceneSpecV3` and `getSceneSpecById`.

---

## Stream B — Scene V3 (`Xưởng Bối Cảnh Đóng Vỏ`)

| Task | Description | Verification Command | Real Measured Result | Status |
|---|---|---|---|---|
| **B0** | Red baseline audit of legacy scenes (L1, L2, L3, orbit void) + failing regression tests | `npm run scene:audit && npx vitest run tests/scene/audit.test.ts` | 72 legacy views audited: `L1=9`, `L2=12 (+8 orbit angles)`, `L3=39`. Wrote `docs/scene-camera/scene-audit.md` + 6 contact sheets in `product/scene/audit/*.png`. Vitest PASS. | DONE |
| **B1** | `SceneSpecV3` schema + 6 canonical real-meter specs + strict validator | `npm run scene:validate` | 6/6 specs PASS (`dimErr%` 0%–3.12%, all `<= 10%`). | DONE |
| **B2** | Modular architectural kit (columns, beams, roof trusses, windows, doors, floors) | `npm run scene:test` | All 6 scenes built with real openings, moldings, baseboards, timber frames, zero single-slab boxes (`B-G2 maxPlane <= 19.69%`). | DONE |
| **B3** | Real exterior world + portal rooms behind every opening (sky dome, horizon, yard/corridor/street) | `npm run scene:test` | `B-G1 void = 0%`, `B-G7 openVoid = 0%`, `B-G4 depthLayers = 8..19` (`>= 3`) across all 6 scenes × 3 times. | DONE |
| **B4** | 512px procedural `DataTexture`s with real-meter UV tiling (`<= 1.0m/cycle`) & Laplacian sharpness | `npm run scene:test` | `B-G6`: `maxCycle = 0.95m..1.0m`, `laplacianVariance = 242.78..563.48` (all `>= 25`). | DONE |
| **B5** | Deterministic seeded set dressing (Poisson-disc + walkway >= 0.9m + stageMark >= 0.6m) | `npm run scene:dress -- all --seeds 200` | 6 scenes × 200 seeds = 1,200 layouts: **0 violations**, `worstWalk = 0.92m..1.45m`, `worstMark = 0.61m..0.63m`, 100% deterministic hashes. | DONE |
| **B6** | Live 3-time-of-day lighting (`day`, `dusk`, `night`) without geometry rebuild + 18 PNG renders | `npm run scene:still -- all --width 480 --height 270` | 18/18 PNGs exported to `product/scene/<scene>_<time>.png` (`void = 0%`, `openVoid = 0%`, `depthLayers = 11..19`). | DONE |
| **B7** | `camVolume` clamping + 30 verified `stageMarks` + `StudioOrbitModeBar` (`Shot \| FreeLook \| Dollhouse`) | `npm run scene:marks` | 30/30 stage marks PASS (min prop clearance `0.61m..1.59m`); Dollhouse 4-quadrant sweep `void = 0%`. | DONE |
| **B8** | Automated Scene QA Gate Suite (`B-G1…B-G9`) & `scene-report.md` | `npm run scene:test` | **3/3 Vitest PASS**; all 18 rows (6 scenes × 3 times) pass `B-G1…B-G9`. Wrote `docs/scene-camera/scene-report.md`. | DONE |

---

## Stream K — Camera V3 (`CameraRig3D` & `ShotRunner`)

| Task | Description | Verification Command | Real Measured Result | Status |
|---|---|---|---|---|
| **K0** | Red baseline audit of legacy hardcoded camera slots (L1, L5) | `npm run camera:audit && npx vitest run tests/camera/audit.test.ts` | 100 legacy checks: `L1=0/100`, `L5=50/100` (50% missed subject / wrong eye-line / clipped head). Wrote `docs/scene-camera/camera-audit.md`. Vitest PASS. | DONE |
| **K1** | Camera coordinate math & unit precision (`world <-> NDC`, FOV/distance solver) | `npx vitest run tests/camera/coords.test.ts` | **5/5 Vitest PASS** (`1e-6` precision). | DONE |
| **K2** | Subject rig anchors (`headTop`, `eye`, `chest`, `waist`, `knees`, `feet`, `faceForward`) & `ShotSpec` schema | `npm run camera:solve -- --scene old_study --scale MCU --aspect 16:9` | `framingPassed: true`, `eyeScreenY: 0.33`, `headroomFrac: 0.0618`, `subjectFillFrac: 0.7934`, `faceVisibilityPct: 100%`, `deterministic: true`. | DONE |
| **K3** | Scale-driven framing solver (`EWS..ECU`), independent 16:9 & 9:16 solve, framing validator (`K-G1..K-G3, K-G5, K-G12`) | `npm run camera:validate -- all` | **192/192 shots PASS** (6 scenes × 16 presets × 2 aspects). | DONE |
| **K4** | Deterministic easing curves (`linear`, `inOutCubic`, `inOutQuart`, `outCubic`, `inQuad`) | `npm run camera:moves-test` | Verified zero overshoot & smooth boundary derivatives across all curves. | DONE |
| **K5** | 4-step camera collision & LOS resolver (`clear_initial -> fov_boost_step_in -> azimuth_sweep -> wall_cutaway`) | `npm run camera:collision -- all` | 480 shots tested (80 × 6 scenes): **0 unresolved collisions** (`minClearance >= 0.35m`). | DONE |
| **K6** | 15 camera moves with bounded linear/angular velocity, acceleration, discrete jerk, and settle | `npm run camera:moves-test` | **15/15 moves PASS** (`static`, `pan`, `tilt`, `dolly_in`, `dolly_out`, `truck`, `pedestal`, `push_in`, `pull_out`, `reveal_pullback`, `orbit`, `follow`, `crane`, `whip_pan`, `rack_to_subject`). | DONE |
| **K7** | Sequence continuity validator (180° axis rule `K-G6`, 30° / scale-change rule `K-G7`, transitions & establishing `K-G9`) | `npm run camera:sequence -- dev-camera-logic-demo` | 12 shots, 11 transitions audited: **0 violations**. | DONE |
| **K8** | 4 redefined Studio UI camera slots + 12 cinematic presets (= 16 presets) solved independently in 16:9 & 9:16 | `npm run camera:presets` | **192/192 preset cells PASS** (`K-G1…K-G5`, `K-G10`, `K-G12`). | DONE |
| **K9** | Deterministic `CameraRig3D` + `ShotRunner` + 12-shot `Dev-CameraLogicDemo` (all 5 transitions: `cut`, `dissolve`, `fade`, `reveal_pullback`, `whip_pan`) | `npm run camera:sequence -- dev-camera-logic-demo` | 12 shots, 694 frames, `sequenceHash = b0c57a63` (100% deterministic across runs), exported `product/camera/dev_camera_logic_demo.png`. | DONE |
| **K10** | Full Camera V3 QA Suite (`K-G1…K-G12`) + Studio UI & QA Drawer integration | `npm run camera:test` | **3/3 Vitest PASS**; all 12 gates `K-G1…K-G12` PASS; wrote `docs/scene-camera/camera-report.md`. Wired into `StudioViewport3D`, `SceneStudioDrawer`, `QaContactSheetDrawer`, and `App.tsx` while preserving the existing 21 episode QA gates (`G1–G21`). | DONE |
