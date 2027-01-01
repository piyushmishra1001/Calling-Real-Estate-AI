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
          <table className="stack">
            <thead><tr><th>Name</th><th>Phone</th><th>Interested in</th><th>Asked on</th></tr></thead>
            <tbody>
            {data!.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.name}</td>
                <td data-label="Phone"><a href={`tel:${r.phone}`} className="font-medium text-[var(--brand)]">{r.phone}</a></td>
                <td data-label="Interested in">{PILOT_INTERESTS.find((i) => i.value === r.interest)?.label ?? "Did not say"}</td>
                <td data-label="Asked on">{dt(r.created_at)}</td>
              </tr>
            ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
