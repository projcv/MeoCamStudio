from __future__ import annotations

import json
import sys
import traceback
import wave
from pathlib import Path
from typing import Any

# Ensure stdout uses UTF-8 on Windows
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")
if hasattr(sys.stdin, "reconfigure"):
    sys.stdin.reconfigure(encoding="utf-8")

VOICE_ENGINE_DIR = Path(__file__).resolve().parent
if str(VOICE_ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(VOICE_ENGINE_DIR))

from providers.base import VoiceProfile
from providers.vieneu import compute_wav_envelope, get_vieneu_engine, VieNeuLocalProvider


def _wav_info(wav_path: Path) -> tuple[float, int]:
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        dur = wf.getnframes() / float(sr) if sr > 0 else 0.0
    return round(dur, 3), sr


def _synthesize_one(req: dict[str, Any]) -> dict[str, Any]:
    text = str(req.get("text", "")).strip()
    if not text:
        return {"ok": False, "error": "Nội dung văn bản rỗng."}

    voice = str(req.get("voice") or "Hải Đăng")
    out_wav = Path(str(req["out_wav"]))
    ref_audio = req.get("ref_audio") or None
    ref_text = req.get("ref_text") or None
    temp = float(req.get("temperature", 0.65))
    top_k = int(req.get("top_k", 40))
    top_p = float(req.get("top_p", 0.95))
    seed = int(req.get("seed", 4201))

    out_wav.parent.mkdir(parents=True, exist_ok=True)
    mode = "vieneu"

    tts = get_vieneu_engine()
    kwargs: dict[str, Any] = {"text": text}
    if ref_audio:
        kwargs["ref_audio"] = str(ref_audio)
        if ref_text:
            kwargs["ref_text"] = str(ref_text)
    elif voice and voice != "__clone__":
        kwargs["voice"] = voice
    audio = tts.infer(**kwargs)
    tts.save(audio, str(out_wav))

    duration_sec, sample_rate = _wav_info(out_wav)
    envelope = compute_wav_envelope(out_wav, hop_sec=1.0 / 30.0)

    return {
        "ok": True,
        "mode": mode,
        "voice": voice,
        "out_wav": str(out_wav),
        "duration_sec": duration_sec,
        "sample_rate": sample_rate,
        "envelope_fps": 30,
        "envelope": envelope,
    }


def main() -> None:
    if len(sys.argv) >= 2 and sys.argv[1] == "--list-voices":
        catalog = VOICE_ENGINE_DIR / "vieneu_voices.json"
        print(catalog.read_text(encoding="utf-8"))
        return

    if len(sys.argv) >= 2 and sys.argv[1] == "--check":
        try:
            tts = get_vieneu_engine()
            voices = tts.list_preset_voices() if hasattr(tts, "list_preset_voices") else []
            print(json.dumps({"ok": True, "voices_count": len(voices)}, ensure_ascii=False))
        except Exception as exc:
            print(json.dumps({"ok": False, "error": str(exc)}, ensure_ascii=False))
        return

    if len(sys.argv) >= 2 and sys.argv[1] == "--stdin":
        payload = json.loads(sys.stdin.read())
        print(json.dumps(_synthesize_one(payload), ensure_ascii=False))
        return

    if len(sys.argv) >= 2 and sys.argv[1] == "--daemon":
        # Persistent worker: reads one JSON line per request, writes one JSON line response.
        for raw_line in sys.stdin:
            line = raw_line.strip()
            if not line:
                continue
            try:
                req = json.loads(line)
                if req.get("cmd") == "ping":
                    print(json.dumps({"ok": True, "pong": True}), flush=True)
                    continue
                if req.get("cmd") == "quit":
                    print(json.dumps({"ok": True, "bye": True}), flush=True)
                    break
                res = _synthesize_one(req)
                print(json.dumps(res, ensure_ascii=False), flush=True)
            except Exception as exc:
                print(
                    json.dumps(
                        {"ok": False, "error": str(exc), "trace": traceback.format_exc()[-500:]},
                        ensure_ascii=False,
                    ),
                    flush=True,
                )
        return

    print(json.dumps({"ok": False, "error": "Usage: tts_bridge.py [--list-voices|--check|--stdin|--daemon]"}))


if __name__ == "__main__":
    main()
