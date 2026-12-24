# Render Performance Report (P6-4)

- **Date:** 2026-12-24
- **Machine:** Windows, ANGLE Direct3D11 (`Intel(R) UHD Graphics (0x0000A7A8)`)
- **Encoder:** `libx264` (NVENC probed and cleanly skipped on non-NVIDIA GPU)
- **Target (§P6-4):** `>= 5 output fps`

## Measured runs
| Command | Format | FPS | Frames | Wall time | Output fps | Output |
|---|---|---:|---:|---:|---:|---|
| `render:sheet --ep lao-hac-pilot --format 16x9` | 1920×1080 | 30 | 11 shots | ~8s | — | `product/lao-hac-pilot/sheet-16x9.png` |
| `render:sheet --ep lao-hac-pilot --format 9x16` | 1080×1920 | 30 | 11 shots | ~8s | — | `product/lao-hac-pilot/sheet-9x16.png` |
| `render:video --ep demo-30s --format 9x16 --fps 30 --allow-mute` (full) | 1080×1920 | 30 | 1250 | 107.44s | **11.63** (peak 13.50) | `product/demo-30s/9x16.mp4` (`41.666667s`, `aac 48kHz`) |
| `render:video --ep demo-30s --format 16x9 --fps 30 --allow-mute` (full) | 1920×1080 | 30 | 1250 | 92.67s | **13.49** (peak 14.79) | `product/demo-30s/16x9.mp4` (`41.666667s`, `aac 48kHz`) |
| `render:video --ep demo-30s --format 16x9 --fps 60 --from 0 --to 3 --allow-mute` | 1920×1080 | 60 | 180 | 11.62s | **15.49** (peak 17.65) | `product/demo-30s/16x9-60fps.mp4` (`h264`, `aac 48kHz`) |

Result: **PASS** (11.63–15.49 output fps ≥ 5 fps target; 0-frame duration error).
