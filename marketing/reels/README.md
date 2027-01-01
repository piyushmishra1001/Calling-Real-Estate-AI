# CallWale Instagram reels

Sample two-way calls in the @callwaleai house style (cream background, Lora headline with green italic line, 3D green orb, chat bubbles, end card).

- Voice: each turn is a fixed Sarvam line served by the voice worker at
  `https://leadpilot-voice-worker.vercel.app/demo-call/<key>.wav` (see `DEMO_CALL_LINES` in `voice-worker/app/main.py`).
- Spec: `specs/<name>.json` lists headline, agent, outro and turns (role, text, wav key).
- Render: download each turn's wav into a folder, set `wav` to the file path, then
  `python3 render3d.py spec.json out.mp4` (needs ffmpeg, Pillow, numpy; fonts: Inter and Lora system fonts, Devanagari font in `fonts/`).
- Instagram upload limit through the browser tool is 3.8 MB: re-encode with
  `ffmpeg -i out.mp4 -c:v libx264 -preset slow -crf 27 -maxrate 700k -bufsize 1400k -c:a aac -b:a 96k -movflags +faststart ig.mp4`.
- `posted.json` records what has been posted and what is queued.

## 3D reels (react-three-fiber)

`r3f/` renders the same kind of call in real 3D, with English subtitles. In `r3f/`: `npm install && npm run build`, then
`python3 render.py loan.json <folder with the wavs> out.mp4` (add `--stills 1,10,30` to check frames first).
`loan-3d.mp4` is the Instagram-sized render. Its end card shows the New Year offer, so do not post it after 5 January 2027.
