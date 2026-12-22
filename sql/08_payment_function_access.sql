-- =====================================================================
-- Step 8: Let the payment function read and update what it needs
-- Run this after 07_payments.sql.
--
-- The payment function inside Supabase uses the "service_role" (secret key).
-- Newer Supabase projects don't give that role access to new tables
-- automatically, so we grant it exactly what the function uses, and no more.
-- The website and its users are not affected.
-- =====================================================================

grant usage on schema public to service_role;

grant select, update on table public.invoices        to service_role;  -- find the invoice, mark it paid
grant select, update on table public.jobs            to service_role;  -- move the job to the next step
grant select, insert on table public.payment_events  to service_role;  -- keep the payment record

-- Moving a job's step adds a date row through an automatic step that
-- already runs with its own permissions, so nothing more is needed for that.
