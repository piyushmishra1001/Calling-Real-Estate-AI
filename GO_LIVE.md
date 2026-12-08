# Going live: what is built, what is proven, what you must do

## Proven by automated tests (no real call involved)
Wallet and per-client price, charge-once-per-call, block at zero balance; practice calls never billed; campaign queue with concurrency, retries
(busy 30 min, no answer 3 h, one retry by default), duplicate-call and cross-project guards; credential encryption; carrier-status parsing;
voice personas and language prompts; usage metering maths.

## NOT proven until a real call is made
Exotel request format and how the per-call token reaches the worker (Voicebot applet); live call audio quality; latency; usage metering inside the live pipeline;
Marathi/Kannada/Gujarati/Bengali voice quality (needs a native listener); any cost per minute.

## Steps only you can do
1. Supabase SQL editor: run migrations 0006 → 0016 in order (0007 before 0008). 0014 wallet, 0015 dialer, 0016 voices.
2. Vercel (app project) env vars: TELEPHONY_ENC_KEY (64 hex chars, generate once, never change), CRON_SECRET, SUPABASE_SERVICE_ROLE_KEY, VOICE_WORKER_SECRET (same as worker), VOICE_WORKER_URL (the always-on worker address).
3. Dialer schedule: Vercel Hobby only allows daily crons. Either upgrade to Pro and add a one-minute cron for /api/dialer/tick, or use a free external scheduler (e.g. cron-job.org) calling GET https://<app>/api/dialer/tick every minute with header `Authorization: Bearer <CRON_SECRET>`.
4. Always-on worker: create a Fly.io account, then follow the comment at the top of voice-worker/fly.toml.
5. Exotel: account, KYC, an ExoPhone/caller number, an app with a Voicebot applet pointing to wss://<worker>/ws, then enter the details in the app under Phone lines and mark KYC Verified.
6. Worker env (optional, for real rupee costs): RATE_STT_INR_PER_HOUR, RATE_TTS_INR_PER_10K_CHARS, RATE_LLM_INR_PER_1M_INPUT_TOKENS, RATE_LLM_INR_PER_1M_OUTPUT_TOKENS, from your provider invoices.
7. First real call: ONE call to your own phone. Share the result; I will not call anything verified until it works.
