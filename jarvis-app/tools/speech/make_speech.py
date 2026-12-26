# The six sentences the speech measurements say (docs/catalog/SPEECH-2026-12-26.md), made by a local voice so no person's recording is in the repo.
#   cd $SPEECH_LAB && mkdir -p speech && python make_speech.py <a piper voice .onnx>
import sys, wave, json, numpy as np
from piper import PiperVoice
voice = PiperVoice.load(sys.argv[1])
# Soft onsets on purpose: s, p, th, f, sh, h.
S = {
  "s_sunday": "Sunday dinner with Marco at seven.",
  "p_please": "Please remind me to call the dentist tomorrow morning.",
  "th_thursday": "Thursday practice moves to six o'clock.",
  "f_five": "Five sets of squats at two twenty five.",
  "sh_she": "She said the invoice is due on Friday.",
  "h_hey": "Hey, add milk and eggs to the grocery list.",
}
out = {}
for k, text in S.items():
    pcm = b"".join(c.audio_int16_bytes for c in voice.synthesize(text))
    a = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768
    sr = voice.config.sample_rate
    # trim leading/trailing digital silence so that sample 0 is the speech onset
    thr = 0.004
    idx = np.where(np.abs(a) > thr)[0]
    a = a[idx[0]: idx[-1] + int(0.05 * sr)]
    # resample to 48k (linear is fine for a source)
    n = int(len(a) * 48000 / sr)
    b = np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)
    w = wave.open(f"speech/{k}.wav", "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000)
    w.writeframes((np.clip(b, -1, 1) * 32767).astype(np.int16).tobytes()); w.close()
    out[k] = {"text": text, "seconds": round(n / 48000, 3)}
json.dump(out, open("speech/index.json", "w"), indent=1)
print(out)
