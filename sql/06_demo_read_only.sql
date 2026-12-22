-- =====================================================================
-- Step 6: Make the demo logins look-only
-- Run this after 05_demo_data.sql.
--
-- Anyone on the internet can press "Try as admin", so the demo accounts
-- must not be able to change, upload or delete anything. They can still
-- open every page and see every button. Your real admin login is not affected.
-- =====================================================================

-- "Is the person asking one of the demo logins?"
-- auth.jwt() is the signed login token, so the email in it can't be faked.
create function private.is_demo()
returns boolean language sql stable set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'email') like '%.demo@example.com', false);
$$;

-- A real admin: an admin who isn't a demo login.
create function private.is_real_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select private.is_admin() and not private.is_demo();
$$;

revoke all on function private.is_demo(), private.is_real_admin() from public;
grant execute on function private.is_demo(), private.is_real_admin() to authenticated;

-- ---------- Swap every "admins can change it" rule for "real admins can change it" ----------
-- Rules that let people SEE things are unchanged.

drop policy "Edit own profile, admins edit all" on public.profiles;
create policy "Edit own profile, admins edit all" on public.profiles for update to authenticated
  using ((id = (select auth.uid()) or (select private.is_admin())) and not (select private.is_demo()))
  with check ((id = (select auth.uid()) or (select private.is_admin())) and not (select private.is_demo()));

drop policy "Admins add jobs" on public.jobs;
drop policy "Admins change jobs" on public.jobs;
drop policy "Admins delete jobs" on public.jobs;
create policy "Admins add jobs" on public.jobs for insert to authenticated
  with check ((select private.is_real_admin()));
create policy "Admins change jobs" on public.jobs for update to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));
create policy "Admins delete jobs" on public.jobs for delete to authenticated
  using ((select private.is_real_admin()));

drop policy "Admins manage contacts" on public.job_contacts;
create policy "Admins manage contacts" on public.job_contacts for all to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Admins manage crew" on public.job_crew;
create policy "Admins manage crew" on public.job_crew for all to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Admins fix dates" on public.job_stage_dates;
create policy "Admins fix dates" on public.job_stage_dates for update to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Admins manage photos" on public.job_photos;
create policy "Admins manage photos" on public.job_photos for all to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Crew add photos to their jobs" on public.job_photos;
create policy "Crew add photos to their jobs" on public.job_photos for insert to authenticated
  with check ((select private.is_on_crew(job_id)) and uploaded_by = (select auth.uid())
              and not (select private.is_demo()));

drop policy "Admins manage quotes" on public.quotes;
create policy "Admins manage quotes" on public.quotes for all to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Admins manage invoices" on public.invoices;
create policy "Admins manage invoices" on public.invoices for all to authenticated
  using ((select private.is_real_admin())) with check ((select private.is_real_admin()));

drop policy "Admins upload job files" on storage.objects;
drop policy "Admins replace job files" on storage.objects;
drop policy "Admins delete job files" on storage.objects;
drop policy "Crew upload photos to their jobs" on storage.objects;

create policy "Admins upload job files" on storage.objects for insert to authenticated
  with check (bucket_id in ('job-photos', 'job-documents') and private.is_real_admin()
              and private.job_from_path(name) is not null);
create policy "Admins replace job files" on storage.objects for update to authenticated
  using (bucket_id in ('job-photos', 'job-documents') and private.is_real_admin())
  with check (bucket_id in ('job-photos', 'job-documents') and private.is_real_admin());
create policy "Admins delete job files" on storage.objects for delete to authenticated
  using (bucket_id in ('job-photos', 'job-documents') and private.is_real_admin());
create policy "Crew upload photos to their jobs" on storage.objects for insert to authenticated
  with check (bucket_id = 'job-photos' and private.is_on_crew(private.job_from_path(name))
              and not private.is_demo());

-- Changing roles: real admins only.
create or replace function public.set_user_role(target_user uuid, new_role public.user_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_real_admin() then
    raise exception 'Only an admin can change roles';
  end if;
  if target_user = (select auth.uid()) then
    raise exception 'Admins cannot change their own role';
  end if;
  update public.profiles set role = new_role where id = target_user;
end;
$$;
