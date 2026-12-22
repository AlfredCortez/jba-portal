-- =====================================================================
-- Step 4: Let crew upload photos for jobs they're on
-- Run this after 03_photos_quotes_invoices.sql.
--
-- Employees can ADD photos to jobs they lead or are on the crew for.
-- They can't edit or delete photos, and can't touch quotes or invoices.
-- Admins still manage everything.
-- =====================================================================

-- Remember who uploaded each photo. Filled in automatically.
alter table public.job_photos
  add column uploaded_by uuid references public.profiles (id) on delete set null
  default auth.uid();

-- Crew can add a photo row, only for their own jobs and only as themselves.
create policy "Crew add photos to their jobs" on public.job_photos for insert to authenticated
  with check ((select private.is_on_crew(job_id)) and uploaded_by = (select auth.uid()));

-- Crew can upload the photo file, only into the photo folder of their own jobs.
create policy "Crew upload photos to their jobs" on storage.objects for insert to authenticated
  with check (bucket_id = 'job-photos' and private.is_on_crew(private.job_from_path(name)));
