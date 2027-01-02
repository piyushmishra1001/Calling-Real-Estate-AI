import type { WhatsAppProvider } from "@/lib/voice/providers";

/** Makes a payment link. "created" never means paid. */
export interface PaymentLinkProvider {
  readonly name: string;
  createLink(req: { amountPaise: number; description: string; reference: string }): Promise<{ ok: true; id: string; url: string } | { ok: false; error: string }>;
}

type Env = Record<string, string | undefined>;

/**
 * Rupees, only when the saved price is nothing but one rupee amount ("Rs 4,999", "₹4999 only", "4,999 rupees").
 * "Rs 5 per minute", "from Rs 999" or words give null: then no link is made and the team sends it, rather than a guess being charged.
 */
export function exactAmountPaise(price: string): number | null {
  const n = "(\\d{1,3}(?:,\\d{2,3})+|\\d+)(?:\\.(\\d{1,2}))?";
  const m = new RegExp(`^(?:(?:₹|rs\\.?|inr)\\s*${n}|${n}\\s*rupees)(?:\\s+only|\\s*/-)?$`, "i").exec(price.trim());
  if (!m) return null;
  const paise = Number((m[1] ?? m[3]).replace(/,/g, "")) * 100 + Number((m[2] ?? m[4] ?? "0").padEnd(2, "0"));
  return paise >= 100 && paise <= 50_000_000 ? paise : null;
}

export class RazorpayLinks implements PaymentLinkProvider {
  readonly name = "razorpay";
  constructor(private keyId: string, private keySecret: string, private http: typeof fetch = fetch) {}
  async createLink(req: { amountPaise: number; description: string; reference: string }) {
    try {
      const res = await this.http("https://api.razorpay.com/v1/payment_links", {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000),
        headers: { "content-type": "application/json", authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}` },
        // Razorpay itself contacts nobody: no customer details are sent and its own SMS, email and reminders are off.
        body: JSON.stringify({ amount: req.amountPaise, currency: "INR", description: req.description, reference_id: req.reference, notify: { sms: false, email: false }, reminder_enable: false }),
      });
      if (!res.ok) return { ok: false as const, error: `razorpay refused (${res.status})` };
      const j = (await res.json()) as { id?: unknown; short_url?: unknown };
      return typeof j.id === "string" && typeof j.short_url === "string" ? { ok: true as const, id: j.id, url: j.short_url } : { ok: false as const, error: "razorpay returned no link" };
    } catch { return { ok: false as const, error: "razorpay did not respond" }; }
  }
}

/**
 * Off unless both keys are set AND the organisation is listed in RAZORPAY_ORG_IDS. The keys belong to one Razorpay account, so without the
 * list a client's customers would pay into that account.
 */
export function paymentLinksFor(orgId: string, env: Env = process.env): PaymentLinkProvider | null {
  const allowed = (env.RAZORPAY_ORG_IDS ?? "").split(",").map((x) => x.trim()).filter(Boolean);
  return env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && allowed.includes(orgId) ? new RazorpayLinks(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET) : null;
}

/** WhatsApp Business Cloud API. The template must be approved by WhatsApp with two body values: the plan name and the link. */
export class WhatsAppCloud implements WhatsAppProvider {
  readonly name = "whatsapp_cloud";
  constructor(private phoneNumberId: string, private token: string, private version: string, private language: string, private http: typeof fetch = fetch) {}
  async send(req: { to: string; templateId: string; variables: Record<string, string> }) {
    try {
      const res = await this.http(`https://graph.facebook.com/${this.version}/${this.phoneNumberId}/messages`, {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(10_000),
        headers: { "content-type": "application/json", authorization: `Bearer ${this.token}` },
        body: JSON.stringify({ messaging_product: "whatsapp", to: req.to.replace(/^\+/, ""), type: "template", template: { name: req.templateId, language: { code: this.language }, components: [{ type: "body", parameters: Object.values(req.variables).map((text) => ({ type: "text", text })) }] } }),
      });
      if (!res.ok) return { status: "failed" as const, reason: `whatsapp refused (${res.status})` };
      const id = ((await res.json()) as { messages?: { id?: string }[] }).messages?.[0]?.id;
      return id ? { status: "accepted" as const, providerMessageId: id } : { status: "failed" as const, reason: "whatsapp returned no message id" };
    } catch { return { status: "failed" as const, reason: "whatsapp did not respond" }; }
  }
}

/** Off unless every setting is present, including the API version, so nothing is sent by accident. */
export function whatsAppFor(env: Env = process.env): { provider: WhatsAppProvider; template: string } | null {
  const { WHATSAPP_PHONE_NUMBER_ID: id, WHATSAPP_ACCESS_TOKEN: token, WHATSAPP_API_VERSION: version, WHATSAPP_PAYMENT_TEMPLATE: template } = env;
  return id && token && version && template ? { provider: new WhatsAppCloud(id, token, version, env.WHATSAPP_TEMPLATE_LANGUAGE ?? "en"), template } : null;
}
