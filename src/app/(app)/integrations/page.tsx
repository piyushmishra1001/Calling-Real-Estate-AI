import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { Badge, Card, Empty, Notice, PageHeader, btn, btnDanger } from "@/components/ui";
import { ApiKeyForm, WebhookForm } from "@/components/integrations-forms";
import { WEBHOOK_EVENTS } from "@/lib/webhooks";
import { dt } from "@/lib/format";
import { activateMetaPage, addSheetImport, addInboundLine, toggleInboundLine, removeInboundLine, disconnectMetaPage, removeSheetImport, removeWebhook, revokeApiKey } from "./actions";
import { metaConfigured } from "@/lib/meta";

const BASE = "https://callwale.com";

function Code({ children }: { children: string }) {
  return <pre className="overflow-x-auto rounded-[10px] bg-slate-900 p-3 text-xs leading-relaxed text-emerald-100">{children}</pre>;
}

const META_NOTES: Record<string, { tone: "green" | "amber" | "red"; text: string }> = {
  connected: { tone: "green", text: "Facebook connected. Choose a project for each Page below and turn it on." },
  nopages: { tone: "amber", text: "Facebook connected, but no Pages were shared. Connect again and tick the Page you run ads from." },
  cancelled: { tone: "amber", text: "Facebook connection was cancelled." },
  failed: { tone: "red", text: "Could not connect Facebook. Please try again." },
  unavailable: { tone: "amber", text: "Facebook connection is not switched on for this platform yet." },
};

export default async function IntegrationsPage({ searchParams }: { searchParams: Promise<{ meta?: string }> }) {
  const note = META_NOTES[(await searchParams).meta ?? ""];
  const s = await requireRole("partner_admin");
  const supabase = await createClient();
  const [{ data: keys }, { data: hooks }, { data: projects }, { data: deliveries }, { data: pages }, { data: allProjects }, { data: sheets }, { data: lines }] = await Promise.all([
    supabase.from("api_keys").select("id, name, key_prefix, created_at, last_used_at, revoked_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
    supabase.from("webhook_endpoints").select("id, url, events, active, last_status, last_delivery_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
    supabase.from("projects").select("id, name").order("name").limit(5),
    supabase.from("webhook_deliveries").select("id, event, status, error, created_at").eq("org_id", s.orgId!).order("created_at", { ascending: false }).limit(10),
    createAdminClient().from("meta_connections").select("id, page_name, project_id, active, last_lead_at, last_error").eq("org_id", s.orgId!).order("connected_at", { ascending: false }),
    supabase.from("projects").select("id, name").order("name"),
    createAdminClient().from("sheet_imports").select("id, name, project_id, kind, last_synced_at, last_imported, last_error").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
    createAdminClient().from("inbound_lines").select("id, label, number, agent, project_id, hook_key, active").eq("org_id", s.orgId!).order("created_at", { ascending: false }),
  ]);
  const pname = new Map((allProjects ?? []).map((p) => [p.id, p.name]));
  const pid = projects?.[0]?.id ?? "YOUR_PROJECT_ID";
  return (
    <>
      <PageHeader title="Integrations" subtitle="Connect any CRM or tool. Send leads in with the API, and get every finished call back with a webhook. No code from us needed." />
      <div className="space-y-4">
        <Card title="Facebook and Instagram lead ads" action={metaConfigured() ? <a href="/api/meta/connect" className={btn}>Connect Facebook</a> : undefined}>
          {note && <div className="mb-3"><Notice tone={note.tone === "green" ? "green" : note.tone}>{note.text}</Notice></div>}
          <p className="mb-3 text-sm text-slate-600">Every time someone fills your Facebook or Instagram lead form, they appear in your chosen project within seconds, ready to be called. Connect once, no code or keys needed.</p>
          {(pages ?? []).length === 0 ? <Empty>{metaConfigured() ? "No Facebook Page connected yet." : "Facebook connection is not switched on for this platform yet."}</Empty> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">Page</th><th className="pr-3 font-medium">Leads go to</th><th className="pr-3 font-medium">Status</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {pages!.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-3 font-medium">{p.page_name}</td>
                    <td className="pr-3">
                      <form action={activateMetaPage} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={p.id} />
                        <select name="project_id" defaultValue={p.project_id ?? ""} required className="rounded-lg border border-slate-200 px-2 py-1 text-sm">
                          <option value="" disabled>Choose project</option>
                          {(allProjects ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                        <button className={btn}>{p.active ? "Change" : "Turn on"}</button>
                      </form>
                    </td>
                    <td className="pr-3 text-xs">{p.last_error ? <span className="text-red-600">{p.last_error}</span> : p.active ? <Badge tone="green">On{p.project_id && pname.get(p.project_id) ? ` · ${pname.get(p.project_id)}` : ""}</Badge> : <Badge tone="slate">Not on yet</Badge>}{p.last_lead_at && <div className="text-slate-500">Last lead {dt(p.last_lead_at)}</div>}</td>
                    <td className="text-right"><form action={disconnectMetaPage}><input type="hidden" name="id" value={p.id} /><button className={btnDanger}>Disconnect</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Google Sheets lead import">
          <p className="mb-3 text-sm text-slate-600">Link a Google Sheet and every new row becomes a lead, checked every few minutes. Works with the sheet Facebook lead ads write into, or any sheet with name and phone columns. Share the sheet as &quot;Anyone with the link can view&quot;.</p>
          <form action={addSheetImport} className="mb-3 flex flex-wrap items-center gap-2">
            <input name="name" placeholder="Name" maxLength={80} className="w-36 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
            <input name="url" required placeholder="Google Sheet link" className="min-w-56 flex-1 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
            <select name="kind" className="rounded-lg border border-slate-200 px-2 py-1 text-sm"><option value="meta">Facebook lead ads sheet</option><option value="other">Other sheet</option></select>
            <select name="project_id" required defaultValue="" className="rounded-lg border border-slate-200 px-2 py-1 text-sm"><option value="" disabled>Choose project</option>{(allProjects ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <button className={btn}>Link sheet</button>
          </form>
          {(sheets ?? []).length === 0 ? <Empty>No sheet linked yet.</Empty> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">Sheet</th><th className="pr-3 font-medium">Leads go to</th><th className="pr-3 font-medium">Status</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {sheets!.map((x) => (
                  <tr key={x.id}>
                    <td className="py-2 pr-3 font-medium">{x.name}<div className="text-xs font-normal text-slate-500">{x.kind === "meta" ? "Facebook lead ads" : "Other sheet"}</div></td>
                    <td className="pr-3">{pname.get(x.project_id) ?? "-"}</td>
                    <td className="pr-3 text-xs">{x.last_error ? <span className="text-red-600">{x.last_error}</span> : x.last_synced_at ? <Badge tone="green">Synced</Badge> : <Badge tone="slate">Waiting</Badge>}{x.last_synced_at && <div className="text-slate-500">{dt(x.last_synced_at)} · {x.last_imported} new</div>}</td>
                    <td className="text-right"><form action={removeSheetImport}><input type="hidden" name="id" value={x.id} /><button className={btnDanger}>Remove</button></form></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card title="Inbound calls">
          <p className="mb-3 text-sm text-slate-600">Customers who call your number are answered by the voice you pick, for the project you pick. In your carrier&apos;s console, set the number&apos;s Answer URL to the address shown for it below.</p>
          <form action={addInboundLine} className="mb-3 flex flex-wrap items-center gap-2">
            <input name="label" placeholder="Label" maxLength={60} className="w-32 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
            <input name="number" required placeholder="Number, e.g. 918012345678" className="w-48 rounded-lg border border-slate-200 px-2 py-1 text-sm" />
            <select name="agent" className="rounded-lg border border-slate-200 px-2 py-1 text-sm"><option value="riya">Riya</option><option value="arjun">Arjun</option><option value="meera">Meera</option></select>
            <select name="project_id" required defaultValue="" className="rounded-lg border border-slate-200 px-2 py-1 text-sm"><option value="" disabled>Choose project</option>{(allProjects ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>
            <button className={btn}>Add number</button>
          </form>
          {(lines ?? []).length === 0 ? <Empty>No inbound number yet.</Empty> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500"><th className="py-1.5 pr-3 font-medium">Number</th><th className="pr-3 font-medium">Project · voice</th><th className="pr-3 font-medium">Answer URL</th><th /></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {lines!.map((x) => (
                  <tr key={x.id}>
                    <td className="py-2 pr-3 font-medium">+{x.number}<div className="text-xs font-normal text-slate-500">{x.label || "-"}{!x.active && " · paused"}</div></td>
                    <td className="pr-3">{pname.get(x.project_id) ?? "-"}<div className="text-xs text-slate-500 capitalize">{x.agent}</div></td>
                    <td className="pr-3"><code className="break-all text-xs">{`${(process.env.VOICE_WORKER_URL ?? "").replace(/\/$/, "")}/inbound?carrier=plivo&key=${x.hook_key}`}</code></td>
                    <td className="whitespace-nowrap text-right">
                      <form action={toggleInboundLine} className="inline"><input type="hidden" name="id" value={x.id} /><input type="hidden" name="active" value={x.active ? "0" : "1"} /><button className={btn}>{x.active ? "Pause" : "Resume"}</button></form>{" "}
                      <form action={removeInboundLine} className="inline"><input type="hidden" name="id" value={x.id} /><button className={btnDanger}>Remove</button></form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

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
          <p className="mt-3 text-sm text-slate-600">No developer? Upload a CSV on the <a className="font-medium text-[var(--brand)]" href="/run">Start calling</a> page. Zapier, Make and n8n work with the same API.</p>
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
          <p className="mb-1 mt-4 text-sm text-slate-600">Every request is signed. Check <code>x-callwale-signature</code> = <code>sha256=HMAC_SHA256(secret, timestamp + &quot;.&quot; + body)</code> using <code>x-callwale-timestamp</code>, and reject old timestamps. We send each event once, with an 8-second timeout and no automatic retries yet.</p>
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
