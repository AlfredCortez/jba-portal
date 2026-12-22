-- =====================================================================
-- Step 3: Photos, quotes and invoices
-- Run this after 02_jobs.sql.
--
-- Photos:    admins, the job's crew and the job's customers can see them.
-- Quotes and invoices (the prices): admins, and the job's customers once
--            they've been sent. Employees never see them. Drafts stay hidden.
-- Only admins add, change or delete any of these for now.
--
-- Money is stored in cents (1250.00 dollars = 125000) because computers
-- add whole numbers exactly, but can be off by a fraction with decimals.
-- Stripe, which we'll use for payments, also works in cents.
-- =====================================================================

-- ---------- File storage ----------
-- Two private "buckets" (folders in the cloud). Private means every file
-- is locked unless a rule below opens it. Each job gets its own folder,
-- named with the job's id, so the rules can tell which job a file is for.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('job-photos',    'job-photos',    false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('job-documents', 'job-documents', false, 10485760, array['application/pdf']);

-- ---------- The tables ----------

create table public.job_photos (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.jobs (id) on delete cascade,
  storage_path text not null unique,          -- where the file is, e.g. "<job id>/front.jpg"
  caption      text,
  taken_on     date not null default current_date,
  created_at   timestamptz not null default now(),
  check (storage_path like job_id::text || '/%')   -- the file must be in this job's folder
);

create type public.quote_status as enum ('draft', 'sent', 'accepted', 'declined');

create table public.quotes (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.jobs (id) on delete cascade,
  number       text not null unique,          -- e.g. "Q-1042"
  amount_cents bigint not null check (amount_cents >= 0),
  status       public.quote_status not null default 'draft',
  issued_on    date,
  pdf_path     text unique,
  created_at   timestamptz not null default now(),
  check (pdf_path is null or pdf_path like job_id::text || '/%')
);

create type public.invoice_kind as enum ('deposit', 'final', 'other');
create type public.invoice_status as enum ('draft', 'sent', 'paid', 'void');

create table public.invoices (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.jobs (id) on delete cascade,
  number       text not null unique,          -- e.g. "INV-2051"
  kind         public.invoice_kind not null default 'other',
  amount_cents bigint not null check (amount_cents >= 0),
  status       public.invoice_status not null default 'draft',
  issued_on    date,
  due_on       date,
  paid_on      date,
  pdf_path     text unique,
  created_at   timestamptz not null default now(),
  check (pdf_path is null or pdf_path like job_id::text || '/%')
);

-- ---------- Locks ----------

alter table public.job_photos enable row level security;
alter table public.quotes     enable row level security;
alter table public.invoices   enable row level security;

revoke all on table public.job_photos, public.quotes, public.invoices from anon, authenticated;
grant select, insert, update, delete on table public.job_photos, public.quotes, public.invoices
  to authenticated;

-- ---------- Helpers ----------

-- Reads the job id from a file's folder name. Returns nothing if the
-- folder isn't a real id, so a strange file name can't cause an error.
create function private.job_from_path(path text)
returns uuid language plpgsql immutable set search_path = ''
as $$
begin
  return split_part(path, '/', 1)::uuid;
exception when others then
  return null;
end;
$$;

-- Can this person open this price document? Admins always.
-- Customers on the job, only once it has been sent.
create function private.can_see_document(path text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin()
      or (private.is_job_contact(private.job_from_path(path)) and (
            exists (select 1 from public.quotes   where pdf_path = path and status <> 'draft')
         or exists (select 1 from public.invoices where pdf_path = path and status <> 'draft')));
$$;

revoke all on function private.job_from_path(text), private.can_see_document(text) from public;
grant execute on function private.job_from_path(text), private.can_see_document(text) to authenticated;

-- ---------- Rules for the tables ----------

create policy "See photos for your jobs" on public.job_photos for select to authenticated
  using ((select private.can_see_job(job_id)));
create policy "Admins manage photos" on public.job_photos for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Note: no employee rule here at all. Crew can't see prices.
create policy "Customers see sent quotes" on public.quotes for select to authenticated
  using ((select private.is_admin())
         or (status <> 'draft' and (select private.is_job_contact(job_id))));
create policy "Admins manage quotes" on public.quotes for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "Customers see sent invoices" on public.invoices for select to authenticated
  using ((select private.is_admin())
         or (status <> 'draft' and (select private.is_job_contact(job_id))));
create policy "Admins manage invoices" on public.invoices for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- ---------- Rules for the files themselves ----------

create policy "Open photos for your jobs" on storage.objects for select to authenticated
  using (bucket_id = 'job-photos' and private.can_see_job(private.job_from_path(name)));

create policy "Open sent quotes and invoices" on storage.objects for select to authenticated
  using (bucket_id = 'job-documents' and private.can_see_document(name));

create policy "Admins upload job files" on storage.objects for insert to authenticated
  with check (bucket_id in ('job-photos', 'job-documents') and private.is_admin()
              and private.job_from_path(name) is not null);

create policy "Admins replace job files" on storage.objects for update to authenticated
  using (bucket_id in ('job-photos', 'job-documents') and private.is_admin())
  with check (bucket_id in ('job-photos', 'job-documents') and private.is_admin());

create policy "Admins delete job files" on storage.objects for delete to authenticated
  using (bucket_id in ('job-photos', 'job-documents') and private.is_admin());
