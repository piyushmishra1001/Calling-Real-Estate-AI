import sys, math, subprocess, wave, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, "/home/claude/cw/reels/tool")
from render3d import sphere, soft_shadow, lora, inter, LORA, LORA_I, GREEN, INK, ORANGE
W, H, FPS, T = 1080, 1920, 30, 21.6
VOICE = [(0.3, "m1.wav"), (2.7, "m2.wav"), (5.8, "m3.wav"), (13.9, "m4.wav")]
SUBS = [(0.3, 2.0, "Hello, 2027!"), (2.7, 5.3, "New year. Every lead, called."), (5.8, 13.5, "Our New Year offer: zero setup, no agent fee, and just ₹4.5 a minute on the 10,000-minute plan."), (13.9, 20.4, "Only for the first 10 customers. Comment \"NEWYEAR\" to claim, or book a demo at callwale.com.")]
GOLD = (214, 150, 40)
# background
g = np.linspace(0, 1, H)[:, None]
top, bot = np.array([247, 244, 235]), np.array([226, 239, 230])
bg = Image.fromarray(np.broadcast_to((top * (1 - g) + bot * g)[:, None, :], (H, W, 3)).astype(np.uint8), "RGB")
bl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(bl)
bd.ellipse([-300, 1100, 560, 1900], fill=(150, 205, 180, 90)); bd.ellipse([600, -250, 1400, 520], fill=(255, 210, 150, 90))
bl = bl.filter(ImageFilter.GaussianBlur(130)); bg.paste(bl, (0, 0), bl)
d = ImageDraw.Draw(bg); f = inter(34, True); a1 = d.textlength("CallWale ", font=f); x0 = (W - a1 - d.textlength("AI", font=f)) / 2
d.text((x0, 104), "CallWale ", font=f, fill=GREEN); d.text((x0 + a1, 104), "AI", font=f, fill=ORANGE)
# confetti: 3D spheres
random.seed(7)
palette = [((22, 118, 88), (6, 48, 36)), ((240, 175, 70), (170, 95, 20)), ((60, 150, 115), (12, 70, 50))]
spheres = {}
conf = []
for i in range(26):
    r = random.choice([10, 14, 18, 24, 30]); c = random.randrange(3)
    key = (r, c)
    if key not in spheres: spheres[key] = sphere(r, *palette[c])
    conf.append([random.uniform(40, W - 40), random.uniform(-1900, 0), random.uniform(90, 200), random.uniform(0, 6.28), key])
def big_number(text, size):
    f = lora(LORA, size, 600)
    tmp = Image.new("RGBA", (W, size + 80), (0, 0, 0, 0)); td = ImageDraw.Draw(tmp)
    w = td.textlength(text, font=f); x = (W - w) / 2
    # extruded 3D: stacked offsets
    for k in range(14, 0, -1):
        td.text((x + k * 1.2, 20 + k * 1.6), text, font=f, fill=(8 + k * 2, 60 + k * 2, 44 + k))
    # face with vertical gradient
    face = Image.new("L", tmp.size, 0); ImageDraw.Draw(face).text((x, 20), text, font=f, fill=255)
    grad = np.linspace(0, 1, tmp.size[1])[:, None]
    col = (np.array([46, 160, 118]) * (1 - grad) + np.array([15, 92, 69]) * grad)
    colimg = Image.fromarray(np.broadcast_to(col[:, None, :], (tmp.size[1], W, 3)).astype(np.uint8), "RGB")
    tmp.paste(colimg, (0, 0), face)
    # shine
    shine = Image.new("L", tmp.size, 0); ImageDraw.Draw(shine).text((x, 20), text, font=f, fill=70)
    m = np.array(shine); m[int(tmp.size[1] * 0.55):] = 0
    tmp.paste(Image.new("RGB", tmp.size, (255, 255, 255)), (0, 0), Image.fromarray(m))
    return tmp
n2026, n2027 = big_number("2026", 300), big_number("2027", 300)
# offer card
cw, ch = 900, 600
card = Image.new("RGBA", (cw, ch), (0, 0, 0, 0)); cd = ImageDraw.Draw(card)
cd.rounded_rectangle([0, 0, cw - 1, ch - 1], radius=48, fill=(255, 255, 255, 248), outline=(255, 255, 255), width=2)
cd.rounded_rectangle([40, 40, 470, 96], radius=28, fill=(253, 238, 210))
cd.text((64, 50), "NEW YEAR OFFER", font=inter(30, True), fill=(150, 90, 10))
y = 130
for big, small in (("₹0 setup. No agent fee.", "Save ₹6,000 on every AI agent"), ("₹4.5 per minute", "on the 10,000-minute plan")):
    cd.ellipse([44, y + 14, 80, y + 50], fill=GREEN); cd.line([(52, y + 32), (60, y + 41), (73, y + 23)], fill=(255, 255, 255), width=5)
    xx = 104
    for part in big.split("₹"):
        if xx > 104 or big.startswith("₹") and part == big.split("₹")[0] and False: pass
    parts = big.split("₹"); xx = 104
    for i, part in enumerate(parts):
        if i > 0:
            rf = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-SemiBold.otf", 54); cd.text((xx, y + 4), "₹", font=rf, fill=INK); xx += cd.textlength("₹", font=rf) + 2
        if part:
            lf_ = lora(LORA, 58, 600); cd.text((xx, y), part, font=lf_, fill=INK); xx += cd.textlength(part, font=lf_)
    cd.text((106, y + 78), small, font=inter(34), fill=(95, 108, 100)); y += 170
cd.line([(44, y + 4), (cw - 44, y + 4)], fill=(230, 235, 231), width=2)
cd.text((44, y + 26), "For the first 10 customers only.", font=inter(36, True), fill=GREEN)
cd.text((44, y + 76), "Phone number rental extra.", font=inter(28), fill=(130, 140, 134))
card_sh = soft_shadow(cw, ch, 48, 30, 80)
# audio: gentle original chime pad
sr = 44100; t = np.arange(int(sr * T)) / sr
aud = np.zeros_like(t)
for (st, fr) in [(0.4, 523.25), (0.9, 659.25), (1.4, 783.99), (3.0, 1046.5), (6.0, 659.25), (6.3, 783.99), (6.6, 987.77), (13.8, 523.25), (14.1, 783.99), (14.4, 1046.5)]:
    m = t >= st; tt = t[m] - st
    aud[m] += 0.12 * np.sin(2 * np.pi * fr * tt) * np.exp(-tt * 2.2) + 0.04 * np.sin(2 * np.pi * fr * 2 * tt) * np.exp(-tt * 3)
pad = 0.035 * (np.sin(2 * np.pi * 130.81 * t) + np.sin(2 * np.pi * 196 * t) + np.sin(2 * np.pi * 261.63 * t)) * np.minimum(1, t / 2) * np.minimum(1, (T - t) / 1.5)
aud = (aud + pad) * 0.45
with wave.open("/home/claude/cw/reels/ny/chime.wav", "w") as _cw:
    _cw.setnchannels(1); _cw.setsampwidth(2); _cw.setframerate(sr); _cw.writeframes((np.clip(aud, -1, 1) * 32000).astype(np.int16).tobytes())
import wave as _w
for (st, fn) in VOICE:
    with _w.open("/home/claude/cw/reels/ny/" + fn) as vf:
        vr = vf.getframerate(); va = np.frombuffer(vf.readframes(vf.getnframes()), dtype=np.int16).astype(np.float32) / 32768.0
        if vf.getnchannels() > 1: va = va.reshape(-1, vf.getnchannels()).mean(1)
    va = np.interp(np.linspace(0, len(va), int(len(va) * sr / vr), endpoint=False), np.arange(len(va)), va)
    i0 = int(st * sr); aud[i0:i0 + len(va)] += va[:len(aud) - i0] * 0.95
aud = np.clip(aud, -1, 1)
with wave.open("/home/claude/cw/reels/ny/a.wav", "w") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((aud * 32000).astype(np.int16).tobytes())
def ease(x): x = max(0, min(1, x)); return 1 - (1 - x) ** 3
def fade_paste(im, layer, pos, a):
    if a <= 0: return
    if a < 1:
        layer = layer.copy(); layer.putalpha(Image.fromarray((np.array(layer.getchannel("A")) * a).astype(np.uint8)))
    im.paste(layer, pos, layer)
out = sys.argv[1]
proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", "/home/claude/cw/reels/ny/a.wav",
                         "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
txt1 = lora(LORA, 78, 520); txt2 = lora(LORA_I, 78, 520)
for fi in range(int(T * FPS)):
    s = fi / FPS; im = bg.copy(); dr = ImageDraw.Draw(im)
    for c in conf:
        y = c[1] + c[2] * s; x = c[0] + math.sin(s * 1.5 + c[3]) * 20
        if -60 < y < H: sp = spheres[c[4]]; im.paste(sp, (int(x), int(y)), sp)
    # phase 1: 2026 -> 2027 flip (0-3.2s), then number moves up and shrinks
    ny = 380
    if s < 1.6:
        fade_paste(im, n2026, (0, ny), ease(s / 0.5))
    elif s < 2.4:
        k = (s - 1.6) / 0.8
        fade_paste(im, n2026, (0, int(ny - 160 * ease(k))), 1 - ease(k))
        fade_paste(im, n2027, (0, int(ny + 160 * (1 - ease(k)))), ease(k))
    else:
        k = ease((s - 5.2) / 0.8) if s > 5.2 else 0
        sc = 1 - 0.45 * k; layer = n2027.resize((int(W * sc), int(n2027.size[1] * sc))) if k > 0 else n2027
        fade_paste(im, layer, (int((W - layer.size[0]) / 2), int(ny - 170 * k)), 1)
    # headline (2.6 - 5.2), then stays smaller under number
    if s > 2.6:
        a = ease((s - 2.6) / 0.6); yy = 820 if s < 5.2 else int(820 - 300 * ease((s - 5.2) / 0.8))
        l1, l2 = "New year.", "Every lead, called."
        for (tx, ff, col, oy) in ((l1, txt1, INK, 0), (l2, txt2, GREEN, 96)):
            tw = dr.textlength(tx, font=ff); layer = Image.new("RGBA", (int(tw) + 10, 120), (0, 0, 0, 0)); ImageDraw.Draw(layer).text((4, 0), tx, font=ff, fill=col)
            fade_paste(im, layer, (int((W - tw) / 2), yy + oy + int(30 * (1 - a))), a)
    # offer card (from 5.6s)
    if s > 5.6:
        a = ease((s - 5.6) / 0.7); cy = int(760 + 120 * (1 - a)) + int(math.sin(s * 1.4) * 6)
        fade_paste(im, card_sh, ((W - cw) // 2 - 60, cy - 60 + 18), a); fade_paste(im, card, ((W - cw) // 2, cy), a)
    # CTA (from 8.5s)
    if s > 13.8:
        a = ease((s - 13.8) / 0.6); btn = Image.new("RGBA", (760, 120), (0, 0, 0, 0)); bdr = ImageDraw.Draw(btn)
        bdr.rounded_rectangle([0, 0, 759, 119], radius=60, fill=GREEN); ct = "Comment \"NEWYEAR\" to claim"; cf = inter(44, True)
        bdr.text(((760 - bdr.textlength(ct, font=cf)) / 2, 34), ct, font=cf, fill=(255, 255, 255))
        fade_paste(im, soft_shadow(760, 120, 60, 24, 90), (160 - 60, 1470 - 60 + 16), a); fade_paste(im, btn, (160, 1470), a)
        lt = "or book a demo at callwale.com"; lf = inter(36); layer = Image.new("RGBA", (W, 60), (0, 0, 0, 0)); ImageDraw.Draw(layer).text(((W - dr.textlength(lt, font=lf)) / 2, 0), lt, font=lf, fill=(95, 108, 100))
        fade_paste(im, layer, (0, 1625), a)
    for (a0, b0, tx) in SUBS:
        if a0 <= s <= b0:
            k = min(1, (s - a0) / 0.2, (b0 - s) / 0.2)
            sf = inter(38, True); lines = []; cur = ""
            for w_ in tx.split(" "):
                t2 = (cur + " " + w_).strip()
                if dr.textlength(t2, font=sf) <= 820: cur = t2
                else: lines.append(cur); cur = w_
            lines.append(cur)
            bh = len(lines) * 52 + 40; bw = int(max(dr.textlength(l, font=sf) for l in lines)) + 64
            sub = Image.new("RGBA", (bw, bh), (0, 0, 0, 0)); sd = ImageDraw.Draw(sub)
            sd.rounded_rectangle([0, 0, bw - 1, bh - 1], radius=28, fill=(12, 52, 40, 225))
            yy = 20
            for l in lines: sd.text(((bw - sd.textlength(l, font=sf)) / 2, yy), l, font=sf, fill=(255, 255, 255)); yy += 52
            fade_paste(im, sub, ((W - bw) // 2, 1890 - bh), k)
    proc.stdin.write(im.tobytes())
proc.stdin.close(); proc.wait(); print("ok")
