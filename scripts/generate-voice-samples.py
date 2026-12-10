"""One-off: generate a short voice sample for each agent so visitors can hear them on the site.

Run once on your own computer (this uses a few rupees of Sarvam credit):
    SARVAM_API_KEY=... python scripts/generate-voice-samples.py
It writes public/voices/riya.wav, arjun.wav and meera.wav. Commit them; the site then shows a play bar on each agent card.
NOTE: written from Sarvam's documented text-to-speech REST API but NOT run by the author (no key available there). If Sarvam
rejects a speaker name, check the current list at docs.sarvam.ai and edit SPEAKERS below.
"""
import base64, os, pathlib, sys
import httpx

KEY = os.environ.get("SARVAM_API_KEY")
if not KEY:
    sys.exit("Set SARVAM_API_KEY first.")

SPEAKERS = {"riya": "ritu_hi_customer", "arjun": "rahul_hi_conversational", "meera": "priya_hi_recovery"}
LINES = {
    "riya": "Hello, I'm Riya from CallWale. I can call your new enquiries in Hindi and English, answer their questions from your approved facts, and pass warm leads to your team.",
    "arjun": "Hello, I'm Arjun from CallWale. I call your customers promptly, ask a few simple questions, and book the next step with your team.",
    "meera": "Hello, I'm Meera from CallWale. I follow up on enquiries politely, answer from what you have approved, and never promise anything your team has not agreed.",
}
out = pathlib.Path(__file__).resolve().parent.parent / "public" / "voices"
out.mkdir(parents=True, exist_ok=True)
for key, speaker in SPEAKERS.items():
    r = httpx.post("https://api.sarvam.ai/text-to-speech", headers={"api-subscription-key": KEY}, timeout=60,
                   json={"text": LINES[key], "target_language_code": "en-IN", "speaker": speaker, "model": "bulbul:v4-flash"})
    if r.status_code != 200:
        sys.exit(f"{key}: Sarvam answered {r.status_code}: {r.text[:300]}")
    (out / f"{key}.wav").write_bytes(base64.b64decode(r.json()["audios"][0]))
    print("wrote", out / f"{key}.wav")
