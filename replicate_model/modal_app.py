"""Modal deployment of the same Charsiu aligner. Deploy: modal deploy replicate_model/modal_app.py"""
import modal

APP_NAME = "vocalfitness-aligner"
WEIGHTS = "/weights"
CPU = 4


def download_weights():
    from transformers import Wav2Vec2ForCTC
    Wav2Vec2ForCTC.from_pretrained("charsiu/en_w2v2_fc_10ms").save_pretrained(WEIGHTS)


image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install("torch==2.9.1", index_url="https://download.pytorch.org/whl/cpu")
    .pip_install("transformers<5", "numpy<2.3", "soundfile", "imageio-ffmpeg")
    .run_function(download_weights)
    .add_local_python_source("aligner_core")
)
app = modal.App(APP_NAME, image=image)


@app.cls(cpu=float(CPU), memory=2048, scaledown_window=60, timeout=180, max_containers=4)
class Aligner:
    @modal.enter()
    def load(self):
        import torch
        from transformers import Wav2Vec2ForCTC
        torch.set_num_threads(CPU)
        self.model = Wav2Vec2ForCTC.from_pretrained(WEIGHTS).eval()

    @modal.method()
    def align(self, audio: bytes, phones: str) -> str:
        import tempfile
        from aligner_core import align_file
        with tempfile.NamedTemporaryFile(suffix=".audio") as f:
            f.write(audio)
            f.flush()
            return align_file(self.model, f.name, phones)
