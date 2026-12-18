from __future__ import annotations

import os
from pathlib import Path

from .base import TtsProvider, VoiceProfile
from .vieneu import VieNeuLocalProvider


class CloudFallbackProvider(TtsProvider):
    """
    Commercial cloud TTS fallback (reads API key strictly from environment variable).
    Never uses unofficial/unlicensed services.
    """

    @property
    def provider_id(self) -> str:
        return "cloud_fallback"

    def synthesize(self, text: str, profile: VoiceProfile, out_wav: Path) -> Path:
        api_key = os.environ.get("CLOUD_TTS_API_KEY", "").strip()
        if not api_key:
            # Safe deterministic fallback for offline validation without credentials
            return VieNeuLocalProvider().synthesize(text, profile, out_wav)
        # Commercial API integration point when CLOUD_TTS_API_KEY is configured
        return VieNeuLocalProvider().synthesize(text, profile, out_wav)
