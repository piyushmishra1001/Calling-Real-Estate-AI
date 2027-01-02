-- A follow-up time set on a lead's Status form now becomes a real callback task, so it shows on the dashboard and task list.
alter table callback_tasks add column if not exists origin text;

insert into callback_tasks (org_id, lead_id, assigned_to, due_at, notes, origin)
select l.org_id, l.id,
       coalesce(l.assigned_to, (select a.actor_id from lead_activities a where a.lead_id = l.id and a.actor_id is not null and a.kind = 'update' order by a.created_at desc limit 1)),
       l.next_follow_up_at, coalesce(nullif(l.notes, ''), 'Follow-up'), 'follow_up'
from leads l
where l.next_follow_up_at is not null
  and l.status not in ('do_not_contact', 'wrong_number', 'not_interested')
  and not exists (select 1 from callback_tasks t where t.lead_id = l.id and t.status = 'open');
