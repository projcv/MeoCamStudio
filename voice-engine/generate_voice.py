from __future__ import annotations

import hashlib
import json
import re
import sys
import wave
from pathlib import Path
from typing import Any

from align import align_audio_line
from providers.base import TtsProvider, VoiceProfile
from providers.cloud_fallback import CloudFallbackProvider
from providers.vieneu import VieNeuLocalProvider

ROOT = Path(__file__).resolve().parent.parent
VOICE_DIR = Path(__file__).resolve().parent


def apply_pronunciation_map(text: str, rules: list[dict[str, Any]]) -> str:
    """Applies pronunciation-map.json ONLY to a TTS copy; subtitles keep original display text."""
    result = text
    for rule in rules:
        pattern = re.escape(str(rule["pattern"]))
        replacement = str(rule["tts"])
        flags = re.IGNORECASE if rule.get("case", "insensitive") == "insensitive" else 0
        result = re.sub(pattern, replacement, result, flags=flags)
    return result


def select_provider(provider_name: str) -> TtsProvider:
    if provider_name == "cloud_fallback":
        return CloudFallbackProvider()
    return VieNeuLocalProvider()


def wav_duration_sec(wav_path: Path) -> float:
    with wave.open(str(wav_path), "rb") as wf:
        return wf.getnframes() / float(wf.getframerate())


def generate_episode_voice(slug: str) -> Path:
    ep_dir = ROOT / "episodes" / slug
    script_path = ep_dir / "script.md"
    if not script_path.exists():
        raise FileNotFoundError(f"Missing {script_path}")

    studio_cfg = json.loads((ROOT / "config" / "studio.config.json").read_text(encoding="utf-8"))
    profiles_data = json.loads((VOICE_DIR / "profiles.json").read_text(encoding="utf-8"))
    pron_data = json.loads((VOICE_DIR / "pronunciation-map.json").read_text(encoding="utf-8"))

    provider = select_provider(studio_cfg.get("tts", {}).get("provider", "vieneu"))
    audio_dir = ep_dir / "audio"
    audio_dir.mkdir(parents=True, exist_ok=True)
    cache_index_path = audio_dir / ".voice-cache.json"
    cache_index: dict[str, str] = (
        json.loads(cache_index_path.read_text(encoding="utf-8"))
        if cache_index_path.exists()
        else {}
    )

    lines_out: list[dict[str, Any]] = []
    cursor = 0.35
    current_mood = "neutral"

    for raw in script_path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\{#(L\d{3,})\s*([^}]*)\}\s*(.+)$", raw.strip())
        if not m:
            continue
        line_id, attrs_raw, raw_text = m.group(1), m.group(2), m.group(3).strip()
        mood_m = re.search(r"mood=([a-z_]+)", attrs_raw)
        if mood_m:
            current_mood = mood_m.group(1)

        profile_key = f"meocam_{current_mood}" if f"meocam_{current_mood}" in profiles_data["profiles"] else "meocam_dramatic"
        p_raw = profiles_data["profiles"][profile_key]
        profile = VoiceProfile(
            name=profile_key,
            mood=p_raw["mood"],
            temp=float(p_raw["temp"]),
            top_k=int(p_raw["top_k"]),
            top_p=float(p_raw["top_p"]),
            silence_p=float(p_raw["silence_p"]),
            seed=int(p_raw["seed"]),
        )

        display_text = re.sub(r"\[[^\]]+\]", "", raw_text).strip()
        tts_text = apply_pronunciation_map(display_text, pron_data.get("rules", []))

        line_hash = hashlib.sha256(
            f"{tts_text}|{profile_key}|{profile.seed}|{provider.provider_id}|v1".encode("utf-8")
        ).hexdigest()[:16]
        wav_path = audio_dir / f"{line_id}.wav"

        if cache_index.get(line_id) != line_hash or not wav_path.exists():
            provider.synthesize(tts_text, profile, wav_path)
            cache_index[line_id] = line_hash

        dur = wav_duration_sec(wav_path)
        start = round(cursor, 3)
        end = round(start + dur, 3)
        words, align_mode = align_audio_line(wav_path, display_text, start, end)

        lines_out.append(
            {
                "id": line_id,
                "wav": f"audio/{line_id}.wav",
                "start": start,
                "end": end,
                "words": words,
                "align": align_mode,
            }
        )
        cursor = end + 0.32

    cache_index_path.write_text(json.dumps(cache_index, indent=2), encoding="utf-8")
    timings_path = ep_dir / "timings.json"
    timings_payload = {
        "version": 1,
        "audio_sr": 48000,
        "total_sec": round(cursor + 0.35, 3),
        "lines": lines_out,
    }
    timings_path.write_text(json.dumps(timings_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return timings_path


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python3 voice-engine/generate_voice.py <slug>")
        sys.exit(1)
    out = generate_episode_voice(sys.argv[1])
    print(f"Generated timings: {out}")
