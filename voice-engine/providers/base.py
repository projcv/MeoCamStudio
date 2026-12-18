from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class VoiceProfile:
    name: str
    mood: str
    temp: float
    top_k: int
    top_p: float
    silence_p: float
    seed: int


class TtsProvider(ABC):
    """Abstract interface for local (VieNeu-TTS) and commercial cloud fallback providers."""

    @property
    @abstractmethod
    def provider_id(self) -> str:
        ...

    @abstractmethod
    def synthesize(self, text: str, profile: VoiceProfile, out_wav: Path) -> Path:
        """Synthesize 48kHz mono WAV to out_wav and return path."""
        ...
