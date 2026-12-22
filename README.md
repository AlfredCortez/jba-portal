# JBA Ventures job portal

Customers, crew and admins log in to follow canopy and awning jobs from quote to payment. Built with Next.js, React and Supabase. All data in the demo is made up.

## Security

- The database decides who sees what (row level security), so a mistake in a page can't leak another customer's job.
- Customers log in with an emailed code. No passwords to steal or reuse.
- Prices live in separate tables that crew can't read at all.
- The Supabase secret key is never used in this project.

## Run it

1. Copy `.env.example` to `.env.local` and fill it in.
2. `npm install`
3. `npm run dev`, then open http://localhost:3000

`npm test` checks the tracker colors. The `sql` folder holds the database setup, in order.

Live demo coming soon