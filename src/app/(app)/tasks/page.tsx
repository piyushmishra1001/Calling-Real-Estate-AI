import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btnGhost } from "@/components/ui";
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
          <ul className="divide-y divide-[var(--border-subtle)]">
            {tasks!.map((t) => {
              const l = Array.isArray(t.leads) ? t.leads[0] : t.leads;
              const overdue = isPast(t.due_at);
              return (
                <li key={t.id} className="grid gap-3 py-4 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <Link href={`/leads/${l?.id}`} className="t-h3 text-[var(--brand)]">{l?.name}</Link>
                      <span className="text-sm text-[var(--text-body)]">{l?.phone}</span>
                      <Badge tone={overdue ? "amber" : "slate"}>{t.due_at ? `${overdue ? "Due now · " : ""}${dt(t.due_at)}` : "No time set"}</Badge>
                    </div>
                    {t.notes && <p className="mt-1.5 max-w-[80ch] text-sm text-[var(--text-body)]">{t.notes.replace(/^AI call:\s*/i, "")}</p>}
                  </div>
                  <div className="flex items-center gap-3 sm:justify-end">
                    <a href={`/api/calendar?kind=callback&id=${t.id}`} className="whitespace-nowrap text-sm font-medium text-[var(--brand)]">Add to calendar</a>
                    <form action={completeTask}><input type="hidden" name="id" value={t.id} /><button className={btnGhost}>Done</button></form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </>
  );
}
