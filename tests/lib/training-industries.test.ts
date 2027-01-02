import fs from "node:fs";
import { expect, it } from "vitest";
import { captureFields, profileFor } from "@/lib/industry-profiles";
import { INDUSTRIES } from "@/lib/product-industries";

/** The Python practice run reads this copy, so practice calls offer the same questions and tools as live ones. Rewrite it with: UPDATE_INDUSTRIES=1 npx vitest run tests/lib/training-industries.test.ts */
it("voice-worker/training/industries.json matches the industry profiles", () => {
  const file = "voice-worker/training/industries.json";
  const now = Object.fromEntries(INDUSTRIES.map(([id]) => [id, { capture_fields: captureFields(profileFor(id)), appointment_noun: profileFor(id).appointment?.name ?? null }]));
  if (process.env.UPDATE_INDUSTRIES) fs.writeFileSync(file, JSON.stringify(now, null, 1) + "\n");
  expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual(now);
});
