-- Per-organisation override of the 24-hour carrier test-call limit (default 10 in the app).
alter table public.organizations add column if not exists test_calls_per_day integer check (test_calls_per_day is null or (test_calls_per_day between 1 and 500));
update public.organizations set test_calls_per_day = 30 where id = 'bdfd879f-cd5f-4915-8da2-1dbf5f232dc4';
