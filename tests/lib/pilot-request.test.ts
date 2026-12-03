import { describe, expect, it } from "vitest";
import { hashIp, validatePilotRequest } from "@/lib/pilot-request";

describe("validatePilotRequest", () => {
  it("accepts a name and an Indian mobile and normalises the number", () => {
    const r = validatePilotRequest({ name: "  Asha   Rao ", phone: "98765 43210", interest: "bpo" });
    expect(r).toEqual({ ok: true, value: { name: "Asha Rao", phone: "+919876543210", interest: "bpo" } });
  });
  it("rejects a missing name or a bad number with a plain message", () => {
    expect(validatePilotRequest({ name: "", phone: "9876543210" })).toMatchObject({ ok: false });
    const bad = validatePilotRequest({ name: "Asha", phone: "12345" });
    expect(bad).toMatchObject({ ok: false });
    expect(bad.ok === false && bad.error).toMatch(/mobile/);
  });
  it("drops an unknown interest instead of storing it", () => {
    const r = validatePilotRequest({ name: "Asha", phone: "9876543210", interest: "<script>" });
    expect(r.ok && r.value.interest).toBeNull();
  });
});

describe("hashIp", () => {
  it("is stable, short, and does not contain the address", () => {
    expect(hashIp("1.2.3.4", "s")).toBe(hashIp("1.2.3.4", "s"));
    expect(hashIp("1.2.3.4", "s")).not.toContain("1.2.3.4");
    expect(hashIp("1.2.3.4", "s")).not.toBe(hashIp("1.2.3.5", "s"));
  });
});
