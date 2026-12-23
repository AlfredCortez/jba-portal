-- A small stand-in for the parts of Supabase our SQL files rely on.
-- The tests run in a throwaway database, so they never touch the real one.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

-- The list of tables Supabase announces live changes for.
create publication supabase_realtime;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text unique,
  raw_user_meta_data jsonb
);
-- Supabase reads the logged-in person from their signed token. Here the test sets it.
create function auth.jwt() returns jsonb language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as
  $$ select (auth.jwt() ->> 'sub')::uuid $$;
grant usage on schema auth to anon, authenticated;
grant execute on function auth.jwt(), auth.uid() to anon, authenticated;

create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated;
grant all on storage.objects to authenticated;

-- Older Supabase projects open every new table to the website by default.
-- Copying that here proves our own locks still win.
grant usage on schema public to anon, authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
