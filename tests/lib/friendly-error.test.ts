import { describe, expect, it } from "vitest";
import { friendlyError } from "@/lib/friendly-error";

describe("friendlyError", () => {
  it("hides schema jargon", () => {
    const t = friendlyError({ message: "Could not find the 'project_ids' column of 'invitations' in the schema cache" });
    expect(t).not.toMatch(/column|schema|invitations/);
  });
  it("explains permission and duplicate errors", () => {
    expect(friendlyError("new row violates row-level security policy")).toMatch(/permission/);
    expect(friendlyError("duplicate key value violates unique constraint")).toBe("That already exists.");
  });
  it("uses the fallback for anything unknown and never echoes it", () => {
    expect(friendlyError({ message: "weird xyz" }, "Could not save.")).toBe("Could not save.");
  });
});
