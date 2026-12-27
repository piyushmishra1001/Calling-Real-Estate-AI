"use client";
import { useState } from "react";
import { LeadFields } from "./lead-fields";
import { input, label } from "./ui";
import { industryOfCategory } from "@/lib/industry-profiles";
type Project = {id: string; name: string; category: string | null};
export function ProjectLeadFields({ projects }: {projects: Project[]}) {
  const [id,setId] = useState(projects[0]?.id ?? "");
  const industry = industryOfCategory(projects.find(p=>p.id===id)?.category);
  return <div className="space-y-3"><div><label className={label} htmlFor="project_id">Product / project</label><select id="project_id" name="project_id" required className={input} value={id} onChange={e=>setId(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></div><LeadFields key={industry} withPhone industry={industry}/></div>;
}
