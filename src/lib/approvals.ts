import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role } from "./auth";

/** Whose turn it is. Labels are written per viewer in `waitingLabel`. */
export type Group = "super_admin" | "partner_team" | "invitee";

export type ApprovalItem = {
  id: string;
  kind: "Project facts" | "Site visit" | "Invitation";
  title: string;
  status: string;
  note: string;
  group: Group;
  since: string | null;
  href: string;
};

export function waitingLabel(group: Group, role: Role): string {
  if (group === "super_admin") return role === "super_admin" ? "You (Super Admin)" : "LeadPilot Super Admin";
  if (group === "partner_team") return role === "super_admin" ? "The partner's team" : "Your team";
  return "The invited person";
}

type Kb = { project_id: string; status: string; created_at: string };

/** Everything currently waiting for someone, built from rows the caller is already allowed to see (RLS). */
export async function loadApprovals(supabase: SupabaseClient, role: Role): Promise<ApprovalItem[]> {
  const isSuper = role === "super_admin";
  const [projects, kbs, visits, invites] = await Promise.all([
    supabase.from("projects").select("id, name, location").order("created_at", { ascending: false }).limit(200),
    supabase.from("project_kb_versions").select("project_id, status, created_at").limit(1000),
    supabase.from("site_visits").select("id, lead_id, status, created_at, leads(name)").in("status", ["requested", "pending_confirmation"]).order("created_at", { ascending: true }).limit(100),
    role === "partner_employee"
      ? Promise.resolve({ data: [] as never[] })
      : supabase.from("invitations").select("id, email, expires_at, created_at, organizations(name)").is("accepted_at", null).order("created_at", { ascending: false }).limit(100),
  ]);

  const items: ApprovalItem[] = [];
  const kbRows = (kbs.data ?? []) as Kb[];

  for (const p of projects.data ?? []) {
    const mine = kbRows.filter((k) => k.project_id === p.id);
    const approved = mine.some((k) => k.status === "approved");
    const pending = mine.filter((k) => k.status === "pending_review").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const draft = mine.filter((k) => k.status === "draft").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    const href = isSuper ? `/admin/projects/${p.id}` : "/projects";
    const base = { id: `kb-${p.id}`, kind: "Project facts" as const, title: p.name, group: "super_admin" as Group, href };
    if (pending) {
      items.push({ ...base, status: "Facts submitted, waiting for approval", note: approved ? "Riya keeps using the last approved facts until this is approved." : "Riya cannot call this project until it is approved.", since: pending.created_at });
    } else if (draft && isSuper) {
      items.push({ ...base, status: "Draft saved, not submitted", note: "Submit it for review, then approve.", since: draft.created_at });
    } else if (!approved) {
      items.push({ ...base, status: isSuper ? "No facts added yet" : "Facts not approved yet", note: "Riya cannot call this project until facts are approved.", since: null });
    }
  }

  for (const v of visits.data ?? []) {
    const lead = Array.isArray(v.leads) ? v.leads[0] : v.leads;
    items.push({ id: `visit-${v.id}`, kind: "Site visit", title: lead?.name ?? "Lead", status: "Visit requested, waiting for confirmation", note: "The AI only requests visits. A person confirms the slot.", group: "partner_team", since: v.created_at, href: `/leads/${v.lead_id}` });
  }

  for (const i of (invites.data ?? []) as { id: string; email: string; expires_at: string; created_at: string; organizations: { name: string } | { name: string }[] | null }[]) {
    const org = Array.isArray(i.organizations) ? i.organizations[0] : i.organizations;
    const expired = new Date(i.expires_at).getTime() < Date.now();
    items.push({
      id: `invite-${i.id}`, kind: "Invitation", title: `${i.email}${isSuper && org ? ` (${org.name})` : ""}`,
      status: expired ? "Invitation expired" : "Invitation sent, not accepted yet",
      note: expired ? "Send a new invitation." : "They need to open the link and set a password.",
      group: expired ? (isSuper ? "super_admin" : "partner_team") : "invitee", since: i.created_at, href: isSuper ? "/admin/partners" : "/team",
    });
  }
  return items;
}
