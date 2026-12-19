# Studio 3D Script Skill — Improvement Task List

**Target file:** `mới_5.md` (the skill spec that instructs an AI to write `script.md` for the Studio 3D renderer)
**Goal:** Fix internal contradictions, fill syntax gaps, rebalance the asset library, and add storytelling/pacing rules, without breaking existing IDs.

## Ground rules for the agent

1. **Do not rename or remove any existing ID** (characters, scenes, cameras, assets, props, verbs, fx, sfx, bgm). Only add or clarify.
2. **Verify against the engine before documenting new syntax.** If a new command (`@bgm`, `@transition`, `pause=`, `to=`, etc.) is not supported by the Studio 3D parser/renderer, mark it as `PROPOSED` and list it in a separate "Engine requirements" section instead of presenting it as valid syntax.
3. Keep the skill's output contract unchanged: the AI must still return only the full `script.md`, starting with `---`.
4. Keep the Vietnamese content of the original file; new sections may be written in Vietnamese to match, but IDs and syntax stay in English/ASCII.
5. After every phase, re-check the counts in section headings (24 characters, 17 scenes, 9 cameras, 118 objects, 36 props, 13 verbs) and update them if items were added.

---

## Phase 1 — Fix errors and contradictions (do first)

### T1.1 Fix invalid ID in the sample script
- The sample uses `extras=ba_ngoai`, which does not exist in the 24-character library.
- Replace with a valid ID (e.g. `ba_lao`).
- **Done when:** every character/scene/asset/prop ID in the sample exists in the library.

### T1.2 Resolve the `visual=` multiplicity conflict
- Rule in Section 1 says `visual=` takes one ID, but the sample uses `visual=oil_lamp,tea_cup`.
- The comma also collides with the `obj=a,b` compact syntax separator.
- Decide: either allow multiple visuals (use a non-conflicting separator such as `+` or `|`) or restrict to one and fix the sample.
- **Done when:** the rule text and all samples agree, and the separator does not conflict with `obj=`.

### T1.3 Define `chair_spot` and `chair_approach`
- These appear in `act=` examples but are not in any scene's stage-mark list.
- Either declare them as universal marks valid in every scene, or replace them with per-scene marks / furniture IDs.
- **Done when:** every `walk_to`/`sit`/`stand_up` target used in samples is a documented mark.

### T1.4 Fix scene-continuity bug in the sample (L004)
- L004 switches to `cafe_corner` and calls `stand_up(chair_approach)`, but a scene change resets state, so the character is not seated; the partner is also teleported.
- Rewrite L004 (or the scene order) so the actions are valid after a reset.
- **Done when:** no `stand_up` occurs without a preceding `sit` in the same scene; partner/extras presence is consistent.

### T1.5 Make `visual=` and `act=` consistent
- Sample lines list props in `visual=` that `act=` never uses (`oil_lamp` in L001, `coffee_mug` in L004).
- Add a rule: `visual=` lists props visible in frame; every prop used in `act=` must appear in `visual=`.
- **Done when:** the rule is documented and all samples comply.

### T1.6 Remove Section 5 / Section 6 duplication ambiguity
- Overlaps: `tea_cup` vs `prop_ceramic_cup`, `rice_bowl_chopsticks` vs `prop_rice_bowl`, `smartphone` vs `equip_smartphone`, `wooden_chair` vs `furn_wooden_chair`, `umbrella_folded` vs `prop_umbrella`.
- Add an explicit rule: Section 6 props are for `visual=` and `act=` (held/IK); Section 5 assets are for `@object`/`obj=` (placed in scene). Add a small mapping table of the overlapping pairs.
- **Done when:** the rule and mapping table exist and an AI can pick the right ID unambiguously.

### T1.7 Document BGM usage
- `bgm_storytelling_lantern` and `bgm_village_dusk` are listed with no syntax for using them.
- Define where BGM is set (frontmatter field, `@bgm <id>` per scene, or both) — only if supported by the engine (see Ground rule 2).
- **Done when:** BGM syntax is documented and used in at least one sample.

### T1.8 Define `visual=host`
- Specify what `host` renders (host character overlay? on-screen presenter?) and when it is allowed.
- **Done when:** a one-paragraph definition is added to Section 1.

---

## Phase 2 — Fill syntax gaps

### T2.1 Scene-level commands
Add (if engine supports): `@transition fade|cut|wipe`, `@weather rain|fog|snow|clear`, `@bgm <id>`, optionally `@lighting`.

### T2.2 Pacing / silent beats / narrator
- Add `pause=<seconds>` and/or a "beat" line with no dialogue.
- Add a narrator/voice-over line type that does not require an on-screen `speaker=`.

### T2.3 Movement for objects
- Add `to=(x,z)` and `speed=` for vehicles and animals.
- Add mid-scene commands: `@move_object`, `@remove_object`.

### T2.4 More interaction modes
- Vehicles: `ride_on`, `drive` (e.g. riding a water buffalo, bicycle, boat).
- Animals: `pet`, `feed`, `ride`.

### T2.5 Extras behavior
- Allow `extras_act=` or a `crowd` mode so background characters are not frozen.

### T2.6 Multi-value `fx=` / `sfx=`
- Decide and document whether multiple IDs are allowed per line (and the separator), or state the single-ID limit explicitly.

### T2.7 Persistent state rules
- Document: a character stays seated until `stand_up`; held props persist across lines until `put_down`/`hand_over`; a new `@scene` resets positions, held props and seating.

### T2.8 Error-code catalogue
- Currently only `MOOD_ACTION_MISMATCH` is mentioned.
- Add a table of validation errors, at minimum: `UNKNOWN_CHAR`, `UNKNOWN_SCENE`, `UNKNOWN_ASSET`, `UNKNOWN_PROP`, `DUP_LINE_ID`, `BAD_ACT_VERB`, `BAD_PROP_VERB` (e.g. `drink(letter)`), `BAD_ANIM_FOR_ASSET`, `MOOD_ACTION_MISMATCH`, `ANACHRONISM`, `MISSING_VISUAL`.
- Each entry: trigger condition + how to fix.

### T2.9 Coordinate system and placement limits
- Document origin, axis orientation, units, and `rot` axis.
- For each scene, give a safe placement area (x/z bounds) and no-go zones (where characters stand).
- Give recommended `scale` ranges per asset group (animals, vehicles, tools, plants...).
- Set a maximum number of `@object` lines per scene.
- **Done when:** an AI can place objects without overlapping characters or floating them.

### T2.10 Compact syntax completeness
- `obj=<asset>@(x,z,scale):<anim>:<interact>:<actor>` has no `y` or `rot`. Document defaults, or extend the syntax.

---

## Phase 3 — Expand moods, actions and IK verbs

### T3.1 Add moods
- Candidates: `happy`, `scared`, `angry`, `warm`, `mysterious`, `surprised`.
- Extend the Mood ↔ Action matrix for each new mood.

### T3.2 Define every `action=` value
- Add a table: action ID, meaning, which moods allow it. Cover `cry`, `shock_jump`, `laugh_bounce`, `push_cart`, `eat`, `wave`, `point`, `carry`, `hold`, `neutral` vs `idle`, etc.

### T3.3 Add IK verbs and props support
- Candidates: `eat`, `play`, `write`, `bow`, `wave`, `nod`, `turn_to`, `run_to`, `kneel`, `lie_down`, `clap`, `hug`, `push`, `pull`, `throw`, `ride`, `sweep`, `dig`, `cut`, `photograph`.
- For each, list which props/assets it supports (e.g. `eat` → `rice_bowl_chopsticks`; `play` → `acoustic_guitar`; `write` → `notebook_pen`; `lie_down` → bed; `bow` → none).
- Update the prop "hỗ trợ" lists accordingly.

### T3.3b Mood → fx guidance
- Add a recommended fx per mood (e.g. `anger_vein` → intense, `sweat_drop` → witty).

---

## Phase 4 — Rebalance the library

### T4.1 Add missing scenes
Suggested IDs (each needs default time, allowed times, and stage marks):
`kitchen_home`, `living_room_modern`, `rice_field_farm`, `workshop_garage`, `hospital_clinic`, `train_station`, `underwater_reef`, `city_street_day`, `park_garden`, `mountain_pass`.
- Rationale: assets like fridge/TV/washing machine, buffalo/tractor/crops, shark/whale/coral/submarine, train/airplane, doctor/ambulance currently have no matching scene.

### T4.2 Audit stage marks vs assets
- These marks reference things with no matching asset: `cart_front`, `jar_corner`, `incense_front`, `stall_front`, `counter_front`, `board_front`.
- For each: confirm whether it is built into the scene. If yes, add a "built-in scene objects" list per scene (so the AI does not duplicate them). If no, create the asset.
- Add a food/street cart (or porter's carrying pole) asset for `ban_hang_rong` and the `push_cart` action.

### T4.3 Add missing characters
- Gaps: prehistoric human, pirate / explorer, modern female characters, boy child, antagonist/villain, modern elderly, additional soldier/officer roles.
- Each entry needs: ID, display name, and body/outfit/hair spec in the same format as existing entries.

### T4.4 Add Vietnamese-culture and everyday assets
- Candidates: conical hat, shoulder pole with baskets, well, banyan tree, meal tray, bánh chưng, peach/apricot blossom, drum, hammock, bamboo bed, pho bowl, bánh mì, blackboard, school desk.

### T4.5 Expand audio
- **SFX** (currently 6, all nostalgic): rain, thunder, traffic, crowd, birds, waves, campfire crackle, dinosaur roar, explosion, phone ring, keyboard typing, temple bell, cooking sizzle, door slam, concrete footsteps.
- **BGM** (currently 2, both rural): comedy, suspense, battle, adventure, sad, tropical, prehistoric, modern/upbeat.
- Include duration for each SFX, as in the existing list.

### T4.6 Era / theme compatibility matrix
- Tag every character, scene and asset with an era (e.g. `ancient`, `rural`, `modern`, `war`, `prehistoric`, `fantasy`).
- Add a rule and table so the AI avoids anachronisms (e.g. no smartphone with `lao_hac` in `old_study`; no dinosaurs in `cafe_corner` unless the story is explicitly fantasy).

### T4.7 Allowed `time` values per scene
- State which of `day|dusk|night` each scene supports.

---

## Phase 5 — Storytelling and quality rules

### T5.1 Story structure
- Add guidance: hook in the first ~3 seconds, conflict, turning point, resolution; define the recurring role of `host_meocam` (intro/outro/commentary).

### T5.2 Pacing rules
- Suggested defaults (tune against renderer/TTS speed): max ~25 words per line; number of lines ≈ `target_duration_sec` / 4–5; minimum ~8 s per scene; start each new scene with `establishing_wide`; never 3 consecutive lines with the same `cam=`; vary camera types.

### T5.3 Voice and delivery
- Add per-character voice hints (gender, age, tone) if the TTS supports it.
- Add voice tags: `[cười]`, `[hét]`, `[khóc nấc]`, `[ho]` (verify TTS support first).

### T5.4 Vertical format (`short_9x16`) rules
- Limit `extras` to 1–2, prefer `reaction`/`insert`, avoid `establishing_wide`, keep subjects centered.

### T5.5 `highlights` rules
- Specify count, clip length, that `from`/`to` IDs must exist and be contiguous, and the expected title style.

### T5.6 Frontmatter additions
- Consider optional fields: `language`, `bgm`, `description`, `tags`, `style`. Mark which are required vs optional.

### T5.7 Content-safety rules
- Add a short rule for war/weapon scenes (non-graphic, all-ages) and for any restricted themes the product should avoid.

### T5.8 Workflow instruction for the AI
- Add an internal procedure (not printed in the final output): outline → choose cast and scenes → write lines → self-validate against the error catalogue → output only `script.md`.
- Add a fallback: if the user's topic is missing details, assume sensible defaults rather than asking questions, since the output must be script-only.

### T5.9 More samples
- Add 2–3 new full samples in different genres: modern comedy, historical/battlefield (non-graphic), prehistoric adventure.
- Together the samples must demonstrate: `@clear_objects`, compact `obj=` syntax, `sit_on`, `sad` and `intense` moods, multiple `extras`, moving vehicles/animals, multiple fx/sfx, and BGM.
- Add a short "Common mistakes (bad → good)" list.

---

## Phase 6 — Validation tooling (optional but recommended)

### T6.1 Write a `script.md` linter (Python)
Checks:
- YAML frontmatter has all required fields and at least one highlight; `highlights` `from`/`to` IDs exist.
- Unique and sequential-or-unique `#L` IDs.
- All character, scene, asset, prop, camera, fx, sfx IDs exist in the library.
- `visual=` present on every line; props in `act=` are in `visual=`.
- `mood` ↔ `action` matrix is respected.
- `act=` verbs are valid and supported by the targeted prop; `sit`/`stand_up` ordering is valid within a scene.
- `anim=` is valid for the given asset.
- Era/theme compatibility warnings.
- Placement limits (object count, bounds).
- Camera rules from Phase 7 (`BAD_CAM_FOR_CONTEXT`, missing `cam=`, 3 identical consecutive shots, `ots` without partner, `insert` without prop).
- Output: a list of errors using the error codes from T2.8, with line numbers.

### T6.2 Test fixtures
- Include the original sample (expected: fails until Phase 1 is applied) and the corrected samples (expected: pass), plus intentionally broken files, one per error code.

---

## Phase 7 — Camera system (the 9 `cam=` intents)

### T7.1 Make `cam=` mandatory or define its default
- Section 1 says `cam=` is optional but "should be specified". Decide: either make it required on every line, or define the default behavior when omitted (e.g. auto-pick by `act=`/`visual=`).
- **Done when:** the rule is unambiguous and the linter can check it.

### T7.2 Add shot-to-context validity rules
Each camera intent needs preconditions, for example:
- `ots` requires a `partner=`; error if the line has no partner.
- `insert` requires a `visual=` prop or placed asset to focus on.
- `reaction` should be used on lines with expressive mood/`fx`; avoid on pure walking actions.
- `readable_action` should be used when `act=` contains movement/IK (`walk_to`, `sit`, `pick_up`...), since the full body must be visible.
- `orbit` and `reveal_pullback` should be limited when there are many `extras` or when the scene is crowded.
- `establishing_wide` / `high_angle` should show the whole formation; warn if used on a close, single-prop line.
- Add the new error code `BAD_CAM_FOR_CONTEXT` to the catalogue (T2.8).

### T7.3 Add a "cam by purpose" guide
- Table: story purpose → recommended `cam=` (new scene, dialogue, reveal, tension/climax, comedic beat, object focus, transition).
- Tie the `dramatic`/`intense`/`witty`/`sad` moods to suggested camera choices (e.g. `low_angle` for dramatic/intense peaks, `reaction` for sad/witty).

### T7.4 Define sequencing and variety rules
- Never repeat the same `cam=` on 3 consecutive lines; open every `@scene` with `establishing_wide` (or `reveal_pullback`).
- Limit special moves (`orbit`, `reveal_pullback`) to a maximum count per scene/video.
- Define allowed transitions between consecutive shots (e.g. avoid jump-cutting between two near-identical framings).

### T7.5 Per-format camera rules (16:9 vs 9:16)
- For `short_9x16`: prefer `reaction`, `insert`, `ots`, `low_angle`; avoid or reframe `establishing_wide`, `high_angle`; cap on-screen characters (`extras` ≤ 1–2).
- State how the renderer crops/reframes when one script produces both formats.

### T7.6 Specify camera behavior details (engine-dependent)
- For each intent: framing distance, height, focal length/FOV, movement speed and duration, and which target it follows (`speaker`, `partner`, prop).
- Resolve conflicts: what happens when the target prop is hidden, or the speaker walks out of frame during `readable_action`.
- Optional extensions (mark `PROPOSED`): `cam_target=`, `cam_duration=`, camera shake, `dolly`, `pan`, `track`, `dutch_angle`, `close_up`, `two_shot`.

### T7.7 Fix and extend camera examples
- Show every one of the 9 `cam=` values at least once across the samples (T5.9), with a short note on why it was chosen.
- Add a "bad → good" camera list (e.g. `ots` with no partner, `insert` with no prop, 3 identical shots in a row).

---

## Deliverables

1. Updated skill file (`mới_5.md` or a new versioned copy), with sections renumbered consistently and heading counts corrected.
2. A short `CHANGELOG.md` listing what was added or clarified per task ID.
3. An "Engine requirements" section/file listing every proposed syntax element that needs parser/renderer support.
4. (If T6 is done) the linter script plus its test fixtures.

## Suggested execution order

Phase 1 → Phase 2 (T2.7–T2.10 first) → Phase 3 → Phase 4 → Phase 7 (camera) → Phase 5 → Phase 6.
