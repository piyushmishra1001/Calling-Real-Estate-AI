"""Render a 3D call reel. Usage: render.py spec.json voices_dir out.mp4 [--stills 1,5,20]
Needs: npm install && npm run build here, ffmpeg, Google Chrome, python playwright and numpy, system fonts Inter and Lora."""
import json, subprocess, sys, wave
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from playwright.sync_api import sync_playwright
HERE = Path(__file__).parent; FPS, SR = 30, 44100
work = HERE / "work"

def load(path):
    with wave.open(str(path)) as w:
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(float) / 32768
        if w.getnchannels() > 1: a = a.reshape(-1, w.getnchannels()).mean(1)
        return np.interp(np.arange(0, len(a) / w.getframerate(), 1 / SR), np.arange(len(a)) / w.getframerate(), a)

def prepare(spec_path, voices):
    raw = json.loads(Path(spec_path).read_text()); t = 1.3; turns = []; clips = []
    for role, key, text, en in raw["turns"]:
        a = load(Path(voices) / f"{key}.wav"); clips.append((t, a))
        turns.append({"role": role, "text": text, "en": en, "start": t, "end": t + len(a) / SR}); t += len(a) / SR + 0.28
    result_at, end_at = t, t + 3.0; total = end_at + 5.2
    voice = np.zeros(int(total * SR))
    for s, a in clips: i = int(s * SR); voice[i:i + len(a)] += a
    n = int(total * FPS); loud = np.array([np.sqrt((c ** 2).mean()) for c in np.array_split(voice, n)])
    loud = np.convolve(np.clip(loud / np.percentile(loud, 97), 0, 1), [.2, .6, .2], "same")
    tt = np.arange(len(voice)) / SR; bell = np.zeros(len(voice))
    for base, notes in ((result_at + .15, (659.25, 987.77)), (end_at + .3, (523.25, 659.25, 783.99, 1046.5))):
        for k, f in enumerate(notes):
            x = np.clip(tt - base - k * .14, 0, None); bell += .09 * np.sin(2 * np.pi * f * x) * np.exp(-x * 3.2)
    mix = np.clip(voice * .9 / max(1e-6, np.abs(voice).max()) + bell, -1, 1)
    work.mkdir(exist_ok=True)
    with wave.open(str(work / "mix.wav"), "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix * 32000).astype(np.int16).tobytes())
    spec = {**raw, "turns": turns, "resultAt": result_at, "endAt": end_at, "amp": [round(float(x), 3) for x in loud], "fps": FPS}
    (HERE / "spec.js").write_text("window.SPEC=" + json.dumps(spec, ensure_ascii=False))
    return n

def frames(job):
    ids, ext = job
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": 1080, "height": 1920}); pg.on("pageerror", lambda e: print("PAGE ERROR", e, flush=True))
        pg.goto((HERE / "index.html").as_uri()); pg.wait_for_function("window.READY", timeout=60000)
        for i in ids:
            pg.evaluate("t => window.seek(t)", i / FPS)
            pg.screenshot(path=str(work / f"{i:05d}.{ext}"), **({"type": "jpeg", "quality": 94} if ext == "jpg" else {}))
        b.close()

if __name__ == "__main__":
    spec, voices, out = sys.argv[1:4]; n = prepare(spec, voices); print("frames", n, "seconds", n / FPS, flush=True)
    if "--stills" in sys.argv:
        frames(([int(float(x) * FPS) for x in sys.argv[-1].split(",")], "png")); sys.exit()
    for f in work.glob("*.jpg"): f.unlink()
    with ProcessPoolExecutor(2) as ex: list(ex.map(frames, [(range(k, n, 2), "jpg") for k in range(2)]))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", str(work / "%05d.jpg"), "-i", str(work / "mix.wav"), "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", out], check=True)
