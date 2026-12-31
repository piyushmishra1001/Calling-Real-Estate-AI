import sys, os, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, "/home/claude/cw/reels/tool")
from render3d import sphere, soft_shadow, lora, inter, LORA, LORA_I, GREEN, INK, ORANGE
W, H = 1080, 1350
MUTED = (95, 108, 100)
def base(seed=0):
    g = np.linspace(0, 1, H)[:, None]; top, bot = np.array([247, 244, 235]), np.array([228, 240, 231])
    im = Image.fromarray(np.broadcast_to((top * (1 - g) + bot * g)[:, None, :], (H, W, 3)).astype(np.uint8), "RGB")
    bl = Image.new("RGBA", (W, H), (0, 0, 0, 0)); bd = ImageDraw.Draw(bl)
    if seed % 2: bd.ellipse([-300, 800, 500, 1600], fill=(150, 205, 180, 90)); bd.ellipse([650, -250, 1400, 450], fill=(255, 212, 150, 80))
    else: bd.ellipse([600, 850, 1400, 1650], fill=(150, 205, 180, 90)); bd.ellipse([-320, -250, 420, 420], fill=(255, 212, 150, 80))
    bl = bl.filter(ImageFilter.GaussianBlur(130)); im.paste(bl, (0, 0), bl)
    d = ImageDraw.Draw(im); f = inter(30, True); a1 = d.textlength("CallWale ", font=f)
    d.text((70, 64), "CallWale ", font=f, fill=GREEN); d.text((70 + a1, 64), "AI", font=f, fill=ORANGE)
    return im
def footer(im, i, n):
    d = ImageDraw.Draw(im); f = inter(26); t = "callwale.com"
    d.text((70, H - 84), t, font=f, fill=MUTED)
    for k in range(n):
        x = W - 70 - (n - k) * 26; d.ellipse([x, H - 74, x + 12, H - 62], fill=GREEN if k == i else (196, 210, 201))
def head(im, l1, l2, y=150, size=72, center=False):
    d = ImageDraw.Draw(im); f1, f2 = lora(LORA, size), lora(LORA_I, size)
    for txt, ff, col, dy in ((l1, f1, INK, 0), (l2, f2, GREEN, int(size * 1.2))):
        x = (W - d.textlength(txt, font=ff)) / 2 if center else 70
        d.text((x, y + dy), txt, font=ff, fill=col)
def card(im, x, y, w, h, fill=(255, 255, 255, 246), r=36):
    sh = soft_shadow(w, h, r, 22, 55); im.paste(sh, (x - 60, y - 60 + 12), sh)
    c = Image.new("RGBA", (w, h), (0, 0, 0, 0)); ImageDraw.Draw(c).rounded_rectangle([0, 0, w - 1, h - 1], radius=r, fill=fill, outline=(255, 255, 255), width=2); im.paste(c, (x, y), c)
def rupee_text(d, xy, text, size, fill, serif=True):
    x, y = xy; parts = text.split("₹")
    for i, p in enumerate(parts):
        if i > 0:
            rf = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-SemiBold.otf", int(size * 0.93)); d.text((x, y + size * 0.06), "₹", font=rf, fill=fill); x += d.textlength("₹", font=rf) + 2
        if p:
            ff = lora(LORA, size, 600) if serif else inter(size, True); d.text((x, y), p, font=ff, fill=fill); x += d.textlength(p, font=ff)
    return x
def check(d, x, y, s=34):
    d.ellipse([x, y, x + s, y + s], fill=GREEN); d.line([(x + s * .24, y + s * .52), (x + s * .43, y + s * .7), (x + s * .76, y + s * .32)], fill=(255, 255, 255), width=4)

def brochure(out):
    os.makedirs(out, exist_ok=True); n = 6; slides = []
    # 1 cover
    im = base(0); head(im, "Every lead,", "called in minutes.", y=230, size=92, center=True)
    o = sphere(170); sh = Image.new("RGBA", (500, 120), (0, 0, 0, 0)); ImageDraw.Draw(sh).ellipse([60, 30, 440, 90], fill=(10, 60, 40, 110)); sh = sh.filter(ImageFilter.GaussianBlur(16))
    im.paste(sh, (W // 2 - 250, 920), sh); im.paste(o, (W // 2 - 170, 600), o)
    for (r, c, x, y) in ((22, ((240, 175, 70), (170, 95, 20)), 230, 640), (16, ((60, 150, 115), (12, 70, 50)), 820, 560), (12, ((240, 175, 70), (170, 95, 20)), 860, 900)):
        s = sphere(r, *c); im.paste(s, (x, y), s)
    d = ImageDraw.Draw(im); t = "AI voice agents for Indian businesses"; f = inter(38, True); d.text(((W - d.textlength(t, font=f)) / 2, 1030), t, font=f, fill=INK)
    t = "13 Indian languages · Hindi, English and more"; f = inter(32); d.text(((W - d.textlength(t, font=f)) / 2, 1092), t, font=f, fill=MUTED)
    t = "Swipe →"; f = inter(30, True); d.text((W - 70 - d.textlength(t, font=f), 64), t, font=f, fill=GREEN)
    slides.append(im)
    # 2 problem
    im = base(1); head(im, "Leads don't go cold.", "They wait for a call.")
    card(im, 70, 470, 940, 560); d = ImageDraw.Draw(im); y = 520
    for line in ["An enquiry comes in after hours, and nobody calls till tomorrow.", "Your team dials the same numbers again and again.", "Follow-ups and callbacks slip through the cracks.", "Nobody knows what was said on the last call."]:
        d.ellipse([110, y + 16, 124, y + 30], fill=ORANGE); f = inter(38)
        words, cur, ly = line.split(" "), "", y
        for w in words:
            t2 = (cur + " " + w).strip()
            if d.textlength(t2, font=f) <= 800: cur = t2
            else: d.text((150, ly), cur, font=f, fill=INK); ly += 52; cur = w
        d.text((150, ly), cur, font=f, fill=INK); y = ly + 82
    d.text((70, 1110), "CallWale AI fixes all four.", font=lora(LORA_I, 52), fill=GREEN); slides.append(im)
    # 3 how it works
    im = base(0); head(im, "Live in", "four simple steps.")
    steps = [("Upload your leads", "From a sheet, your CRM or your ad forms."), ("Pick a product and an agent", "Riya, Arjun or Meera, with facts you approve."), ("The AI calls in minutes", "In your customer's own language."), ("Warm leads reach your team", "With the full call record and next step.")]
    y = 460
    for i, (a, b) in enumerate(steps):
        card(im, 70, y, 940, 170); d = ImageDraw.Draw(im)
        d.ellipse([110, y + 45, 190, y + 125], fill=GREEN); nf = lora(LORA, 48, 600); d.text((150 - d.textlength(str(i + 1), font=nf) / 2, y + 52), str(i + 1), font=nf, fill=(255, 255, 255))
        d.text((225, y + 38), a, font=inter(40, True), fill=INK); d.text((225, y + 96), b, font=inter(32), fill=MUTED); y += 200
    slides.append(im)
    # 4 what every call does
    im = base(1); head(im, "What every", "call does.")
    items = ["Says it's an AI assistant, up front", "Answers only from facts you approve", "Asks your qualifying questions", "Requests visits, callbacks and appointments", "Calls back at the time the customer picks", "Places reminder calls before a booking", "Logs every call with the full transcript"]
    card(im, 70, 450, 940, 740); d = ImageDraw.Draw(im); y = 500
    for it in items: check(d, 115, y + 4); d.text((170, y), it, font=inter(38), fill=INK); y += 96
    slides.append(im)
    # 5 built for
    im = base(0); head(im, "Built for teams", "that live on calls.")
    inds = [("Education", "Admissions and counselling"), ("Loans and fintech", "Lead qualification"), ("Insurance", "Renewals and follow-ups"), ("Real estate", "Site-visit requests"), ("Clinics", "Appointments and reminders"), ("E-commerce", "Order confirmation")]
    for i, (a, b) in enumerate(inds):
        x = 70 + (i % 2) * 485; y = 470 + (i // 2) * 250
        card(im, x, y, 455, 220); d = ImageDraw.Draw(im)
        s = sphere(22, *(((22, 118, 88), (6, 48, 36)) if i % 2 == 0 else ((240, 175, 70), (170, 95, 20)))); im.paste(s, (x + 36, y + 38), s)
        d.text((x + 36, y + 106), a, font=inter(38, True), fill=INK); d.text((x + 36, y + 158), b, font=inter(30), fill=MUTED)
    slides.append(im)
    # 6 CTA
    im = base(1); head(im, "Hear it on", "your own leads.", y=240, size=88, center=True)
    o = sphere(110); im.paste(o, (W // 2 - 110, 540), o); d = ImageDraw.Draw(im)
    card(im, 170, 840, 740, 120, fill=(15, 92, 69, 255), r=60); d = ImageDraw.Draw(im)
    t = "Book a demo · callwale.com"; f = inter(44, True); d.text(((W - d.textlength(t, font=f)) / 2, 872), t, font=f, fill=(255, 255, 255))
    for i, t in enumerate(["connect@callwale.com", "+91 73851 98477"]):
        f = inter(38); d.text(((W - d.textlength(t, font=f)) / 2, 1020 + i * 62), t, font=f, fill=INK)
    slides.append(im)
    for i, im in enumerate(slides):
        footer(im, i, n); im.save(os.path.join(out, f"slide{i + 1}.jpg"), quality=90)

def plans(out):
    os.makedirs(out, exist_ok=True); n = 3; slides = []
    im = base(0); head(im, "Simple pricing.", "Pay per minute.", y=260, size=92, center=True)
    d = ImageDraw.Draw(im); x = rupee_text(d, (0, 0), "", 10, INK)
    t1 = "Starts at "; f = inter(44, True); tw = d.textlength(t1, font=f)
    tmp_w = tw + 300; x0 = (W - tmp_w) / 2
    d.text((x0, 640), t1, font=f, fill=INK); rupee_text(d, (x0 + tw, 628), "₹5 per minute", 60, GREEN)
    o = sphere(120); im.paste(o, (W // 2 - 120, 800), o)
    t = "Swipe for plans →"; f = inter(30, True); d.text((W - 70 - d.textlength(t, font=f), 64), t, font=f, fill=GREEN); slides.append(im)
    im = base(1); head(im, "Pick the plan", "that fits your volume.")
    plans_ = [("Starter", "5,000 minutes", "₹5 per minute", False), ("Growth", "10,000 minutes", "₹4.5 per minute", True), ("Enterprise", "Higher volumes", "Custom pricing", False)]
    y = 450
    for (nm, mins, price, hl) in plans_:
        card(im, 70, y, 940, 210, fill=(15, 92, 69, 255) if hl else (255, 255, 255, 246)); d = ImageDraw.Draw(im)
        c1 = (255, 255, 255) if hl else INK; c2 = (200, 232, 218) if hl else MUTED
        d.text((115, y + 44), nm, font=inter(44, True), fill=c1); d.text((115, y + 110), mins, font=inter(34), fill=c2)
        pf = 50; tmp = ImageDraw.Draw(Image.new("RGB", (10, 10)))
        if price.startswith("₹"):
            # right-align price
            wv = tmp.textlength("₹", font=inter(int(pf * .93), True)) + tmp.textlength(price[1:], font=lora(LORA, pf, 600)) + 2
            rupee_text(d, (965 - wv, y + 70), price, pf, (255, 255, 255) if hl else GREEN)
        else:
            ff = lora(LORA, pf, 600); d.text((965 - d.textlength(price, font=ff), y + 70), price, font=ff, fill=GREEN)
        if hl:
            d.rounded_rectangle([700, y + 22, 965, y + 62], radius=20, fill=ORANGE); bf = inter(24, True); d.text((832 - d.textlength("BEST VALUE", font=bf) / 2, y + 29), "BEST VALUE", font=bf, fill=(255, 255, 255))
        y += 245
    d.text((70, 1195), "CRM included. Phone number rental extra.", font=inter(30), fill=MUTED); slides.append(im)
    im = base(0); head(im, "Every plan", "includes.")
    items = ["Riya, Arjun and Meera, your AI agents", "13 Indian languages, from Hindi to Tamil", "Built-in CRM with every call logged", "Callbacks and reminder calls", "Bulk calling campaigns", "Book a demo: callwale.com"]
    card(im, 70, 450, 940, 650); d = ImageDraw.Draw(im); y = 500
    for it in items: check(d, 115, y + 4); d.text((170, y), it, font=inter(38), fill=INK); y += 96
    slides.append(im)
    for i, im in enumerate(slides):
        footer(im, i, n); im.save(os.path.join(out, f"slide{i + 1}.jpg"), quality=90)

brochure("/home/claude/cw/brochure/b1"); plans("/home/claude/cw/brochure/b2")
