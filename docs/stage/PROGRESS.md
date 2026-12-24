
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
