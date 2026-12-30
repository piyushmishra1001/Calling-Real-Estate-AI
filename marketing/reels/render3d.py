"""CallWale mock-call reel, 3D look. python3 render3d.py spec.json out.mp4"""
import json, sys, math, subprocess, wave, os, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H, FPS = 1080, 1920, 30
GREEN = (15, 92, 69); INK = (24, 34, 30); ORANGE = (232, 141, 40)
LORA = "/usr/share/fonts/truetype/google-fonts/Lora-Variable.ttf"
LORA_I = "/usr/share/fonts/truetype/google-fonts/Lora-Italic-Variable.ttf"
INTER = "/usr/share/fonts/opentype/inter/"
DEVA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts", "NotoSansDevanagari.ttf")

def lora(p, s, w=520):
    f = ImageFont.truetype(p, s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
def inter(s, b=False): return ImageFont.truetype(INTER + ("Inter-SemiBold.otf" if b else "Inter-Medium.otf"), s)
def is_deva(t): return any("\u0900" <= c <= "\u097f" for c in t)
def tfont(t, s):
    if is_deva(t):
        f = ImageFont.truetype(DEVA, s)
        try: f.set_variation_by_axes([100, 540])
        except Exception: pass
        return f
    return inter(s)
def wrap(d, text, f, maxw):
    lines, cur = [], ""
    for w in text.split(" "):
        t = (cur + " " + w).strip()
        if d.textlength(t, font=f) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def sphere(R, base=(22, 118, 88), dark=(6, 48, 36)):
    """Phong-shaded glossy sphere, RGBA, size 2R."""
    y, x = np.mgrid[-R:R, -R:R].astype(np.float32) + 0.5
    r2 = (x * x + y * y) / (R * R); inside = r2 <= 1
    z = np.sqrt(np.clip(1 - r2, 0, 1)); nx, ny, nz = x / R, y / R, z
    L = np.array([-0.45, -0.6, 0.66]); L /= np.linalg.norm(L)
    diff = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    Hv = L + np.array([0, 0, 1]); Hv /= np.linalg.norm(Hv)
    spec = np.clip(nx * Hv[0] + ny * Hv[1] + nz * Hv[2], 0, 1) ** 60
    rim = (1 - nz) ** 2.2
    b, dk = np.array(base, np.float32), np.array(dark, np.float32)
    col = dk + (b - dk) * (0.25 + 0.95 * diff)[..., None]
    col += np.array([120, 220, 180], np.float32) * (rim * 0.55)[..., None]  # mint rim light
    col += 255 * (spec * 0.9)[..., None]
    a = np.clip((1 - r2) * R * 1.5, 0, 1) * inside
    img = np.dstack([np.clip(col, 0, 255), a * 255]).astype(np.uint8)
    return Image.fromarray(img, "RGBA")

def soft_shadow(w, h, rad, blur, alpha=70, pad=60):
    im = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    ImageDraw.Draw(im).rounded_rectangle([pad, pad, pad + w, pad + h], radius=rad, fill=(10, 50, 35, alpha))
    return im.filter(ImageFilter.GaussianBlur(blur))

def read_wav(p):
    with wave.open(p) as w:
        sr, n, ch = w.getframerate(), w.getnframes(), w.getnchannels()
        a = np.frombuffer(w.readframes(n), dtype=np.int16).astype(np.float32)
        if ch > 1: a = a.reshape(-1, ch).mean(1)
    return sr, a / 32768.0

def main(spec_path, out):
    spec = json.load(open(spec_path)); tmp = tempfile.mkdtemp()
    sr, gap, lead, outro = 24000, 0.3, 0.8, 3.4
    pieces, timeline, t = [np.zeros(int(sr * lead), np.float32)], [], lead
    for turn in spec["turns"]:
        r, a = read_wav(turn["wav"])
        if r != sr: a = np.interp(np.linspace(0, len(a), int(len(a) * sr / r), endpoint=False), np.arange(len(a)), a).astype(np.float32)
        timeline.append((t, t + len(a) / sr, turn)); pieces += [a, np.zeros(int(sr * gap), np.float32)]; t += len(a) / sr + gap
    call_end = t; pieces.append(np.zeros(int(sr * outro), np.float32)); total = t + outro
    audio = np.concatenate(pieces); hop = sr // FPS
    env = np.array([np.abs(audio[i * hop:(i + 1) * hop]).mean() if i * hop < len(audio) else 0 for i in range(int(total * FPS) + 2)])
    env = np.convolve(env, np.ones(3) / 3, "same"); env = np.clip(env / (np.percentile(env, 98) + 1e-6), 0, 1)
    wavp = os.path.join(tmp, "a.wav")
    with wave.open(wavp, "w") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())

    # background: vertical gradient + blurred depth blobs + small floating 3D spheres
    g = np.linspace(0, 1, H)[:, None]
    top, bot = np.array([246, 244, 236]), np.array([224, 238, 229])
    bg = Image.fromarray((top * (1 - g) + bot * g)[:, None, :].repeat(W, 1).astype(np.uint8).reshape(H, W, 3) if False else np.broadcast_to((top * (1 - g) + bot * g)[:, None, :], (H, W, 3)).astype(np.uint8), "RGB")
    blobs = Image.new("RGBA", (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(blobs)
    bd.ellipse([-260, 980, 520, 1760], fill=(150, 205, 180, 90)); bd.ellipse([620, -200, 1380, 560], fill=(255, 214, 160, 70))
    bg.paste(blobs.filter(ImageFilter.GaussianBlur(120)), (0, 0), blobs.filter(ImageFilter.GaussianBlur(120)))
    d = ImageDraw.Draw(bg)
    f = inter(34, True); a1 = d.textlength("CallWale ", font=f); x0 = (W - a1 - d.textlength("AI", font=f)) / 2
    d.text((x0, 104), "CallWale ", font=f, fill=GREEN); d.text((x0 + a1, 104), "AI", font=f, fill=ORANGE)
    base_bg = bg.copy()
    h1, h2 = spec["headline"]; f1, f2 = lora(LORA, 74), lora(LORA_I, 74)
    for txt, ff, col, y in ((h1, f1, INK, 180), (h2, f2, GREEN, 270)):
        x = (W - d.textlength(txt, font=ff)) / 2
        d.text((x + 2, y + 4), txt, font=ff, fill=(205, 215, 208)); d.text((x, y), txt, font=ff, fill=col)
    note = "Sample call. Names and companies are made up."
    sf = inter(25)
    for dd_ in (d, ImageDraw.Draw(base_bg)): dd_.text(((W - dd_.textlength(note, font=sf)) / 2, H - 96), note, font=sf, fill=(125, 138, 130))

    # call pill (glass card with shadow)
    pill = Image.new("RGBA", (800, 86), (0, 0, 0, 0)); ImageDraw.Draw(pill).rounded_rectangle([0, 0, 799, 85], radius=43, fill=(255, 255, 255, 235), outline=(255, 255, 255, 255), width=2)
    sh = soft_shadow(800, 86, 43, 22, 60); bg.paste(sh, (140 - 60, 402 - 60 + 14), sh); bg.paste(pill, (140, 402), pill)
    d.text((222, 428), f"{spec['agent']} · AI agent", font=inter(30, True), fill=INK)

    R = 165; orb = sphere(R); cx, cy = W // 2, 740
    orb_sh = Image.new("RGBA", (520, 140), (0, 0, 0, 0)); ImageDraw.Draw(orb_sh).ellipse([60, 40, 460, 100], fill=(10, 60, 40, 110)); orb_sh = orb_sh.filter(ImageFilter.GaussianBlur(18))
    spec_hl = Image.new("RGBA", (2 * R, 2 * R), (0, 0, 0, 0)); ImageDraw.Draw(spec_hl).ellipse([int(R * 0.42), int(R * 0.22), int(R * 0.95), int(R * 0.6)], fill=(255, 255, 255, 60)); spec_hl = spec_hl.filter(ImageFilter.GaussianBlur(10))
    mask = Image.new("L", (2 * R, 2 * R), 0); ImageDraw.Draw(mask).ellipse([6, 6, 2 * R - 6, 2 * R - 6], fill=255)
    mini = [(sphere(26, (60, 150, 115), (12, 70, 50)), 150, 1010, 0.0), (sphere(18, (240, 170, 80), (170, 95, 20)), 930, 1060, 1.7), (sphere(14, (60, 150, 115), (12, 70, 50)), 880, 590, 3.1)]

    bubble_cache = {}
    def bubble(turn):
        k = turn["text"]
        if k in bubble_cache: return bubble_cache[k]
        agent = turn["role"] == "agent"; fb = tfont(k, 40); dd = ImageDraw.Draw(bg)
        lines = wrap(dd, k, fb, 690); lh = 60 if is_deva(k) else 54
        bw = int(max(dd.textlength(l, font=fb) for l in lines) + 60); bh = len(lines) * lh + 46
        im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0)); id_ = ImageDraw.Draw(im)
        if agent:
            grad = np.linspace(0, 1, bh)[:, None]
            arr = (np.array([26, 120, 90]) * (1 - grad) + np.array([10, 72, 54]) * grad)[:, None, :].repeat(bw, 1)
            gi = Image.fromarray(arr.astype(np.uint8).reshape(bh, bw, 3), "RGB"); m = Image.new("L", (bw, bh), 0)
            ImageDraw.Draw(m).rounded_rectangle([0, 0, bw - 1, bh - 1], radius=36, fill=255); im.paste(gi, (0, 0), m)
            hl = Image.new("RGBA", (bw, bh), (0, 0, 0, 0)); ImageDraw.Draw(hl).rounded_rectangle([3, 3, bw - 4, 26], radius=20, fill=(255, 255, 255, 22)); im.alpha_composite(hl)
        else:
            id_.rounded_rectangle([0, 0, bw - 1, bh - 1], radius=36, fill=(255, 255, 255, 245), outline=(255, 255, 255), width=2)
        ty = 22
        for l in lines: id_.text((30, ty), l, font=fb, fill=(255, 255, 255) if agent else INK); ty += lh
        res = (im, soft_shadow(bw, bh, 36, 18, 70 if agent else 45), agent); bubble_cache[k] = res; return res

    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wavp,
                             "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", out], stdin=subprocess.PIPE)
    end_card = None
    for fi in range(int(total * FPS)):
        tt = fi / FPS; im = bg.copy(); dr = ImageDraw.Draw(im)
        speaking = next((turn for (a, b, turn) in timeline if a <= tt <= b), None)
        agent_talk = bool(speaking) and speaking["role"] == "agent"; lvl = env[fi]
        live = tt < call_end; secs = int(max(0, min(tt, call_end) - lead))
        dr.ellipse([182, 431, 206, 455], fill=(226, 66, 66) if live and (fi // 15) % 2 == 0 else (238, 150, 150) if live else (190, 190, 190))
        tm = f"{secs // 60:02d}:{secs % 60:02d}" if live else "Call ended"; tf = inter(30, True)
        dr.text((900 - dr.textlength(tm, font=tf), 428), tm, font=tf, fill=INK)
        for (m, mx, my, ph) in mini:
            oy = int(math.sin(tt * 0.9 + ph) * 14); im.paste(m, (mx, my + oy), m)
        bob = math.sin(tt * 1.3) * 8; p = lvl if agent_talk else lvl * 0.3
        # glow rings
        glow = Image.new("RGBA", (700, 700), (0, 0, 0, 0)); gdr = ImageDraw.Draw(glow)
        for k in range(3):
            rr = R + 30 + k * 34 + p * 26 * (k + 1)
            gdr.ellipse([350 - rr, 350 - rr, 350 + rr, 350 + rr], outline=(40, 150, 110, int(110 - 30 * k + 90 * p)), width=3)
        glow = glow.filter(ImageFilter.GaussianBlur(1.2)); im.paste(glow, (cx - 350, int(cy - 350 + bob)), glow)
        im.paste(orb_sh, (cx - 260, cy + R - 20), orb_sh)
        scale = 1 + p * 0.05; s = int(2 * R * scale); o = orb.resize((s, s), Image.BILINEAR)
        # animated wave inside the sphere, curved like it's on the surface
        wl = Image.new("RGBA", (2 * R, 2 * R), (0, 0, 0, 0)); wd = ImageDraw.Draw(wl)
        for k in range(3):
            amp = 8 + 46 * p * (1 - 0.25 * k)
            pts = []
            for x in range(10, 2 * R - 10, 5):
                u = (x - R) / R; curve = math.sqrt(max(0, 1 - u * u))
                pts.append((x, R + 14 + k * 16 + math.sin(u * 4.5 + tt * 5 + k * 1.3) * amp * curve))
            wd.line(pts, fill=(205, 245, 228, 200 - 40 * k), width=4)
        wl.putalpha(Image.fromarray(np.minimum(np.array(wl.getchannel("A")), np.array(mask))))
        o.alpha_composite(wl.resize((s, s)), (0, 0)); o.alpha_composite(spec_hl.resize((s, s)), (0, 0))
        im.paste(o, (cx - s // 2, int(cy - s // 2 + bob)), o)
        if speaking:
            who = (spec["agent"] + " is speaking") if agent_talk else "Customer is speaking"; wf = inter(30, True)
            dr.text(((W - dr.textlength(who, font=wf)) / 2, 1000), who, font=wf, fill=GREEN if agent_talk else (100, 110, 104))
        started = [(a, turn) for (a, b, turn) in timeline if a <= tt]
        y = 1745
        for (a0, turn) in reversed(started[-4:]):
            bim, bsh, agent = bubble(turn); bw, bh = bim.size; y -= bh
            if y < 1040: break
            k = min(1, (tt - a0) / 0.28); e = 1 - (1 - k) ** 3
            x = 64 if agent else W - 64 - bw; yy = int(y + (1 - e) * 40)
            if e < 1:
                bim2 = bim.copy(); bim2.putalpha(Image.fromarray((np.array(bim.getchannel("A")) * e).astype(np.uint8)))
            else: bim2 = bim
            im.paste(bsh, (x - 60, yy - 60 + 12), bsh); im.paste(bim2, (x, yy), bim2); y -= 24
        if tt > call_end:
            if end_card is None:
                ec = bg.copy(); ed = ImageDraw.Draw(ec)
                ed.rectangle([0, 160, W, H - 130], fill=None)
                ov = Image.new("RGBA", (W, H), (0, 0, 0, 0)); od = ImageDraw.Draw(ov); od.rectangle([0, 170, W, 400], fill=(0, 0, 0, 0))
                ec = base_bg.copy(); ed = ImageDraw.Draw(ec)
                eo = sphere(120); ec.paste(eo, (W // 2 - 120, 430), eo)
                o1, o2 = spec["outro"]; g1, g2 = lora(LORA, 82), lora(LORA_I, 82)
                ed.text(((W - ed.textlength(o1, font=g1)) / 2, 780), o1, font=g1, fill=INK); ed.text(((W - ed.textlength(o2, font=g2)) / 2, 880), o2, font=g2, fill=GREEN)
                btn = Image.new("RGBA", (640, 116), (0, 0, 0, 0)); ImageDraw.Draw(btn).rounded_rectangle([0, 0, 639, 115], radius=58, fill=GREEN)
                bs = soft_shadow(640, 116, 58, 24, 90); ec.paste(bs, (220 - 60, 1060 - 60 + 16), bs); ec.paste(btn, (220, 1060), btn)
                cf = inter(42, True); ct = "Book a demo · callwale.com"; ed.text(((W - ed.textlength(ct, font=cf)) / 2, 1092), ct, font=cf, fill=(255, 255, 255))
                lf = inter(32); lt = "Hindi, English and 10+ Indian languages"; ed.text(((W - ed.textlength(lt, font=lf)) / 2, 1230), lt, font=lf, fill=(105, 118, 110))
                end_card = ec
            k = min(1, (tt - call_end) / 0.5); im = Image.blend(im, end_card, k)
        proc.stdin.write(im.tobytes())
    proc.stdin.close(); proc.wait(); print("wrote", out, round(total, 1))

if __name__ == "__main__": main(sys.argv[1], sys.argv[2])
