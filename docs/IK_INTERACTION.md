# IK & Interaction System (`verbs.ts` + `ThrowPhysics3D.ts`)

## 1. Supported Interaction Verbs (`44/44 SUPPORTED`)
- **Locomotion & Orientation**: `walk_to`, `run_to`, `turn_to`, `look_at`
- **Prop Manipulation**: `pick_up`, `put_down`, `hold`, `carry`, `read`, `drink`, `eat`, `point_at`, `open_door`, `hand_over`, `receive`, `throw`, `catch`, `write`, `cut`, `sweep`, `dig`, `play`, `photograph`
- **Postures**: `sit`, `stand_up`, `stand`, `kneel`, `lie_down`, `bow`, `crouch`, `jump`
- **Social & Expressive**: `wave`, `nod`, `clap`, `hug`, `shake_hand`, `high_five`
- **Animals & Vehicles / Objects**: `pet`, `feed`, `ride_on`, `drive`, `dismount`, `push`, `pull`

## 2. Throw & Catch Physics (`ThrowPhysics3D.ts` — `SUPPORTED`)
- **Partner-Catch Mode** (`throw(prop, partner)`):
  - Gravity parabola (`4 * t * (1 - t) * arcPeak`) with mid-air tumble spin straight into partner's catching hands.
  - Partner reaches out via 2-bone arm IK and receives the prop atomically at `flightU >= 0.86` with zero duplicate prop meshes.
- **Surface-Bounce Mode** (`throw(prop, mark_or_surface)`):
  - Primary ballistic arc impacts `surfaceY` (floor or table height) at `flightU = 0.62`, rebounds with restitution (`0.42`) + secondary micro-hop (`0.42^2`), emits `dust_puff` FX on bounce impacts, and settles flat onto `placedPropOverride` at `flightU >= 0.95`.
- **Stage Rendering**:
  - `StudioViewport3D.tsx` renders airborne/bouncing props via `stageThrownPropSlot` synced to `interactionState.thrownPropWorldPos` and `interactionState.thrownPropRotEuler`, hiding the table copy atomically while airborne.

## 3. Zero-Duplicate & Causality Invariants
- Every step evaluates strictly on the quantized animation frame.
- Future steps never mutate past/current state.
- Atomic prop hand-offs ensure only one instance of any storytelling prop is visible at a time (table -> hand -> airborne -> partner hand or settled surface).
