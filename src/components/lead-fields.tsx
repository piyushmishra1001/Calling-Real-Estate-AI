import { input, label } from "./ui";
import { inputValue, profileFor, rawValue, type FieldDef, type LeadLike } from "@/lib/industry-profiles";
import type { Industry } from "@/lib/product-industries";

type Values = LeadLike & { name?: string | null; phone?: string | null; email?: string | null; source?: string | null };

function Field({ f, lead }: { f: FieldDef; lead: Values }) {
  const v = inputValue(f, rawValue(lead, f));
  if (f.kind === "select") {
    return (
      <div><label className={label} htmlFor={f.key}>{f.label}</label>
        <select id={f.key} name={f.key} defaultValue={v} className={input}>
          <option value="">Not known</option>
          {f.options?.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}
        </select></div>
    );
  }
  return (
    <div><label className={label} htmlFor={f.key}>{f.label}</label>
      <input id={f.key} name={f.key} type={f.kind === "date" ? "date" : "text"} inputMode={f.kind === "number" ? "numeric" : undefined} defaultValue={v} placeholder={f.placeholder} maxLength={160} className={input} /></div>
  );
}

/** Inputs for the add-lead and edit-lead forms. Name, email and source are the same everywhere; the rest comes from the industry. */
export function LeadFields({ values = {}, withPhone = false, industry = "real_estate" }: { values?: Values; withPhone?: boolean; industry?: Industry }) {
  const profile = profileFor(industry);
  const v = (k: "name" | "phone" | "email" | "source") => (values[k] == null ? "" : String(values[k]));
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className={label} htmlFor="name">Name</label><input id="name" name="name" defaultValue={v("name")} required maxLength={120} className={input} /></div>
      {withPhone && <div><label className={label} htmlFor="phone">Phone</label><input id="phone" name="phone" defaultValue={v("phone")} required inputMode="tel" placeholder="98765 43210" className={input} /></div>}
      <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" defaultValue={v("email")} className={input} /></div>
      <div><label className={label} htmlFor="source">Source</label><input id="source" name="source" defaultValue={v("source")} placeholder="Website, Meta Ads, referral" className={input} /></div>
      {profile.fields.map((f) => <Field key={f.key} f={f} lead={values} />)}
    </div>
  );
}
