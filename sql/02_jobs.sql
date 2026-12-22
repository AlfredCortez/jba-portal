-- =====================================================================
-- Step 2: Jobs, and who is allowed to see each one
-- Run this after 01_people.sql.
--
-- Who sees a job:
--   Admins:    every job
--   Employees: only jobs they're on the crew for, or leading
--   Customers: only jobs they've been added to (property manager, owner, GC...)
-- Only admins can create, change or delete jobs.
--
-- Prices are NOT in these tables. Quotes and invoices get their own
-- tables in a later step, so employees can never see them by accident.
-- =====================================================================

-- The steps a job goes through, in order.
create type public.job_stage as enum (
  'quote_sent', 'approved', 'deposit_paid', 'measured',
  'ordered', 'scheduled', 'installed', 'paid_in_full'
);

-- ---------- The tables ----------

create table public.jobs (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,                 -- e.g. "Building 4 entrance canopies"
  site_address   text,
  building_type  text,
  stage          public.job_stage not null default 'quote_sent',
  lead_id        uuid references public.profiles (id) on delete set null,
  scheduled_for  date,
  created_at     timestamptz not null default now()
);

-- Customers on a job. Many people can share one job, each with their own login.
create table public.job_contacts (
  job_id      uuid not null references public.jobs (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  title       text,                            -- e.g. "Property manager", "GC"
  primary key (job_id, customer_id)
);

-- Employees working a job. The lead is set on the job itself.
create table public.job_crew (
  job_id           uuid not null references public.jobs (id) on delete cascade,
  employee_id      uuid not null references public.profiles (id) on delete cascade,
  show_to_customer boolean not null default false, -- list their phone for the customer
  primary key (job_id, employee_id)
);

-- The date each step was reached. Filled in automatically.
create table public.job_stage_dates (
  job_id     uuid not null references public.jobs (id) on delete cascade,
  stage      public.job_stage not null,
  reached_on date not null default current_date,
  primary key (job_id, stage)
);

-- ---------- Locks: nothing is allowed until a rule says so ----------

alter table public.jobs            enable row level security;
alter table public.job_contacts    enable row level security;
alter table public.job_crew        enable row level security;
alter table public.job_stage_dates enable row level security;

revoke all on table public.jobs, public.job_contacts, public.job_crew, public.job_stage_dates
  from anon, authenticated;
grant select, insert, update, delete on table public.jobs, public.job_contacts, public.job_crew
  to authenticated;
grant select on table public.job_stage_dates to authenticated;
grant update (reached_on) on table public.job_stage_dates to authenticated; -- admins fix dates

-- ---------- Helpers: "is this person on this job?" ----------

create function private.is_on_crew(job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.jobs where id = job and lead_id = (select auth.uid()))
      or exists (select 1 from public.job_crew where job_id = job and employee_id = (select auth.uid()));
$$;

create function private.is_job_contact(job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.job_contacts where job_id = job and customer_id = (select auth.uid()));
$$;

create function private.can_see_job(job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin() or private.is_on_crew(job) or private.is_job_contact(job);
$$;

revoke all on function private.is_on_crew(uuid), private.is_job_contact(uuid), private.can_see_job(uuid) from public;
grant execute on function private.is_on_crew(uuid), private.is_job_contact(uuid), private.can_see_job(uuid) to authenticated;

-- ---------- Rules ----------

-- Jobs: see the ones you're on. Only admins change anything.
create policy "See jobs you are on" on public.jobs for select to authenticated
  using ((select private.can_see_job(id)));
create policy "Admins add jobs" on public.jobs for insert to authenticated
  with check ((select private.is_admin()));
create policy "Admins change jobs" on public.jobs for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "Admins delete jobs" on public.jobs for delete to authenticated
  using ((select private.is_admin()));

-- Who is on a job: you can see your own place on it. Admins see and change all.
create policy "See own contact rows" on public.job_contacts for select to authenticated
  using (customer_id = (select auth.uid()) or (select private.is_admin()));
create policy "Admins manage contacts" on public.job_contacts for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "See own crew rows" on public.job_crew for select to authenticated
  using (employee_id = (select auth.uid()) or (select private.is_admin()));
create policy "Admins manage crew" on public.job_crew for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Step dates: anyone who can see the job. Admins can correct a date.
create policy "See dates for your jobs" on public.job_stage_dates for select to authenticated
  using ((select private.can_see_job(job_id)));
create policy "Admins fix dates" on public.job_stage_dates for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------- Checks that stop mistakes ----------

-- Only employees or admins can lead or crew a job. Only customers can be job contacts.
create function private.check_job_roles()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  person uuid;
  allowed public.user_role[];
begin
  if tg_table_name = 'jobs' then
    person := new.lead_id;  allowed := array['admin', 'employee']::public.user_role[];
  elsif tg_table_name = 'job_crew' then
    person := new.employee_id;  allowed := array['admin', 'employee']::public.user_role[];
  else
    person := new.customer_id;  allowed := array['customer']::public.user_role[];
  end if;

  if person is not null and not exists (
    select 1 from public.profiles where id = person and role = any (allowed)
  ) then
    raise exception 'That person has the wrong role for this (%).', tg_table_name;
  end if;
  return new;
end;
$$;

create trigger check_lead_role     before insert or update of lead_id on public.jobs
  for each row execute function private.check_job_roles();
create trigger check_crew_role     before insert or update on public.job_crew
  for each row execute function private.check_job_roles();
create trigger check_contact_role  before insert or update on public.job_contacts
  for each row execute function private.check_job_roles();

-- Record the date whenever a job reaches a new step.
create function private.record_stage_date()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.stage is distinct from old.stage then
    insert into public.job_stage_dates (job_id, stage)
    values (new.id, new.stage)
    on conflict (job_id, stage) do nothing;
  end if;
  return new;
end;
$$;

create trigger on_stage_change after insert or update of stage on public.jobs
  for each row execute function private.record_stage_date();

-- ---------- Contact info customers may see ----------

-- Customers can't read the people list directly. This hands them only the
-- name and phone of the lead, plus any crew marked "show to customer",
-- and only for jobs they're on.
create function public.job_team(job uuid)
returns table (full_name text, phone text, is_lead boolean)
language sql stable security definer set search_path = ''
as $$
  select p.full_name, p.phone, coalesce(p.id = j.lead_id, false) as is_lead
  from public.jobs j
  join public.profiles p
    on p.id = j.lead_id
    or p.id in (select c.employee_id from public.job_crew c
                where c.job_id = j.id and c.show_to_customer)
  where j.id = job and private.can_see_job(job)
  order by is_lead desc, p.full_name;
$$;
revoke all on function public.job_team(uuid) from public, anon;
grant execute on function public.job_team(uuid) to authenticated;
