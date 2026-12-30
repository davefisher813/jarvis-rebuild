# A local stand-in for the transcriber, for the speech measurements only (docs/catalog/SPEECH-2026-12-26.md): faster-whisper on this machine.
# POST audio (any container ffmpeg reads, or raw samples with x-pcm-rate) -> {"text": ...}. Nothing leaves the machine.
#   python standin_transcriber.py 8791 [model]
import sys, json, io, subprocess, tempfile, os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import numpy as np
from faster_whisper import WhisperModel
MODEL = sys.argv[2] if len(sys.argv) > 2 else "small.en"
model = WhisperModel(MODEL, device="cpu", compute_type="int8")
import threading
lock = threading.Lock()
def decode(body, pcm_rate=None):
    if pcm_rate:
        a = np.frombuffer(body, dtype=np.int16).astype(np.float32) / 32768
        if pcm_rate != 16000:
            n = int(len(a) * 16000 / pcm_rate)
            a = np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)
        return a
    with tempfile.NamedTemporaryFile(delete=False) as f: f.write(body); name = f.name
    try:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", name, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], capture_output=True).stdout
    finally: os.unlink(name)
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers.get("content-length", "0")); body = self.rfile.read(n)
        rate = self.headers.get("x-pcm-rate")
        a = decode(body, int(rate) if rate else None)
        text = ""
        if len(a) > 1600:
            with lock:
                segs, _ = model.transcribe(a, language="en", beam_size=1, vad_filter=False, condition_on_previous_text=False)
                text = " ".join(s.text.strip() for s in segs).strip()
        out = json.dumps({"text": text, "seconds": round(len(a) / 16000, 3)}).encode()
        self.send_response(200); self.send_header("content-type", "application/json"); self.send_header("content-length", str(len(out))); self.end_headers(); self.wfile.write(out)
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[1])), H).serve_forever()
