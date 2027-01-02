"""Private CPU speech-analysis service for the Flowt backend."""
import hmac
import json
import os
from pathlib import Path
from http.server import BaseHTTPRequestHandler, HTTPServer
import subprocess
import tempfile

import av
import numpy as np
import onnxruntime as ort
import wave

MAX_BYTES = 8_000_000
RATE = 16000
MAX_SAMPLES = RATE * 1210
FRAME = 320


def decode_audio(path):
    frames = []
    count = 0
    with av.open(str(path)) as media:
        if not media.streams.audio:
            raise ValueError("Audio track required")
        converter = av.AudioResampler(format="s16", layout="mono", rate=RATE)
        for frame in media.decode(audio=0):
            for block in converter.resample(frame):
                samples = block.to_ndarray().reshape(-1)
                count += len(samples)
                if count > MAX_SAMPLES:
                    raise ValueError("Recording too long")
                frames.append(samples)
        frames.extend(block.to_ndarray().reshape(-1) for block in converter.resample(None))
    if not frames:
        raise ValueError("Empty audio")
    return np.concatenate(frames)


def runs(mask, max_gap=0):
    points = np.flatnonzero(mask)
    return [(int(g[0]), int(g[-1])+1)
            for g in np.split(points, np.flatnonzero(np.diff(points) > max_gap+1)+1) if len(g)]


def timing(samples):
    frames = samples[:len(samples)//FRAME*FRAME].astype(np.float32).reshape(-1, FRAME) / 32768
    rms = np.sqrt(np.mean(frames*frames, axis=1))
    signal = rms >= .01
    gaps = [[start*20, end*20] for start, end in runs(rms < 10**(-50/20))
            if end-start >= 18 and signal[max(0, start-5):start].any() and signal[end:end+5].any()]
    voice = [[a*20, b*20] for a,b in runs(signal, max_gap=3) if b-a >= 3]
    return gaps, voice


def filler_events(samples, detector):
    parts = []
    for offset in range(0, len(samples), RATE*4):
        start = max(0, offset-RATE)
        audio = samples[start:offset+RATE*5].astype(np.float32) / 32768
        if len(audio) < RATE:
            audio = np.pad(audio, (0, RATE-len(audio)))
        probs = detector.run(["probs"], {"audio": audio[None, :]})[0][0, :, 1:3]
        first = (offset-start)//FRAME
        frames = min(200, (len(samples)-offset+FRAME-1)//FRAME)
        parts.append(probs[first:first+frames])
    probabilities = np.concatenate(parts)
    return [{"startMs": a*20, "endMs": b*20, "label": ("uh","um")[int(probabilities[a:b].sum(axis=0).argmax())]}
            for a,b in runs(probabilities.sum(axis=1) >= .35, max_gap=3) if b-a >= 4]


def analyse(data, cli, model, detector):
    with tempfile.TemporaryDirectory(prefix="flowt-speech-") as tmp:
        directory = Path(tmp)
        source = directory / "recording"
        source.write_bytes(data)
        samples = decode_audio(source)
        audio = directory / "mic.wav"
        with wave.open(str(audio), "wb") as mic:
            mic.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
            mic.writeframes(samples.astype("<i2", copy=False).tobytes())
        result = directory / "result"
        subprocess.run([cli, "-m", model, "-f", str(audio), "-l", "en", "-t", "4", "-ng",
                        "--transcript-mode", "verbatim", "--require-word-timestamps", "-ojf", "-of", str(result)],
                       cwd=directory, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True, timeout=155)
        payload = json.loads(result.with_suffix(".json").read_text(encoding="utf-8"))
    words = [{"text": w["text"], "startMs": w["offsets"]["from"], "endMs": w["offsets"]["to"]}
             for segment in payload["transcription"] for w in segment["words"]]
    gaps, voice = timing(samples)
    return {"source": "cohere-transcribe-2-nano", "durationMs": round(len(samples)*1000/RATE),
            "words": words, "quietGaps": gaps, "voiceSpans": voice, "fillers": filler_events(samples, detector),
            "clipped": float(np.mean(np.abs(samples.astype(np.int32)) >= 32740))}


def load_models():
    assets = Path(__file__).resolve().parent / "assets"
    cli, model, acoustic = [
        str(Path(os.environ.get(key, assets / name)).resolve(strict=True))
        for key, name in (
            ("FLOWT_CRISPASR_PATH", "crispasr"),
            ("FLOWT_COHERE_MODEL_PATH", "nano.gguf"),
            ("FLOWT_FRAMEHOLD_MODEL_PATH", "filler.onnx"),
        )
    ]
    options = ort.SessionOptions()
    options.intra_op_num_threads = 2
    options.inter_op_num_threads = 1
    detector = ort.InferenceSession(acoustic, sess_options=options, providers=["CPUExecutionProvider"])
    return cli, model, detector


def main():
    token = os.environ["FLOWT_SPEECH_TOKEN"]
    if len(token) < 24:
        raise SystemExit("FLOWT_SPEECH_TOKEN must contain at least 24 characters")
    cli, model, detector = load_models()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_args):
            pass

        def do_GET(self):
            if self.path not in ('/healthz', '/kaithhealth'):
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header('Content-Length', '0')
            self.end_headers()

        def do_POST(self):
            if self.path != "/analyse":
                self.send_error(404)
                return
            if not hmac.compare_digest(self.headers.get("Authorization", ""), "Bearer " + token):
                self.send_error(401)
                return
            try:
                size = int(self.headers.get("Content-Length", ""))
            except ValueError:
                size = 0
            if not 0 < size <= MAX_BYTES:
                self.send_error(413)
                return
            try:
                self.connection.settimeout(20)
                data = self.rfile.read(size)
                if len(data) != size:
                    raise ValueError("Incomplete recording")
                response = json.dumps(analyse(data, cli, model, detector), ensure_ascii=False).encode()
            except (ValueError, OSError, subprocess.SubprocessError, av.FFmpegError):
                self.send_error(422, "Recording analysis unavailable")
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(response)))
            self.end_headers()
            try:
                self.wfile.write(response)
            except (BrokenPipeError, ConnectionResetError):
                pass

    host = os.environ.get("FLOWT_SPEECH_HOST", "127.0.0.1")
    port = int(os.environ.get("PORT") or os.environ.get("FLOWT_SPEECH_PORT", "8821"))
    HTTPServer((host, port), Handler).serve_forever()


if __name__ == "__main__":
    main()
