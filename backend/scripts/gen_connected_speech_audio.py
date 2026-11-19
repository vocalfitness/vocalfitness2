"""Generate RP (George) audio for the Connected Speech lesson: natural + word-by-word versions.
Run: cd /app/backend && python scripts/gen_connected_speech_audio.py [--force]"""
import json
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
load_dotenv(ROOT / ".env")

from elevenlabs import VoiceSettings  # noqa: E402
from routers.elevenlabs import _get_elevenlabs_client  # noqa: E402
from utils.studio_model import RP_VOICE_GEORGE  # noqa: E402

SRC = ROOT.parent / "frontend/protected/lessons/connectedSpeech/examples.json"
OUT = ROOT / "lesson_audio/connected-speech"


def main(force: bool):
    client = _get_elevenlabs_client()
    OUT.mkdir(parents=True, exist_ok=True)
    settings = VoiceSettings(stability=0.6, similarity_boost=0.85, style=0.0, use_speaker_boost=True)
    for ex in json.loads(SRC.read_text()):
        words = ex["text"].replace("-", " ").split()
        versions = {"nat": ex["text"][0].upper() + ex["text"][1:], "slow": ' <break time="0.7s" /> '.join(words)}
        for kind, text in versions.items():
            f = OUT / f"{ex['id']}-{kind}.mp3"
            if f.exists() and not force:
                continue
            audio = b"".join(client.text_to_speech.convert(text=text, voice_id=RP_VOICE_GEORGE, model_id="eleven_multilingual_v2",
                                                           voice_settings=settings, output_format="mp3_44100_128"))
            f.write_bytes(audio)
            print(f"{f.name} {len(audio)}B")


if __name__ == "__main__":
    main("--force" in sys.argv)
