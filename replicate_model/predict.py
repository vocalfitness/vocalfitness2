"""Replicate model: audio (any format) + known phones per word → phoneme-level forced alignment (Charsiu wav2vec2-FC)."""
from cog import BasePredictor, Input, Path
from transformers import Wav2Vec2ForCTC

from aligner_core import align_file


class Predictor(BasePredictor):
    def setup(self):
        self.model = Wav2Vec2ForCTC.from_pretrained("/src/weights").eval()

    def predict(
        self,
        audio: Path = Input(description="Audio or video file with one speaker (any format ffmpeg can read)"),
        phones: str = Input(description='JSON: one list of ARPAbet phones per word, e.g. [["HH","AY1"],["DH","EH1","R"]]. Empty list = skip word.'),
    ) -> str:
        return align_file(self.model, str(audio), phones)
