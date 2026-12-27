import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Empty, Notice, PageHeader } from "@/components/ui";

const CARRIER: Record<string, string> = { vobiz: "Vobiz", plivo: "Plivo", exotel: "Exotel" };

export default async function TelephonyPage() {
  await requireRole("super_admin");
  const supabase = await createClient();
  const [{ data: orgs }, { data: lines, error }] = await Promise.all([
    supabase.from("organizations").select("id, name").order("name"),
    supabase.from("org_telephony").select("org_id, provider, mode, caller_id, kyc_status"),
  ]);
  if (error) return <Notice tone="amber">Run migration 0015_dialer.sql in Supabase, then refresh.</Notice>;
  const by = new Map((lines ?? []).map((l) => [l.org_id, l]));
  return (
    <>
      <PageHeader title="Phone lines" subtitle="Choose a client to set up or test their phone line. A line only dials once its KYC is marked Verified." />
      {(orgs ?? []).length === 0 ? <Empty>No clients yet.</Empty> : (
        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-white">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-[var(--border-subtle)] text-left text-xs uppercase tracking-wide text-slate-500">
              <th className="px-4 py-2 font-medium">Client</th><th className="px-4 py-2 font-medium">Carrier</th><th className="px-4 py-2 font-medium">Caller number</th><th className="px-4 py-2 font-medium">KYC</th><th className="px-4 py-2" />
            </tr></thead>
            <tbody>
              {(orgs ?? []).map((o) => {
                const l = by.get(o.id);
                return (
                  <tr key={o.id} className="border-b border-[var(--border-subtle)] last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-2 font-medium"><Link className="block" href={`/admin/telephony/${o.id}`}>{o.name}</Link></td>
                    <td className="px-4 py-2">{l ? CARRIER[l.provider] ?? l.provider : <span className="text-slate-400">Not set</span>}</td>
                    <td className="px-4 py-2 tabular-nums">{l?.caller_id ?? "—"}</td>
                    <td className="px-4 py-2"><Badge tone={l?.kyc_status === "verified" ? "green" : l ? "amber" : "slate"}>{l ? l.kyc_status : "No line"}</Badge></td>
                    <td className="px-4 py-2 text-right"><Link className="font-medium text-[var(--brand)] underline" href={`/admin/telephony/${o.id}`}>{l ? "Open" : "Set up"}</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
