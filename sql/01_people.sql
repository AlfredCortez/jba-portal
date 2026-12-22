-- =====================================================================
-- Step 1: People and their roles
-- Every login gets one row here saying who they are: admin, employee or customer.
-- =====================================================================

-- The three kinds of login. Nothing else is allowed.
create type public.user_role as enum ('admin', 'employee', 'customer');

-- One row per person. "id" is the same id Supabase gives their login.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  phone      text,
  company    text,
  role       public.user_role not null default 'customer',
  created_at timestamptz not null default now()
);

-- Turn on the database's own security rules for this table.
-- From here on, nobody can see or change a row unless a rule below allows it.
alter table public.profiles enable row level security;

-- Start from nothing, then hand out only what is needed.
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
-- People may edit their name, phone and company. Not their role.
grant update (full_name, phone, company) on table public.profiles to authenticated;

-- A private area for helper tools. The website can't call these directly.
create schema if not exists private;
grant usage on schema private to authenticated;

-- "Is the person asking an admin?" Used by many rules.
create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

-- Rule: you can see your own row. Admins can see everyone.
create policy "See own profile, admins see all"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));

-- Rule: you can edit your own row. Admins can edit anyone's.
create policy "Edit own profile, admins edit all"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()))
  with check (id = (select auth.uid()) or (select private.is_admin()));

-- No rule lets anyone add or delete rows from the website.
-- Rows are added only by the automatic step below.

-- When someone makes an account, give them a profile as a customer.
-- Everyone starts as a customer, whatever they type in on the sign-up form,
-- so nobody can sign themselves up as an admin.
create function private.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

create trigger on_new_login_create_profile
  after insert on auth.users
  for each row execute function private.create_profile_for_new_user();

-- The only way to change someone's role: an admin asks for it.
-- Admins can't change their own role, so the last admin can't lock everyone out.
create function public.set_user_role(target_user uuid, new_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  if target_user = (select auth.uid()) then
    raise exception 'Admins cannot change their own role';
  end if;
  update public.profiles set role = new_role where id = target_user;
end;
$$;
revoke all on function public.set_user_role(uuid, public.user_role) from public, anon;
grant execute on function public.set_user_role(uuid, public.user_role) to authenticated;
