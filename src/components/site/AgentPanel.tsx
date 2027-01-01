import { existsSync } from "node:fs";
import { join } from "node:path";
import { VoicePlayer } from "@/components/landing/VoicePlayer";
import { VOICE_PEAKS } from "@/components/landing/voice-peaks";
import { AGENTS } from "./agents";

// A recorded file in public/voices wins; otherwise the voice worker serves the sample (generated once, then cached by the CDN).
const VOICE_WORKER = process.env.NEXT_PUBLIC_VOICE_WORKER_URL || "https://leadpilot-voice-worker.vercel.app";
const sampleSrc = (key: string) => (existsSync(join(process.cwd(), "public", "voices", `${key}.wav`)) ? `/voices/${key}.wav` : `${VOICE_WORKER}/voice-sample/${key}.wav`);

/** The three agents, one row each, with their voice sample. Used on the home page and beside the text on inside pages. */
export function AgentPanel() {
  return (
    <ul className="agent-rows">
      {AGENTS.map((a) => (
        <li key={a.key}>
          <span className="avatar" aria-hidden="true">{a.name[0]}</span>
          <span className="agent-who"><strong>{a.name}</strong><small>{a.voice}</small></span>
          <VoicePlayer src={sampleSrc(a.key)} label={a.name} peaks={VOICE_PEAKS[a.key]} />
        </li>
      ))}
    </ul>
  );
}
