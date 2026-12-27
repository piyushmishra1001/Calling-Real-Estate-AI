import { input, label } from "./ui";

/** The two follow-up choices for a calling round. Used on Start calling and New campaign so they always read the same. */
export function FollowupOptions({ callback = false, reminder = false }: { callback?: boolean; reminder?: boolean }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div><label className={label} htmlFor="auto_callback">Call back when the customer asks?</label>
        <select id="auto_callback" name="auto_callback" className={input} defaultValue={callback ? "yes" : "no"}><option value="yes">Yes</option><option value="no">No</option></select>
        <p className="mt-1.5 text-xs text-slate-500">The agent calls again at the time they gave.</p></div>
      <div><label className={label} htmlFor="auto_reminder">Reminder call before a booked slot?</label>
        <select id="auto_reminder" name="auto_reminder" className={input} defaultValue={reminder ? "yes" : "no"}><option value="yes">Yes</option><option value="no">No</option></select>
        <p className="mt-1.5 text-xs text-slate-500">2 hours before, or 30 minutes before if booked at short notice.</p></div>
      <p className="text-xs text-slate-500 sm:col-span-2">Follow-up calls run between 9 am and 9 pm and use talktime like any other call.</p>
    </div>
  );
}
