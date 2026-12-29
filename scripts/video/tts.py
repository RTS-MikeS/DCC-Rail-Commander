"""Speaks each caption with a local Kokoro voice. Nothing is sent over the network.

Reads {"dir", "voice", "texts"} as JSON on stdin, writes <n>.wav into dir, prints the durations in seconds.
Setup (once), from the repo root:
    python -m venv release/tts
    release/tts/Scripts/python -m pip install kokoro-onnx soundfile
and put kokoro-v1.0.onnx and voices-v1.0.bin (kokoro-onnx's "model-files-v1.0" release) in release/tts/.
"""
import json
import re
import sys
from pathlib import Path

import soundfile
from kokoro_onnx import Kokoro

# How to say what the captions spell.
SPOKEN = [
    (r"EX-CSB1", "E X C S B one"),
    (r"CSB1", "C S B one"),
    (r"DCC-EX", "D C C E X"),
    (r"EXRAIL", "X-rail"),
    (r"EX-(?=[A-Z])", "E X "),
    (r"M&W", "M and W"),
]

models = Path(__file__).resolve().parents[2] / "release" / "tts"
job = json.load(sys.stdin)
kokoro = Kokoro(str(models / "kokoro-v1.0.onnx"), str(models / "voices-v1.0.bin"))
lengths = []
for n, text in enumerate(job["texts"]):
    for written, spoken in SPOKEN:
        text = re.sub(written, spoken, text)
    lang = "en-gb" if job["voice"].startswith("b") else "en-us"
    samples, rate = kokoro.create(text, voice=job["voice"], speed=1.0, lang=lang)
    soundfile.write(Path(job["dir"]) / f"{n}.wav", samples, rate)
    lengths.append(len(samples) / rate)
print(json.dumps(lengths))
