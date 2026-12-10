import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card, Empty, PageHeader, btnDanger } from "@/components/ui";
import { ApiKeyForm, WebhookForm } from "@/components/integrations-forms";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";
import { dt } from "@/lib/format";
import { removeWebhook, revokeApiKey } from "./actions";

const BASE = "https://callwale.com";

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-[10px] bg-slate-900 p-3 text-xs leading-relaxed text-emerald-100">{children}</pre>;
}

export default async function IntegrationsPage() {
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: keys }, { data: hooks }, { data: projects }, { data: deliveries }] = await Promise.all([
    supabase.from("api_keys").select("id, name, key_prefix, created_at, last_used_at, revoked_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
    supabase.from("webhook_endpoints").select("id, url, events, active, last_status, last_delivery_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
    supabase.from("projects").select("id, name").order("name").limit(5),
    supabase.from("webhook_deliveries").select("id, event, status, error, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(10),
  ]);
  const pid = projects?.[0]?.id ?? "YOUR_PROJECT_ID";
  return (
    <>
      <PageHeader title="Integrations" subtitle="Connect any CRM or tool. Send leads in with the API, and get every finished call back with a webhook. No code from us needed." />
      <div className="space-y-4">
        <Card title="1 · API keys"><ApiKeyForm />
          <div className="mt-4">
            {(keys ?? []).length === 0 ? <Empty>No keys yet.</Empty> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {keys!.map((k) => (
                  <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div><span className="font-medium">{k.name}</span> <code className="text-xs text-slate-500">{k.key_prefix}…</code>
                      <div className="text-xs text-slate-500">Created {dt(k.created_at)} · {k.last_used_at ? `last used ${dt(k.last_used_at)}` : "never used"}</div></div>
                    {k.revoked_at ? <Badge tone="slate">Revoked</Badge> : <form action={revokeApiKey}><input type="hidden" name="id" value={k.id} /><button className={btnDanger}>Revoke</button></form>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card title="2 · Send leads from your CRM">
          <p className="mb-2 text-sm text-slate-600">Each lead needs a name and a phone number. Set <code>consent</code> to <code>granted</code> for people who agreed to be called; others are saved but never called. Duplicates and do-not-call numbers are skipped automatically.</p>
          <Code>{`curl -X POST ${BASE}/api/v1/leads \\
  -H "Authorization: Bearer cw_live_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"project_id":"${pid}","leads":[{"name":"Asha Rao","phone":"+919876543210","consent":"granted"}]}'`}</Code>
          <p className="mb-1 mt-3 text-sm text-slate-600">Read leads and finished calls back:</p>
          <Code>{`curl ${BASE}/api/v1/leads?limit=50 -H "Authorization: Bearer cw_live_YOUR_KEY"
curl ${BASE}/api/v1/calls?since=2026-12-01 -H "Authorization: Bearer cw_live_YOUR_KEY"`}</Code>
          <p className="mt-3 text-sm text-slate-600">No developer? Upload a CSV on the <a className="font-medium text-[var(--brand)] underline" href="/run">Start calling</a> page. Zapier, Make and n8n work with the same API.</p>
        </Card>

        <Card title="3 · Get call results in your CRM (webhooks)"><WebhookForm events={WEBHOOK_EVENTS} />
          <div className="mt-4">
            {(hooks ?? []).length === 0 ? <Empty>No webhooks yet.</Empty> : (
              <ul className="divide-y divide-slate-100 text-sm">
                {hooks!.map((h) => (
                  <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0"><div className="truncate font-medium">{h.url}</div>
                      <div className="text-xs text-slate-500">{(h.events as string[]).join(", ")} · {h.last_delivery_at ? `last sent ${dt(h.last_delivery_at)} (${h.last_status ?? "failed"})` : "nothing sent yet"}</div></div>
                    <form action={removeWebhook}><input type="hidden" name="id" value={h.id} /><button className={btnDanger}>Remove</button></form>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="mb-1 mt-4 text-sm text-slate-600">Every request is signed. Check <code>x-callwale-signature</code> = <code>sha256=HMAC_SHA256(secret, timestamp + "." + body)</code> using <code>x-callwale-timestamp</code>, and reject old timestamps. We send each event once, with an 8-second timeout and no automatic retries yet.</p>
          <Code>{`{ "id": "…", "event": "call.completed", "created_at": "2026-12-10T10:30:00Z",
  "data": { "call_id": "…", "lead_id": "…", "project_id": "…", "outcome": "interested", "duration_seconds": 74, "connected": true } }`}</Code>
          {(deliveries ?? []).length > 0 && (
            <div className="mt-4"><div className="mb-1 text-sm font-medium">Recent deliveries</div>
              <ul className="text-xs text-slate-600">{deliveries!.map((d) => <li key={d.id}>{dt(d.created_at)} · {d.event} · {d.status ?? "no response"}{d.error ? ` · ${d.error}` : ""}</li>)}</ul></div>
          )}
        </Card>
      </div>
    </>
  );
}
