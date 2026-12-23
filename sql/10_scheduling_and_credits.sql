-- =====================================================================
-- Step 10: Scheduling, credits, and the paid-in-full rule
-- Run this after 09_live_board.sql. Safe to run again.
--
-- 1. A job can't move to "Paid in full" while money is still owed.
-- 2. Invoices can be negative: a credit, for when JBA owes the customer.
-- 3. A payment and any credits it uses are settled together, or not at all.
-- 4. Each job can be checked off as ready to install, and every date
--    change is remembered with its reason.
-- =====================================================================

-- ---------- 1. Paid in full means paid in full ----------

-- What the customer still owes on a job. Sent invoices add up, credits
-- count against them. Drafts, paid and void ones don't count.
create or replace function private.job_balance(job uuid)
returns bigint language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount_cents), 0)::bigint from public.invoices where job_id = job and status = 'sent';
$$;
revoke all on function private.job_balance(uuid) from public;

create or replace function private.check_paid_in_full()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.stage = 'paid_in_full'
     and (tg_op = 'INSERT' or old.stage is distinct from new.stage)
     and private.job_balance(new.id) > 0 then
    raise exception 'This job still has money owed' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists check_paid_in_full on public.jobs;
create trigger check_paid_in_full before insert or update of stage on public.jobs
  for each row execute function private.check_paid_in_full();

-- ---------- 2. Credits ----------

-- The old rule said an invoice couldn't be below zero. Quotes still can't.
alter table public.invoices drop constraint if exists invoices_amount_cents_check;

-- ---------- 3. Settling a payment ----------

-- Called by the payment function after Stripe confirms a payment. Everything
-- in here happens together: if any part fails, nothing is changed.
-- Returns what happened, in plain words, for the payment record.
create or replace function public.settle_invoice(invoice uuid, paid_cents bigint, session_id text, intent text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  bill public.invoices;
  credit bigint;
  target public.job_stage;
  today date := (now() at time zone 'America/New_York')::date;
begin
  -- "for update" makes a second payment for the same job wait its turn.
  select * into bill from public.invoices where id = invoice;
  if not found then
    return 'No matching invoice. Check this payment in Stripe.';
  end if;
  perform 1 from public.jobs where id = bill.job_id for update;
  select * into bill from public.invoices where id = invoice for update;

  if bill.status = 'paid' then
    if bill.stripe_session_id = session_id then
      return 'Invoice marked paid.';  -- Stripe repeated a message we already handled
    end if;
    return 'Invoice was already paid. Possible double payment: check Stripe.';
  end if;

  select coalesce(sum(amount_cents), 0) into credit
  from public.invoices where job_id = bill.job_id and status = 'sent' and amount_cents < 0;

  if bill.status <> 'sent' or bill.amount_cents + credit <> paid_cents then
    return format('Not applied: invoice is %s for %s with %s in credit, payment was %s.',
                  bill.status, bill.amount_cents, -credit, paid_cents);
  end if;

  update public.invoices
  set status = 'paid', paid_on = today, stripe_session_id = session_id, stripe_payment_intent = intent
  where id = bill.id;

  -- These credits were taken off this payment, so they're used up now.
  update public.invoices set status = 'paid', paid_on = today
  where job_id = bill.job_id and status = 'sent' and amount_cents < 0;

  -- Move the job forward, never backward.
  target := case bill.kind when 'deposit' then 'deposit_paid' when 'final' then 'paid_in_full' end;
  if target = 'paid_in_full' and private.job_balance(bill.job_id) > 0 then
    return 'Invoice marked paid. The job stays where it is because other invoices are still unpaid.';
  end if;
  update public.jobs set stage = target where id = bill.job_id and stage < target;

  return 'Invoice marked paid.';
end;
$$;
-- Only the payment function may call this. Nobody using the website can.
revoke all on function public.settle_invoice(uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.settle_invoice(uuid, bigint, text, text) to service_role;

-- ---------- 4. Scheduling ----------

alter table public.jobs add column if not exists install_days int not null default 1
  check (install_days between 1 and 30);

-- What has to be true before a crew leaves for the job. No row = nothing checked yet.
create table if not exists public.job_readiness (
  job_id         uuid primary key references public.jobs (id) on delete cascade,
  material_ready boolean not null default false,
  lift           text not null default 'unknown' check (lift in ('unknown', 'not_needed', 'needed', 'booked')),
  lift_fits      boolean not null default false,   -- can the lift actually get to the spot?
  site_clear     boolean not null default false,   -- no other trades in the way that day
  note           text check (length(note) <= 500)
);

-- Every time an install date moves, and why.
create table if not exists public.schedule_changes (
  id         bigint generated always as identity primary key,
  job_id     uuid not null references public.jobs (id) on delete cascade,
  from_date  date not null,
  to_date    date,
  reason     text not null check (reason in ('rain', 'material', 'lift', 'site', 'crew', 'customer', 'other')),
  changed_by uuid references public.profiles (id) on delete set null default auth.uid(),
  changed_at timestamptz not null default now()
);

alter table public.job_readiness    enable row level security;
alter table public.schedule_changes enable row level security;
revoke all on table public.job_readiness, public.schedule_changes from anon, authenticated;
grant select, insert, update on table public.job_readiness to authenticated;
grant select, insert on table public.schedule_changes to authenticated;

-- Admins and the job's crew can see readiness. Customers can't: the notes are internal.
drop policy if exists "Admins and crew see readiness" on public.job_readiness;
create policy "Admins and crew see readiness" on public.job_readiness for select to authenticated
  using ((select private.is_admin()) or (select private.is_on_crew(job_id)));
drop policy if exists "Admins add readiness" on public.job_readiness;
create policy "Admins add readiness" on public.job_readiness for insert to authenticated
  with check ((select private.is_real_admin()));
drop policy if exists "Admins change readiness" on public.job_readiness;
create policy "Admins change readiness" on public.job_readiness for update to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

-- The history can be read and added to, but never edited or deleted.
drop policy if exists "Admins see date changes" on public.schedule_changes;
create policy "Admins see date changes" on public.schedule_changes for select to authenticated
  using ((select private.is_admin()));
drop policy if exists "Admins record date changes" on public.schedule_changes;
create policy "Admins record date changes" on public.schedule_changes for insert to authenticated
  with check ((select private.is_real_admin()) and changed_by = (select auth.uid()));

-- Sets, moves or clears an install date. Runs as the person asking, so the
-- rules above decide whether they may. "seen_date" is the date on their screen:
-- if it changed meanwhile, we stop instead of undoing someone else's work.
create or replace function public.schedule_job(job uuid, seen_date date, new_date date, days int, why text default null)
returns void language plpgsql security invoker set search_path = ''
as $$
declare
  current_day date;
begin
  select scheduled_for into current_day from public.jobs where id = job for update;
  if not found then
    raise exception 'not_allowed';
  end if;
  if current_day is distinct from seen_date then
    raise exception 'date_changed';
  end if;

  if current_day is not null and current_day is distinct from new_date then
    if why is null then
      raise exception 'reason_needed';
    end if;
    insert into public.schedule_changes (job_id, from_date, to_date, reason)
    values (job, current_day, new_date, why);
  end if;

  update public.jobs set scheduled_for = new_date, install_days = days where id = job;
end;
$$;
revoke all on function public.schedule_job(uuid, date, date, int, text) from public, anon;
grant execute on function public.schedule_job(uuid, date, date, int, text) to authenticated;

-- Announce readiness changes live, the same way as jobs.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'job_readiness'
  ) then
    alter publication supabase_realtime add table public.job_readiness;
  end if;
end $$;
