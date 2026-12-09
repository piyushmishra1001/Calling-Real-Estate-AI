/** The voice agents a customer can choose from. They share the same approved facts and rules; they differ in name and voice. */
export const AGENTS = [
  { key: "riya", name: "Riya", voice: "Female voice", hindi: "रिया", note: "Introduces herself by name and keeps to your approved facts." },
  { key: "arjun", name: "Arjun", voice: "Male voice", hindi: "अर्जुन", note: "Same rules and facts, with a male voice and Hindi forms to match." },
  { key: "meera", name: "Meera", voice: "Female voice", hindi: "मीरा", note: "A second female voice, so different projects can sound different." },
] as const;
export type AgentKey = (typeof AGENTS)[number]["key"];
