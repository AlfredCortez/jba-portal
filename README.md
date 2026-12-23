# JBA Ventures job portal

**Live demo:** https://portal.jbaventures.app (use the "Try as…" buttons, no sign-up needed)

A customer portal for a canopy and awning company. Admins, crew and customers log in to follow each job from quote to final payment: a color-coded progress tracker, job photos, quotes, invoices and online payment.

> A portfolio project by Alfred Cortez, not a real business. Every job, customer and payment in the demo is made up. Built with help from Claude, an AI assistant. I set the requirements and security priorities, set up every service, and tested each feature.

## What it shows

- **The database enforces every rule.** Row level security in Postgres decides who sees what, so a bug in a page can't leak another customer's job. Each rule was tested by logging in as each role and trying to break it.
- **Three roles.** Admins see everything. Crew see only their own jobs and never see prices. Customers see their own jobs, quotes and invoices, and can pay.
- **Passwordless login.** Users get a 6-digit code by email (Supabase Auth with Resend). Sign-ups are off, so only people an admin adds can log in.
- **Real payments, in test mode.** Stripe Checkout handles cards, so card numbers never touch the site. A signed webhook (a Supabase Edge Function) marks invoices paid, and it's safe if Stripe sends the same event twice.
- **Private files.** Photos and PDFs sit in private storage and are shown through links that expire after an hour.
- **Read-only demo accounts.** Visitors can try every role, but the database refuses any change from a demo login.

## Built with

Next.js 16 (App Router, server actions) · React 19 · Supabase (Postgres, Auth, Storage, Edge Functions) · Stripe · Resend · Vercel

## How it's organized

| Folder | What's in it |
| --- | --- |
| `app/` | Pages: login, job list, job details, admin |
| `components/` | Shared pieces: header, footer, progress tracker |
| `lib/` | Supabase clients, the logged-in viewer, formatting, tests |
| `sql/` | The whole database, in 8 files run in order: tables, rules, demo data, payments |
| `supabase/functions/stripe-webhook/` | The payment webhook |
| `proxy.js` | Keeps users logged in and sends logged-out visitors to `/login` |

## Run it yourself

1. Create a free Supabase project and run the files in `sql/` in order in its SQL Editor.
2. Copy `.env.example` to `.env.local` and fill in your own values. Never commit `.env.local`.
3. `npm install`, then `npm run dev`, and open http://localhost:3000
4. `npm test` runs the unit tests.

Payments also need a Stripe test account, the webhook deployed as a Supabase Edge Function, and its secrets set in Supabase.

## Related

The company's marketing website is a separate project: [jba-website](https://github.com/AlfredCortez/jba-website), live at https://jbaventures.app
