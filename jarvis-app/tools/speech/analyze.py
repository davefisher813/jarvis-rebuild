# Reads the runs of measure.mjs (docs/catalog/SPEECH-2026-12-26.md): where in the spoken sentence did the uploaded recording begin, and is the first word in the text?
import sys, json, subprocess, wave, re, statistics as st
import numpy as np
from scipy.signal import correlate
import os
S = os.environ["SPEECH_LAB"]
def wav16(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", "16000", "-"], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768
src = {}
def source(name):
    if name not in src: src[name] = wav16(f"{S}/speech/{name}.wav")
    return src[name]
NUM = {"five": "5", "seven": "7", "six": "6"}
def norm(t):
    w = re.sub(r"[^a-z0-9' ]", " ", t.lower()).split()
    return [NUM.get(x, x) for x in w]
REF = {"f_five": "5 sets of squats at 225.", "h_hey": "Hey, add milk and eggs to the grocery list.", "p_please": "Please remind me to call the dentist tomorrow morning.",
       "s_sunday": "Sunday dinner with Marco at 7.", "sh_she": "She said the invoice is due on Friday.", "th_thursday": "Thursday practice moves to 6 o'clock."}
rows = []
for line in open(sys.argv[1]):
    r = json.loads(line)
    if "error" in r or not r.get("uploads"): rows.append({**r, "bad": True}); continue
    cap = np.concatenate([wav16(u["file"]) for u in r["uploads"]])
    s = source(r["name"])
    c = correlate(cap, s, mode="full", method="fft")
    lag = int(np.argmax(c)) - (len(s) - 1)      # cap[n] ~ s[n - lag]
    d_ms = -lag / 16.0                            # the recording's first sample is this far into the sentence (negative: before it began)
    offset = r["speechAt"] - r["down"]            # he began speaking this long after the touch
    ref = norm(REF[r["name"]]); got = norm(r["text"])
    rows.append({"build": r["build"], "mode": r["mode"], "L": r["L"], "name": r["name"], "offset": round(offset), "want_offset": r["offset"], "n": r["n"],
                 "missing_ms": round(max(0.0, d_ms)), "capture_from_touch_ms": round(offset + d_ms), "first_word": bool(got) and got[0] == ref[0],
                 "whole": got == ref, "text": r["text"], "type": r["uploads"][0]["type"],
                 "ask_after_touch": round((r["asked"][0] - r["down"]) if r["asked"] else float("nan")) if r["asked"] else None,
                 "open_after_touch": round(r["opened"][0] - r["down"]) if r["opened"] else None})
json.dump(rows, open(sys.argv[1].replace(".jsonl", ".rows.json"), "w"), indent=0)
def key(r): return (r["L"] if r["mode"] == "cold" else "-", r["build"] + " " + r["mode"], r["want_offset"])
groups = {}
for r in rows:
    if r.get("bad"): continue
    groups.setdefault(key(r), []).append(r)
print(f"{'mic opens':>9} {'build':<9} {'speaks at':>9} {'runs':>4} {'onset missing ms (median / worst)':>34} {'recording begins vs touch ms (median / worst)':>46} {'first word kept':>15} {'whole sentence':>14}")
for k in sorted(groups, key=lambda k: (str(k[0]), k[1], k[2])):
    g = groups[k]; m = [r["missing_ms"] for r in g]; c = [r["capture_from_touch_ms"] for r in g]
    print(f"{str(k[0]):>9} {k[1]:<9} {k[2]:>+9} {len(g):>4} {st.median(m):>22.0f} / {max(m):<9.0f} {st.median(c):>30.0f} / {max(c):<13.0f} {sum(r['first_word'] for r in g):>8}/{len(g):<6} {sum(r['whole'] for r in g):>7}/{len(g)}")
bad = [r for r in rows if r.get("bad")]
print("runs with no upload or an error:", len(bad))
