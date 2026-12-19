from __future__ import annotations

import hashlib
import math
import os
import struct
import sys
import wave
from pathlib import Path
from typing import Any

from .base import TtsProvider, VoiceProfile

VOICE_ENGINE_DIR = Path(__file__).resolve().parent.parent
VIENEU_LOCAL_DIR = VOICE_ENGINE_DIR / "vieneu_local"

_CACHED_TTS: Any = None
_CACHED_MODEL_ERROR: str | None = None


def _ensure_vieneu_path() -> None:
    if VIENEU_LOCAL_DIR.exists() and str(VIENEU_LOCAL_DIR) not in sys.path:
        sys.path.insert(0, str(VIENEU_LOCAL_DIR))


def get_vieneu_engine() -> Any:
    """Lazy-loads local VieNeu-TTS v3 Turbo engine from copied package + HF cache."""
    global _CACHED_TTS, _CACHED_MODEL_ERROR
    if _CACHED_TTS is not None:
        return _CACHED_TTS
    if _CACHED_MODEL_ERROR is not None:
        raise RuntimeError(_CACHED_MODEL_ERROR)

    _ensure_vieneu_path()
    try:
        # Prefer local HF cache without hitting network if already downloaded
        os.environ.setdefault("HF_HUB_OFFLINE", "1")
        from vieneu import Vieneu  # type: ignore[import-not-found]

        try:
            _CACHED_TTS = Vieneu(mode="v3turbo")
        except Exception:
            os.environ.pop("HF_HUB_OFFLINE", None)
            _CACHED_TTS = Vieneu(mode="v3turbo")
        return _CACHED_TTS
    except Exception as exc:
        _CACHED_MODEL_ERROR = str(exc)
        raise


def compute_wav_envelope(wav_path: Path, hop_sec: float = 1.0 / 30.0) -> list[float]:
    """Computes normalized RMS energy envelope [0..1] per frame for lip-sync."""
    with wave.open(str(wav_path), "rb") as wf:
        sr = wf.getframerate()
        n_channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        raw = wf.readframes(wf.getnframes())

    if sampwidth != 2 or not raw:
        return []

    total_samples = len(raw) // (2 * n_channels)
    samples = struct.unpack(f"<{total_samples * n_channels}h", raw)
    if n_channels > 1:
        mono = [samples[i] / 32768.0 for i in range(0, len(samples), n_channels)]
    else:
        mono = [s / 32768.0 for s in samples]

    hop = max(1, int(sr * hop_sec))
    rms_values: list[float] = []
    for start in range(0, len(mono), hop):
        chunk = mono[start : start + hop]
        if not chunk:
            break
        sq = sum(x * x for x in chunk) / len(chunk)
        rms_values.append(math.sqrt(sq))

    if not rms_values:
        return []

    peak = max(rms_values)
    # Gate low noise floor and normalize gently
    norm_ref = max(peak, 0.08)
    out: list[float] = []
    for v in rms_values:
        val = (v / norm_ref) if v > 0.008 else 0.0
        out.append(round(min(1.0, max(0.0, val)), 3))
    return out


class VieNeuLocalProvider(TtsProvider):
    """
    Local VieNeu-TTS v3 Turbo provider (48kHz).
    Uses copied `voice-engine/vieneu_local` package and pre-cached HF weights.
    Falls back to deterministic 48kHz calibration WAV only if model cannot load.
    """

    @property
    def provider_id(self) -> str:
        return "vieneu"

    def synthesize(
        self,
        text: str,
        profile: VoiceProfile,
        out_wav: Path,
        voice: str | None = None,
        ref_audio: str | None = None,
        ref_text: str | None = None,
    ) -> Path:
        out_wav.parent.mkdir(parents=True, exist_ok=True)
        try:
            tts = get_vieneu_engine()
            kwargs: dict[str, Any] = {"text": text}
            if ref_audio:
                kwargs["ref_audio"] = ref_audio
                if ref_text:
                    kwargs["ref_text"] = ref_text
            elif voice and voice != "__clone__":
                kwargs["voice"] = voice
            audio = tts.infer(**kwargs)
            tts.save(audio, str(out_wav))
            return out_wav
        except Exception:
            return self._fallback_calibration_wav(text, profile, out_wav)

    def _fallback_calibration_wav(self, text: str, profile: VoiceProfile, out_wav: Path) -> Path:
        sr = 48000
        word_count = max(1, len(text.split()))
        duration_sec = max(1.6, word_count * 0.29)
        total_samples = int(sr * duration_sec)
        digest = int(hashlib.sha256(f"{text}:{profile.seed}".encode("utf-8")).hexdigest()[:8], 16)
        base_freq = 165.0 + (digest % 55)

        frames = bytearray()
        for i in range(total_samples):
            t = i / sr
            env = math.sin(min(1.0, t / 0.05) * math.pi / 2) * math.sin(
                min(1.0, (duration_sec - t) / 0.08) * math.pi / 2
            )
            syllable = 0.5 + 0.5 * math.sin(2 * math.pi * 4.5 * t)
            sample = int(
                max(-1.0, min(1.0, math.sin(2 * math.pi * base_freq * t) * 0.18 * env * syllable))
                * 32767
            )
            frames.extend(struct.pack("<h", sample))

        with wave.open(str(out_wav), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(bytes(frames))

        return out_wav
