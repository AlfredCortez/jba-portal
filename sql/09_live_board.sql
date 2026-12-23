-- =====================================================================
-- Step 9: The live job board
-- Run this after 08_payment_function_access.sql. Safe to run again.
--
-- 1. Lets Supabase announce changes to jobs as they happen, so open pages
--    update by themselves. The security rules still apply: each person is
--    only told about jobs they're allowed to see.
-- 2. Tidies the dates when a job is moved back to an earlier step.
-- =====================================================================

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jobs'
  ) then
    alter publication supabase_realtime add table public.jobs;
  end if;
end $$;

-- Before: moving a job back kept the dates of steps it hadn't reached anymore.
-- Now those are cleared, so moving forward again records the new, correct date.
create or replace function private.record_stage_date()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    delete from public.job_stage_dates where job_id = new.id and stage > new.stage;
    insert into public.job_stage_dates (job_id, stage)
    values (new.id, new.stage)
    on conflict (job_id, stage) do nothing;
  end if;
  return new;
end;
$$;
