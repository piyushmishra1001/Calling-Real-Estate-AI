import { requireRole } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { Card, Empty, Notice, PageHeader } from "@/components/ui";
import { dt } from "@/lib/format";
import { PILOT_INTERESTS } from "@/lib/pilot-request";

/** People who asked for a pilot on the website. Only the platform owner sees this. */
export default async function PilotRequestsPage() {
  await requireRole("super_admin");
  const { data, error } = await createAdminClient().from("pilot_requests").select("id, name, phone, interest, created_at").order("created_at", { ascending: false }).limit(200);
  if (error) return <Notice tone="amber">This list is not switched on yet. Run the latest database update, then refresh.</Notice>;
  return (
    <>
      <PageHeader title="Pilot requests" subtitle="People who left their name and number on the website." />
      <Card>
        {(data ?? []).length === 0 ? <Empty>No requests yet. They will show up here as soon as someone fills the form.</Empty> : (
          <ul className="divide-y divide-[var(--border-subtle)] text-sm">
            {data!.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div><div className="font-medium">{r.name}</div><div className="text-xs text-[var(--text-body)]">{PILOT_INTERESTS.find((i) => i.value === r.interest)?.label ?? "Did not say what they do"} · {dt(r.created_at)}</div></div>
                <a href={`tel:${r.phone}`} className="min-h-11 content-center font-medium text-[var(--brand)] underline">{r.phone}</a>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
