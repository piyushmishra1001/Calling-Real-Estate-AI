-- Industry-specific lead details (loan amount, crop, programme, ...) live in one jsonb column.
-- The five generic lead columns keep working; "converted" is the universal win (enrolled, policy bought, paid, hired, ordered...).
alter table public.leads add column if not exists details jsonb not null default '{}'::jsonb;
alter type public.lead_status add value if not exists 'converted';
