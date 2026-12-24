# Stage 2.5D Baseline Report (P0-3)

Captured on Linux container using Playwright (`chrome-headless-shell`) with SwiftShader:
- **WebGL renderer**: `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`

## Test Count (Baseline)
- `npm run lint` (`tsc --noEmit`): PASS (0 errors)
- `npm test` (`vitest run`): **34 test files passed, 206 tests passed**

## Production Bundle Sizes (`npm run build`, Vite 8.4.4)
- `dist/index.html`: `2.18 kB` (`gzip: 0.89 kB`)
- `dist/assets/index--DImUswP.css`: `52.51 kB` (`gzip: 10.24 kB`)
- `dist/assets/rolldown-runtime-Dl_DZoUm.js`: `0.59 kB` (`gzip: 0.35 kB`)
- `dist/assets/zod-vendor-BavRARhY.js`: `92.57 kB` (`gzip: 25.89 kB`)
- `dist/assets/react-vendor-DmB18r80.js`: `444.27 kB` (`gzip: 136.03 kB`)
- `dist/assets/three-vendor-Co_bVHf8.js`: `600.67 kB` (`gzip: 149.79 kB`)
- `dist/assets/index-CRLhrVr_.js`: `2,126.57 kB` (`gzip: 580.71 kB`)

## Captured Baseline Images (19 total)

### Desktop UI (1440×900)
- `product/baseline/ui/script-1440x900.png`
- `product/baseline/ui/voice-1440x900.png`
- `product/baseline/ui/character-1440x900.png`
- `product/baseline/ui/scene-1440x900.png`
- `product/baseline/ui/library-1440x900.png`
- `product/baseline/ui/package-1440x900.png`
- `product/baseline/ui/stage-1440x900.png`

### Mobile UI (390×844)
- `product/baseline/ui/script-390x844.png`
- `product/baseline/ui/voice-390x844.png`
- `product/baseline/ui/character-390x844.png`
- `product/baseline/ui/scene-390x844.png`
- `product/baseline/ui/library-390x844.png`
- `product/baseline/ui/package-390x844.png`
- `product/baseline/ui/stage-390x844.png`

### `demo-30s` Shot Midpoint Frames (1440×900, 16:9)
- `product/baseline/demo-30s/S001-f125.png` (S001 midpoint frame 125 of 0..251)
- `product/baseline/demo-30s/S002-f345.png` (S002 midpoint frame 345 of 251..440)
- `product/baseline/demo-30s/S003-f590.png` (S003 midpoint frame 590 of 440..741)
- `product/baseline/demo-30s/S004-f875.png` (S004 midpoint frame 875 of 741..1010)
- `product/baseline/demo-30s/S005-f1130.png` (S005 midpoint frame 1130 of 1010..1250)
