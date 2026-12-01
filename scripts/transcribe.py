# Aether — turns one spoken answer of Recall into text, on this machine (docs/adr/0027).
# Usage: python transcribe.py <audio file> [hint]
# The hint is the Question, so the model knows the technical words it may hear. Prints one JSON line:
# {"text": "...", "language": "pt"}. Runs with the Python environment of the video-lesson skill, which has
# faster-whisper and its "small" model, and with ffmpeg; the server sets HF_HUB_OFFLINE=1, so nothing is fetched from the
# network.
# The recording is decoded by ffmpeg into 16 kHz mono samples, the form the model takes: the PyAV that faster-whisper
# would open it with is not always a version it works with.
import json, subprocess, sys
import numpy as np
from faster_whisper import WhisperModel

path = sys.argv[1]
hint = sys.argv[2] if len(sys.argv) > 2 else None
raw = subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", "-i", path, "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], check=True, capture_output=True).stdout
audio = np.frombuffer(raw, dtype=np.float32)
model = WhisperModel("small", device="cpu", compute_type="int8")
segments, info = model.transcribe(audio, language=None, vad_filter=True, beam_size=5, initial_prompt=hint)
text = " ".join(s.text.strip() for s in segments).strip()
print(json.dumps({"text": text, "language": info.language}))
