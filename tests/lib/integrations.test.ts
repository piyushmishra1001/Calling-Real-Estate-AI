import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
import { hashKey, newApiKey } from "@/lib/api-keys";
import { signPayload, validWebhookUrl } from "@/lib/webhooks";

describe("api keys", () => {
  it("makes unique prefixed keys and stores only a hash", () => {
    const a = newApiKey(), b = newApiKey();
    expect(a.key.startsWith("cw_live_")).toBe(true);
    expect(a.key).not.toBe(b.key);
    expect(a.hash).toBe(hashKey(a.key));
    expect(a.hash).not.toContain(a.key);
    expect(a.prefix.length).toBeLessThan(a.key.length);
  });
});
describe("webhook urls", () => {
  it.each(["https://example.com/hook", "https://api.yourcrm.in/x?y=1"])("accepts %s", (u) => expect(validWebhookUrl(u)).not.toBeNull());
  it.each(["http://example.com", "https://localhost/x", "https://127.0.0.1/x", "https://10.0.0.5/x", "https://192.168.1.2/x", "https://169.254.169.254/x", "https://172.20.1.1/x", "https://user:pw@example.com", "https://intranet/x", "https://[::1]/x", "nonsense"])("rejects %s", (u) => expect(validWebhookUrl(u)).toBeNull());
});
describe("signature", () => {
  it("is stable and depends on secret, time and body", () => {
    const s = signPayload("k", "1", "{}");
    expect(s).toBe(signPayload("k", "1", "{}"));
    expect(s).not.toBe(signPayload("k2", "1", "{}"));
    expect(s).not.toBe(signPayload("k", "2", "{}"));
    expect(s).not.toBe(signPayload("k", "1", "{ }"));
    expect(s.startsWith("sha256=")).toBe(true);
  });
});

import { CRM_ONLY_PATHS, PLAN_PRESETS, planOptionLabel } from "@/lib/plans";
describe("calling-only plan", () => {
  it("is offered first and labelled pay as you go", () => {
    expect(Object.keys(PLAN_PRESETS)[0]).toBe("calling");
    expect(planOptionLabel(PLAN_PRESETS.calling)).toContain("pay as you go");
  });
  it("hides CRM-only pages", () => {
    expect(CRM_ONLY_PATHS).toContain("/insights");
    expect(CRM_ONLY_PATHS).not.toContain("/run");
  });
});
