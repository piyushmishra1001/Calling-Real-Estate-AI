import "server-only";
import { createAdminClient } from "./supabase/admin";
import { requireRole } from "./auth";
import { RATE_ACTION, type RateVersion } from "./minute-pricing";

/** Explicitly scoped append-only rate ledger in the existing protected audit table. */
export async function readMinuteRates(orgId: string): Promise<{ versions: RateVersion[]; error: boolean }> {
  const session=await requireRole("super_admin","partner_admin");
  if(session.role!=="super_admin" && session.orgId!==orgId) return {versions:[],error:true};
  const {data,error,count}=await createAdminClient().from("audit_logs")
    .select("created_at,payload",{count:"exact"}).eq("action",RATE_ACTION)
    .eq("entity","organization").eq("org_id",orgId).eq("entity_id",orgId)
    .order("created_at",{ascending:false}).order("id",{ascending:false}).limit(1000);
  if(error || count===null || count>(data?.length??0)) return {versions:[],error:true};
  const versions:RateVersion[]=[];
  for(const row of data??[]){
    const paise=row.payload?.rate_paise;
    if(typeof paise!=="number"||!Number.isSafeInteger(paise)||paise<0||paise>1000000||!Number.isFinite(Date.parse(row.created_at)))return {versions:[],error:true};
    versions.push({paise,effectiveAt:row.created_at});
  }
  return {versions,error:false};
}
