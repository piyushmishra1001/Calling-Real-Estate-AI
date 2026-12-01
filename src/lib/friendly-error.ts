/**
 * Turns a raw database or network error into a sentence a non-technical person can act on.
 * Raw messages stay in the server log; they are never shown on screen.
 */
export function friendlyError(err: unknown, fallback = "Something went wrong. Please try again."): string {
  const raw = typeof err === "string" ? err : err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "";
  if (raw) console.error("[friendlyError]", raw);
  const m = raw.toLowerCase();
  if (/schema cache|does not exist|could not find the|undefined column|undefined table|invalid input value for enum/.test(m))
    return "This feature isn't switched on yet. The platform owner needs to finish a one-time update. Please let them know, then try again.";
  if (/duplicate key|already exists|unique constraint/.test(m)) return "That already exists.";
  if (/row-level security|permission denied|not authorized|violates row/.test(m)) return "You don't have permission to do that.";
  if (/foreign key/.test(m)) return "That is still being used somewhere else, so it can't be changed right now.";
  if (/fetch failed|network|timeout|timed out|econn/.test(m)) return "We couldn't reach the server. Check your internet and try again.";
  return fallback;
}
