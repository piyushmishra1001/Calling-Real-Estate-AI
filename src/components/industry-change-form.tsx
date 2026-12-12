"use client";

import { useState } from "react";
import { ActionForm } from "@/components/simple-form";
import { input, label } from "@/components/ui";
import { updateProjectIndustry } from "@/app/(app)/admin/actions";

type Option = readonly [string, string];

export function IndustryChangeForm({ projectId, current, legacy, options }: { projectId: string; current: string; legacy: boolean; options: readonly Option[] }) {
  const [picked, setPicked] = useState(current);
  const name = (code: string) => options.find(([c]) => c === code)?.[1] ?? code;
  const changing = picked !== current;
  const confirmRealEstate = picked === "real_estate" && legacy;
  return (
    <ActionForm action={updateProjectIndustry} submit="Update industry" className="space-y-4">
      <input type="hidden" name="project_id" value={projectId} />
      <div>
        <label htmlFor="edit-industry" className={label}>Industry</label>
        <select id="edit-industry" name="industry" value={picked} onChange={(e) => setPicked(e.target.value)} className={input}>
          {options.map(([code, n]) => <option key={code} value={code}>{n}</option>)}
        </select>
      </div>
      {confirmRealEstate ? (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="confirm_legacy_property" className="mt-1" />
          <span>I confirm this project is real estate and its published knowledge describes this property.</span>
        </label>
      ) : null}
      <p className="text-sm text-[var(--text-body)]">
        {changing
          ? `Switching to ${name(picked)} only works while this product has no knowledge, leads or campaigns. Otherwise create a new product in ${name(picked)}, so existing calls are not affected.`
          : confirmRealEstate
            ? "This is an older property. Confirm it as real estate to use property tools and site visits."
            : `This product is set up as ${name(current)}. Pick another industry to change it.`}
      </p>
    </ActionForm>
  );
}
