-- =====================================================================
-- Step 7: Online payments
-- Run this after 06_demo_read_only.sql.
--
-- Stripe handles the card. This adds a place to record what Stripe tells us.
-- Only the payment function inside Supabase writes here. Nobody using the
-- website can mark an invoice paid or add a payment record.
-- =====================================================================

-- Which Stripe payment settled each invoice.
alter table public.invoices
  add column stripe_session_id     text unique,
  add column stripe_payment_intent text;

-- Every payment message Stripe sends, kept as a record.
-- Stripe can send the same message twice; the unique event id means we only count it once.
create table public.payment_events (
  stripe_event_id   text primary key,
  stripe_session_id text,
  invoice_id        uuid references public.invoices (id) on delete set null,
  amount_cents      bigint,
  result            text not null,          -- what happened, in plain words
  received_at       timestamptz not null default now()
);

alter table public.payment_events enable row level security;
revoke all on table public.payment_events from anon, authenticated;
grant select on table public.payment_events to authenticated;

-- Admins can read the record. No rule lets anyone write to it from the website.
create policy "Admins see payment records" on public.payment_events for select to authenticated
  using ((select private.is_admin()));
