-- =====================================================================
-- Step 5: Made-up demo data
-- Run this after creating the 6 demo logins in Authentication > Users.
-- Safe to run again: it clears the demo jobs and puts them back fresh.
-- Every person, company and job here is made up.
-- =====================================================================

begin;  -- all or nothing: if anything fails, nothing is changed

-- Stop here with a clear message if a demo login is missing.
do $$
declare missing int;
begin
  select 6 - count(*) into missing from auth.users
  where email in ('admin.demo@example.com', 'lead.demo@example.com', 'crew.demo@example.com',
                  'pm.demo@example.com', 'owner.demo@example.com', 'gc.demo@example.com');
  if missing > 0 then
    raise exception '% demo login(s) missing. Create all 6 in Authentication > Users first.', missing;
  end if;
end $$;

-- ---------- 1. Names, phones and roles for the demo logins ----------
update public.profiles p
set full_name = d.full_name, phone = d.phone, company = d.company, role = d.role::public.user_role
from auth.users u
join (values
  ('admin.demo@example.com',  'Alex Morgan',  '704-555-0100', 'JBA Ventures',            'admin'),
  ('lead.demo@example.com',   'Marcus Reed',  '704-555-0141', 'JBA Ventures',            'employee'),
  ('crew.demo@example.com',   'Tony Alvarez', '704-555-0172', 'JBA Ventures',            'employee'),
  ('pm.demo@example.com',     'Dana Brooks',  '980-555-0123', 'Brookline Property Group', 'customer'),
  ('owner.demo@example.com',  'Raj Patel',    '704-555-0188', 'Patel Holdings',           'customer'),
  ('gc.demo@example.com',     'Lisa Chen',    '803-555-0155', 'Summit Builders',          'customer')
) as d (email, full_name, phone, company, role) on d.email = u.email
where p.id = u.id;


-- ---------- 2. Clear old demo jobs (everything attached goes with them) ----------
delete from public.jobs where id::text like 'de000000-%';

-- ---------- 3. The jobs ----------
-- A shortcut for looking up a demo person's id by email.
create temporary table demo_people as
select u.email, u.id from auth.users u where u.email like '%.demo@example.com';

insert into public.jobs (id, title, site_address, building_type, stage, lead_id, scheduled_for)
values
  ('de000000-0000-0000-0000-000000000001', 'Parkview Apartments walkway cover',     '1200 Parkview Dr, Charlotte, NC',   'City apartments', 'quote_sent',   null, null),
  ('de000000-0000-0000-0000-000000000002', 'Summit Medical office sunshades',       '88 Commerce Blvd, Rock Hill, SC',   'Business park',   'approved',     (select id from demo_people where email = 'crew.demo@example.com'), null),
  ('de000000-0000-0000-0000-000000000003', 'Harbor Cold Storage equipment cover',   '410 Industrial Way, Concord, NC',   'Warehouse',       'deposit_paid', (select id from demo_people where email = 'crew.demo@example.com'), null),
  ('de000000-0000-0000-0000-000000000004', 'Oak Street Flats side entrances',       '57 Oak St, Charlotte, NC',          'City apartments', 'measured',     (select id from demo_people where email = 'lead.demo@example.com'), null),
  ('de000000-0000-0000-0000-000000000005', 'Gateway Logistics dock canopies',       '2300 Gateway Pkwy, Gastonia, NC',   'Warehouse',       'ordered',      (select id from demo_people where email = 'crew.demo@example.com'), null),
  ('de000000-0000-0000-0000-000000000006', 'Brookline Commons courtyard louvers',   '900 Brookline Ave, Charlotte, NC',  'City apartments', 'scheduled',    (select id from demo_people where email = 'lead.demo@example.com'), current_date + 9),
  ('de000000-0000-0000-0000-000000000007', 'Riverside Lofts entrance awning',       '15 River Rd, Belmont, NC',          'City apartments', 'installed',    (select id from demo_people where email = 'lead.demo@example.com'), current_date - 6),
  ('de000000-0000-0000-0000-000000000008', 'Building 4 break area canopy',          '3000 Tech Park Dr, Charlotte, NC',  'Business park',   'paid_in_full', (select id from demo_people where email = 'lead.demo@example.com'), current_date - 40);

-- ---------- 4. Who is on each job ----------
insert into public.job_contacts (job_id, customer_id, title)
select j::uuid, (select id from demo_people where email = e), t
from (values
  ('de000000-0000-0000-0000-000000000001', 'pm.demo@example.com',    'Property manager'),
  ('de000000-0000-0000-0000-000000000002', 'gc.demo@example.com',    'General contractor'),
  ('de000000-0000-0000-0000-000000000003', 'gc.demo@example.com',    'General contractor'),
  ('de000000-0000-0000-0000-000000000004', 'owner.demo@example.com', 'Building owner'),
  ('de000000-0000-0000-0000-000000000005', 'gc.demo@example.com',    'General contractor'),
  ('de000000-0000-0000-0000-000000000006', 'pm.demo@example.com',    'Property manager'),
  ('de000000-0000-0000-0000-000000000007', 'pm.demo@example.com',    'Property manager'),
  ('de000000-0000-0000-0000-000000000007', 'owner.demo@example.com', 'Building owner'),
  ('de000000-0000-0000-0000-000000000008', 'owner.demo@example.com', 'Building owner')
) as c (j, e, t);

insert into public.job_crew (job_id, employee_id, show_to_customer)
select j::uuid, (select id from demo_people where email = e), s
from (values
  ('de000000-0000-0000-0000-000000000006', 'crew.demo@example.com', true),
  ('de000000-0000-0000-0000-000000000007', 'crew.demo@example.com', false),
  ('de000000-0000-0000-0000-000000000005', 'lead.demo@example.com', true)
) as c (j, e, s);

-- ---------- 5. Realistic dates for each step reached ----------
-- Replaces today's dates (added automatically) with dates spread over past weeks.
delete from public.job_stage_dates where job_id::text like 'de000000-%';
insert into public.job_stage_dates (job_id, stage, reached_on)
select j.id, s.stage, current_date - (count_back.days_ago * 1)
from public.jobs j
cross join lateral (
  select stage, row_number() over (order by stage) as step
  from unnest(enum_range(null::public.job_stage)) as stage
  where stage <= j.stage
) s
cross join lateral (
  -- each earlier step happened about 8 days before the next one
  select (select count(*) from unnest(enum_range(null::public.job_stage)) x where x <= j.stage) - s.step as steps_back
) b
cross join lateral (select (b.steps_back * 8 + 2)::int as days_ago) count_back
where j.id::text like 'de000000-%';

-- ---------- 6. Quotes and invoices that match each job's step ----------
insert into public.quotes (job_id, number, amount_cents, status, issued_on)
select j.id, 'Q-' || (1000 + row_number() over (order by j.id)),
       a.amount, case when j.stage = 'quote_sent' then 'sent' else 'accepted' end::public.quote_status,
       (select reached_on from public.job_stage_dates d where d.job_id = j.id and d.stage = 'quote_sent')
from public.jobs j
join (values
  ('de000000-0000-0000-0000-000000000001'::uuid,  1845000), ('de000000-0000-0000-0000-000000000002'::uuid, 2260000),
  ('de000000-0000-0000-0000-000000000003'::uuid,  1395000), ('de000000-0000-0000-0000-000000000004'::uuid,  980000),
  ('de000000-0000-0000-0000-000000000005'::uuid,  6420000), ('de000000-0000-0000-0000-000000000006'::uuid, 3150000),
  ('de000000-0000-0000-0000-000000000007'::uuid,   875000), ('de000000-0000-0000-0000-000000000008'::uuid, 2475000)
) as a (id, amount) on a.id = j.id;

-- A revised price still being worked on. Customers must NOT see this one.
insert into public.quotes (job_id, number, amount_cents, status)
values ('de000000-0000-0000-0000-000000000002', 'Q-1009', 2110000, 'draft');

-- Deposit (half) once the job reaches "deposit paid". Final (other half) once installed.
insert into public.invoices (job_id, number, kind, amount_cents, status, issued_on, due_on, paid_on)
select q.job_id, 'INV-' || (2000 + row_number() over (order by q.job_id)), 'deposit', q.amount_cents / 2,
       'paid', d.reached_on - 3, d.reached_on, d.reached_on
from public.quotes q
join public.jobs j on j.id = q.job_id
join public.job_stage_dates d on d.job_id = j.id and d.stage = 'deposit_paid'
where q.status = 'accepted' and j.id::text like 'de000000-%';

insert into public.invoices (job_id, number, kind, amount_cents, status, issued_on, due_on, paid_on)
select q.job_id, 'INV-' || (2100 + row_number() over (order by q.job_id)), 'final',
       q.amount_cents - q.amount_cents / 2,
       case when j.stage = 'paid_in_full' then 'paid' else 'sent' end::public.invoice_status,
       d.reached_on, d.reached_on + 30,
       (select reached_on from public.job_stage_dates p where p.job_id = j.id and p.stage = 'paid_in_full')
from public.quotes q
join public.jobs j on j.id = q.job_id
join public.job_stage_dates d on d.job_id = j.id and d.stage = 'installed'
where q.status = 'accepted' and j.id::text like 'de000000-%';

-- Match the install date on finished jobs to the day they were installed.
update public.jobs j set scheduled_for = d.reached_on
from public.job_stage_dates d
where d.job_id = j.id and d.stage = 'installed' and j.id::text like 'de000000-%';

-- ---------- 7. The schedule and a credit (only once file 10 has been run) ----------
do $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  busy_day date := today + 5;  -- two jobs share this day, so the calendar shows a double-booking
  good_day date := today + 8;
begin
  if to_regclass('public.job_readiness') is null then
    return;
  end if;

  -- Crews don't install on weekends. Push to Monday.
  while extract(isodow from busy_day) > 5 loop busy_day := busy_day + 1; end loop;
  while extract(isodow from good_day) > 5 or good_day = busy_day loop good_day := good_day + 1; end loop;

  update public.jobs set scheduled_for = busy_day where id = 'de000000-0000-0000-0000-000000000005';
  update public.jobs set scheduled_for = busy_day where id = 'de000000-0000-0000-0000-000000000006';
  update public.jobs set scheduled_for = good_day, install_days = 2 where id = 'de000000-0000-0000-0000-000000000004';

  insert into public.job_readiness (job_id, material_ready, lift, lift_fits, site_clear, note) values
    ('de000000-0000-0000-0000-000000000004', true,  'not_needed', false, true,  null),
    ('de000000-0000-0000-0000-000000000005', false, 'needed',     false, true,  'Dock 3 is in use until noon.'),
    ('de000000-0000-0000-0000-000000000006', true,  'booked',     true,  false, 'Painters are in the courtyard that week. Call the site manager first.');

  insert into public.schedule_changes (job_id, from_date, to_date, reason, changed_by) values
    ('de000000-0000-0000-0000-000000000006', busy_day - 7, busy_day, 'rain',     null),
    ('de000000-0000-0000-0000-000000000007', today - 13,   today - 6, 'lift',    null),
    ('de000000-0000-0000-0000-000000000008', today - 48,   today - 40, 'material', null),
    ('de000000-0000-0000-0000-000000000008', today - 55,   today - 48, 'rain',   null);

  -- JBA owes Riverside Lofts for a repair, so it comes off their final payment.
  insert into public.invoices (job_id, number, kind, amount_cents, status, issued_on)
  values ('de000000-0000-0000-0000-000000000007', 'CR-2201', 'other', -25000, 'sent', today);
end $$;

drop table demo_people;

commit;

-- ---------- 8. Show what was made ----------
select j.title, j.stage, l.full_name as lead,
       (select string_agg(p.full_name, ', ') from public.job_contacts c join public.profiles p on p.id = c.customer_id where c.job_id = j.id) as customers,
       (select count(*) from public.quotes q where q.job_id = j.id) as quotes,
       (select count(*) from public.invoices i where i.job_id = j.id) as invoices
from public.jobs j left join public.profiles l on l.id = j.lead_id
where j.id::text like 'de000000-%'
order by j.stage;
