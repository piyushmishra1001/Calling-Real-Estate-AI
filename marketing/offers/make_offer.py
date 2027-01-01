import sys, os
sys.path.insert(0, "/home/claude/calling-real-estate-ai/marketing/brochures")
# reuse brochure helpers without running its main renders
src = open("/home/claude/calling-real-estate-ai/marketing/brochures/make.py").read().split("def brochure(")[0]
exec(src)
from PIL import Image, ImageDraw, ImageFont

VALID = "Offer valid till 31 January 2027"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/claude/cw/offer"
os.makedirs(OUT, exist_ok=True)

def ctext(d, y, t, f, fill):
    d.text(((W - d.textlength(t, font=f)) / 2, y), t, font=f, fill=fill)

def pill(d, x, y, t, f, bg, fg):
    w = d.textlength(t, font=f) + 56
    d.rounded_rectangle([x, y, x + w, y + 64], radius=32, fill=bg)
    d.text((x + 28, y + 12), t, font=f, fill=fg)
    return w

# 1. Main offer (portrait, works on WhatsApp, Instagram, LinkedIn)
im = base(0); d = ImageDraw.Draw(im)
pill(d, W - 70 - 330, 56, "New Year Offer", inter(30, True), ORANGE, (255, 255, 255))
head(im, "Try AI calling", "", y=170, size=84)
d = ImageDraw.Draw(im); fi = lora(LORA_I, 84); yy = 170 + int(84 * 1.2); x = 70
d.text((x, yy), "at ", font=fi, fill=GREEN); x += d.textlength("at ", font=fi)
rf = ImageFont.truetype("/usr/share/fonts/opentype/inter/Inter-SemiBold.otf", 74); d.text((x, yy + 12), "₹", font=rf, fill=GREEN); x += d.textlength("₹", font=rf) + 4
d.text((x, yy), "4 a minute.", font=fi, fill=GREEN)
d.text((70, 390), "AI voice agents that call every lead within minutes,", font=inter(34), fill=MUTED)
d.text((70, 436), "in 13 Indian languages.", font=inter(34), fill=MUTED)

card(im, 70, 520, 940, 300); d = ImageDraw.Draw(im)
y = 555
for t in ["₹4 per minute on every plan", "₹0 setup fee", "₹0 CRM cost: CRM included free"]:
    check(d, 115, y + 6, 40); rupee_text(d, (175, y - 2), t, 46, INK, serif=False); y += 86

card(im, 70, 860, 940, 300, fill=(15, 92, 69, 250)); d = ImageDraw.Draw(im)
d.text((115, 892), "START SMALL: STARTER PACK", font=inter(28, True), fill=(255, 212, 150))
rupee_text(d, (115, 940), "1,000 minutes · ₹4,000", 54, (255, 255, 255))
rupee_text(d, (115, 1016), "+ ₹600/month phone number · + 18% GST", 32, (215, 235, 225), serif=False)
rupee_text(d, (115, 1066), "= ₹5,428 for the first month, all-in", 32, (255, 255, 255), serif=False)

d.text((70, 1180), "Bigger plans: 5,000 min ₹20,000 · 10,000 min ₹40,000 (+GST)", font=inter(28), fill=INK)
d.text((70, 1226), VALID, font=inter(28, True), fill=ORANGE)
d.text((70, H - 70), "callwale.com  ·  +91 73851 98477", font=inter(28, True), fill=GREEN)
im.save(f"{OUT}/new-year-offer.png")

# 2. Story / WhatsApp status (9:16)
SW, SH = 1080, 1920
st = Image.new("RGB", (SW, SH), (247, 244, 235)); st.paste(im.resize((1080, 1350)), (0, 285))
d = ImageDraw.Draw(st)
d.rectangle([0, 0, SW, 285], fill=(15, 92, 69)); d.rectangle([0, 1635, SW, SH], fill=(15, 92, 69))
f = lora(LORA_I, 64); t = "Happy New Year from CallWale AI"
d.text(((SW - d.textlength(t, font=f)) / 2, 110), t, font=f, fill=(255, 255, 255))
f = inter(40, True); t = "Book a free demo: callwale.com"
d.text(((SW - d.textlength(t, font=f)) / 2, 1740), t, font=f, fill=(255, 255, 255))
st.save(f"{OUT}/new-year-offer-story.png")

# 3. Festive greetings (no offer push beyond one line)
def festive(fname, l1, l2, sub, langs, seed):
    im = base(seed); head(im, l1, l2, y=260, size=90, center=True); d = ImageDraw.Draw(im)
    o = sphere(140); im.paste(o, (W // 2 - 140, 560), o)
    for (r, c, x, y) in ((20, ((240, 175, 70), (170, 95, 20)), 250, 600), (14, ((60, 150, 115), (12, 70, 50)), 800, 560), (11, ((240, 175, 70), (170, 95, 20)), 840, 820)):
        s = sphere(r, *c); im.paste(s, (x, y), s)
    d = ImageDraw.Draw(im)
    ctext(d, 900, sub, inter(38, True), INK)
    y = 970
    for ln in langs: ctext(d, y, ln, inter(32), MUTED); y += 48
    ctext(d, 1170, "New Year offer: ₹4/min · ₹0 setup · ₹0 CRM".replace("₹", "Rs "), inter(30, True), GREEN)
    footer(im, 0, 1)
    im.save(f"{OUT}/{fname}.png")

festive("sankranti-pongal", "Happy Sankranti,", "Pongal & Lohri.", "May every enquiry this season get a call back.",
        ["Your customers celebrate in many languages.", "CallWale AI speaks 13 of them."], 1)
festive("republic-day", "Happy", "Republic Day.", "Built in India, for India's many languages.",
        ["Hindi, English, Marathi, Tamil, Telugu, Kannada, Bengali,", "Gujarati, Malayalam, Punjabi, Odia, Assamese, Nepali."], 0)
print("ok")
