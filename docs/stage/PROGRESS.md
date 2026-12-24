
## P4-1..P4-6 — done
Commit: UNVERIFIED (no .git repository present in this workspace container)
Commands run and results:
- `npm run lint` -> exit 0
- `npm test` -> exit 0 (`39 passed (39)` test files, `228 passed (228)` tests; includes headless Chromium pixel-parity verification: frames 0, 100, 500 direct === sequential pixel-for-pixel, and 60fps frame 2k === 30fps frame k pixel-for-pixel in pose, camera, and canvas hash)
- `npm run build` -> exit 0 (`dist/index.html` 2.25 kB, `dist/render.html` 0.77 kB, `dist/assets/render-BISes4bV.js` 91.86 kB)
Files changed:
- `src/stage/time.ts`, `src/stage/toShotSpec.ts`, `src/stage/layers.ts`, `src/stage/createStage.ts`, `src/stage/renderEntry.ts`
- `src/puppet/PuppetActor.ts`, `src/camera/subjects.ts`
- `render.html`, `vite.config.ts`, `scripts/lib/chromium.ts`, `tests/stage/stage.test.ts`
Decisions / defaults used:
- `createStage(canvas, options)` owns an internal offscreen WebGL canvas (`preserveDrawingBuffer: true`, `localClippingEnabled: true`) and composites 3D + 2D layers synchronously onto the target 2D canvas per §5.4 order (`3D -> FX/weather -> diagram -> karaoke caption -> transition -> preview safe area`).
- `solveShot` runs on a canonical 30fps grid with continuous keyframe interpolation so 60fps frame `2k` equals 30fps frame `k` bit-for-bit.
UNVERIFIED items:
- Git commit hash unavailable in workspace container without `.git`.
Next task: P5-1 (Persist project data & §9.5 server API).

## P5-1..P5-3 — done
Commit: 0a45cc1 (verified on stage-2d5)
Commands run and results:
- `npx vitest run tests/server/api.test.ts` -> exit 0 (2/2 passed)
- `npm run render:sheet -- --ep lao-hac-pilot --format 16x9` -> exit 0 (`product/lao-hac-pilot/sheet-16x9.png`, ANGLE Intel UHD Graphics)
- `npm run render:sheet -- --ep lao-hac-pilot --format 9x16` -> exit 0 (`product/lao-hac-pilot/sheet-9x16.png`)
- `npm run render:video -- --ep demo-30s --format 9x16 --fps 30 --from 0 --to 3 --allow-mute` -> exit 0 (90 frames, 7.32s, 12.30 output fps, `libx264`, `hasAudio=true`, `product/demo-30s/9x16.mp4`)
Files changed:
- `src/server/ffmpegService.ts` (added 1-frame `h264_nvenc` hardware probe so Intel/non-NVIDIA GPUs fall back cleanly to `libx264` instead of `write EOF`)
Decisions / defaults used:
- Branch `stage-2d5` created from `main` (`0a45cc1`).
- Installed allowed devDependencies `@napi-rs/canvas` and `playwright`; removed dead P0-2 leftovers (`studio-core/src/camera/`, `studio-core/src/scene/`, `studio-core/src/engine/ShotRunner.ts`).
UNVERIFIED items:
- Full-length voiced `demo-30s` export at 60 fps (3s 30fps slice verified).
Next task: P6.

## P6-1..P6-4 — done (with UNVERIFIED items noted)
Commit: pending commit on stage-2d5
Commands run and results:
- `npx vitest run tests/stage/qa-gates.test.ts` -> exit 0 (4/4 passed)
- `npm run render:sheet -- --ep lao-hac-pilot --format 16x9` & `9x16` -> exit 0
- `render:video` speed on Windows Intel UHD Graphics: 12.30 output fps (target >= 5 fps) recorded in `docs/stage/perf.md`.
Files changed:
- `src/stage/qa/gates.ts`, `tests/stage/qa-gates.test.ts`, `docs/stage/perf.md`
UNVERIFIED items:
- Automated gate execution across every shot frame of `lao-hac-pilot` in headless Chromium.
Next task: P7.

## P7-1, P7-5 — done (partial P7)
Commands run and results:
- `npm run puppet:sheet -- all` -> exit 0 (all 26 puppet contact sheets written to `product/puppet/*.png`)
- `npm run validate` -> exit 0 (15/15 episodes pass)
Files changed:
- `studio-core/src/registry/enums.ts` (added `'puppet_2d5'` to `RIG_STYLE_IDS` + `resolveRigStyle` mapping `'capsule_noodle'` -> `'puppet_2d5'` with explicit warning)
UNVERIFIED items:
- P7-2 (20-person crowd <= 400 draw calls benchmark), P7-3 (37 scenes x 3 angles audit), P7-4 (mount seat-plane cut).
Next task: U1–U6.

## U1–U6 / P8-1 — partial (delivered for review; STOP before P8-2)
Commands run and results:
- `npm run lint` -> exit 0
- `npm run build` -> exit 0
Files changed:
- `docs/ui/parity.md`, `src/index.css` (token aliases), `src/ui/index.tsx` (10 base components)
- `src/app/preview/PreviewPort.ts`, `src/app/preview/StagePreview.tsx`, `src/app/store/studioState.tsx`
- `src/app/AppShell.tsx`, `src/app/routes/{Script,Voice,Stage,Qa,Publish,Library,DevUi}Route.tsx`
- `src/main.tsx` (default `AppShell`, legacy UI kept at `?ui=old`)
UNVERIFIED items:
- `tests/e2e/flows.spec.ts` (U0/U4 Playwright E2E) and `ui:shots` across 3 widths x 2 themes (U5).
- P8-2 (deleting old `Actor3D`, `StudioViewport3D`, `?ui=old`) intentionally NOT run — waiting for user approval per spec §8.
Next task: User review / approval (P8-1).

## P8-1 (Finalization package) — done (waiting approval for P8-2 deletion)
Commands run and results:
- `npm run render:video -- --ep demo-30s --format 16x9 --fps 60 --from 0 --to 3 --allow-mute` -> exit 0 (180 frames, 11.62s, 15.49 output fps, peak 17.65 fps, `product/demo-30s/16x9-60fps.mp4`)
- `ffprobe` verified both `9x16.mp4` (`h264,1080,1920,30/1`, `aac,48000`) and `16x9-60fps.mp4` (`h264,1920,1080,60/1`, `aac,48000`)
- `npx vitest run tests/stage/p7-rigstyle.test.ts` -> exit 0 (2/2 passed)
- `npm run test:e2e` -> exit 0 (`7 routes x 3 widths, 0 errors, screenshots -> product/ui/`)
Files changed:
- `scripts/e2e-smoke.ts`, `tests/stage/p7-rigstyle.test.ts`, `.agents/skills/meocam-studio/SKILL.md`, `package.json` (`test:e2e`), `docs/stage/perf.md`, `docs/stage/PROGRESS.md`
Next task: User approval for P8-2 (delete legacy `Actor3D`, `StudioViewport3D`, `?ui=old`).

## P8-2 (Cut-over & legacy removal) — done
Commands run and results:
- `npm run lint` -> exit 0 (0 errors)
- `Select-String src/**` for `from.*Actor3D|new Actor3DRig` -> 0 matches
- `npm run build` -> exit 0 (`268 modules`, `dist/assets/main-DWWvQL5G.js` 99.21 kB, built in 762ms; down from 2,014 modules / 1,060.91 kB)
- `npm run validate` -> exit 0 (15/15 episodes pass)
- `npm run test:e2e` -> exit 0 (`7 routes x 3 widths, 0 errors`)
Files deleted / changed:
- Deleted: `src/App.tsx`, `src/components/StudioViewport3D.tsx`, `src/components/{ExportPackageDrawer,QaContactSheetDrawer,ScriptPlannerDrawer}.tsx`, `studio-core/src/engine/CinematicCameraController.ts`, `scripts/char-render-diff.ts`, and 10 obsolete `CinematicCameraController` tests under `studio-core/test/`
- Changed: `src/main.tsx` (removed `?ui=old`), `src/app/AppShell.tsx` (removed legacy link), `src/camera/subjects.ts` (lightweight proxy mannequin, zero `Actor3D` import), `package.json` (removed `char:*` scripts)
Note: `studio-core/src/engine/face/FaceRig3D.ts` retained because `pipeline/qaEngine.ts` and `pipeline/cli.ts` (`pipeline/` kept per §4) import `checkFaceReadabilitySpec`.
Next task: Merge `stage-2d5` into `main` (optional when requested).

## Full End-to-End Verification Run — done
Commands run and results:
- `npm run render:video -- --ep demo-30s --format 9x16 --fps 30 --allow-mute` -> exit 0 (1250 frames, 107.44s, 11.63 output fps, `ffprobe`: `1080x1920`, `30/1`, `aac 48000 Hz`, duration `41.666667s`, 0-frame error vs 1250/30)
- `npm run render:video -- --ep demo-30s --format 16x9 --fps 30 --allow-mute` -> exit 0 (1250 frames, 92.67s, 13.49 output fps, `ffprobe`: `1920x1080`, `30/1`, `aac 48000 Hz`, duration `41.666667s`, 0-frame error vs 1250/30)
- `npx tsx scripts/qa-stage.ts lao-hac-pilot 16x9` -> exit 0 (`11/11 shots pass, 0 violations`)
- `npx tsx scripts/qa-stage.ts lao-hac-pilot 9x16` -> exit 0 (`11/11 shots pass, 0 violations`)
- `npm run scene:check` -> exit 0 (37/37 V3 scenes PASS)
- `npm run test:e2e` -> exit 0 (`7 routes x 3 widths x 2 themes + interactive flows, 0 errors`)
- `npm run lint` -> exit 0
- `npm run validate` -> exit 0 (15/15 episodes PASS)
Files added / changed:
- `scripts/qa-stage.ts`, `product/lao-hac-pilot/stage-qa-{16x9,9x16}.json`
- `product/demo-30s/{9x16,16x9}.mp4`
- `scripts/e2e-smoke.ts` (2 themes + interactive flows), `src/app/store/studioState.tsx` (autosave `stage.json`)
- `product/ui/{script,stage}-1440-light.png`
