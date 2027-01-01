import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btnRow } from "@/components/ui";
import { dt, isPast } from "@/lib/format";
import { completeTask } from "../visits/actions";

export default async function TasksPage() {
  await requireRole("partner_admin", "partner_employee");
  const supabase = await createClient();
  const { data: tasks } = await supabase
    .from("callback_tasks")
    .select("id, due_at, notes, leads(id, name, phone)")
    .eq("status", "open")
    .order("due_at", { ascending: true, nullsFirst: false })
    .limit(200);
  return (
    <>
      <PageHeader title="Follow-ups" subtitle="People waiting to hear from you. A quick call now keeps them warm." />
      <Card>
        {(tasks ?? []).length === 0 ? <Empty>You are all caught up. New follow-ups show up here after AI calls.</Empty> : (
          <div className="overflow-x-auto"><table className="stack">
            <thead><tr><th>Lead</th><th>Note</th><th>Due</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
            {tasks!.map((t) => {
              const l = Array.isArray(t.leads) ? t.leads[0] : t.leads;
              const overdue = isPast(t.due_at);
              return (
                <tr key={t.id}>
                  <td className="whitespace-nowrap"><Link href={`/leads/${l?.id}`} className="font-medium text-[var(--brand)]">{l?.name}</Link><span className="t-sub">{l?.phone}</span></td>
                  <td data-label="Note">{t.notes ? t.notes.replace(/^AI call:\s*/i, "") : "—"}</td>
                  <td data-label="Due" className="whitespace-nowrap">{t.due_at ? <>{overdue && <Badge tone="amber">Due now</Badge>} {dt(t.due_at)}</> : "No time set"}</td>
                  <td className="acts"><div>
                    <a href={`/api/calendar?kind=callback&id=${t.id}`} className={btnRow}>Add to calendar</a>
                    <form action={completeTask}><input type="hidden" name="id" value={t.id} /><button className={btnRow}>Done</button></form>
                  </div></td>
                </tr>
              );
            })}
            </tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
