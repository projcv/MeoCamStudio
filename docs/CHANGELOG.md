# CHANGELOG — Studio 3D Engine & AI Script SKILL

## v3.1.0 (Phase 2 Complete — 27 3D Scenes, ThrowPhysics3D, Theme Packs, Zero TS Errors)
- **10 New Real-Meter 3D Scenes (`17 -> 27` Canonical SceneSpecV3 Environments)**:
  - `kitchen_home`, `living_room_modern`, `rice_field_farm`, `workshop_garage`, `hospital_clinic`, `train_station`, `underwater_reef`, `city_street_day`, `park_garden`, `mountain_pass`.
  - Added 30+ custom procedural 3D furniture & landmark `meshKind` builders in `src/scene/dress/dress.ts` and custom exterior architectures in `src/scene/build/buildShell.ts` (seabed coral arch & caustic shafts, terraced golden-green rice paddies, vaulted railway platform & tracks, formal park walkways & cherry blossoms, highland cliffs & pass road).
- **`ThrowPhysics3D` (`PARTIALLY_SUPPORTED -> SUPPORTED`)**:
  - Added `studio-core/src/engine/physics/ThrowPhysics3D.ts`: deterministic ballistic gravity arc, floor/table surface collision with 2 damped restitution bounces, tumble spin Euler angles, `dust_puff` impact FX, and atomic partner-catch interception.
  - Wired `stageThrownPropSlot` into `src/components/StudioViewport3D.tsx` to render airborne/bouncing thrown props cleanly in world space with automatic cleanup on unmount.
- **7 Curated Theme Packs Registry**:
  - Added `THEME_PACKS` to `CommandRegistry.ts` and synchronized `agentScriptGuide.ts` Section 12 & `/docs/` to v3.1.
- **Project-Wide TypeScript Cleanliness**:
  - Removed 3 stale orphaned character build modules (`buildAccessories.ts`, `buildHeadwear.ts`, `buildOutfit.ts`), bringing `tsc --noEmit` to **0 errors project-wide**.

## v3.0.0 (Phase 1 Complete — 7 Engine Subsystems)
- Expanded actions (`17 -> 41`), interaction verbs (`12 -> 44`), moods (`6 -> 11`), facial expressions (`9 -> 17`), object interactions (`6 -> 10`).
- Added `WeatherController3D` (7 instanced weather types), `LightingController3D` (10 presets + Kelvin + smooth interpolation), `CameraDirector3D` (11 advanced camera params + framing + wall collision avoidance), `CrowdController3D` (19 crowd actions + 4 formations + phase stagger), `CommandRegistry.ts`, and `ScriptValidator` Phase 1 lint rules.
- Full backward compatibility with all legacy v2.0 scripts.
