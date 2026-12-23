# Releases

## V1.3: Crew scheduling (December 23, 2026)

- **Two-week calendar** at `/schedule`. Drag a job to a day, or select it to set the date.
- **Ready to install check:** material, lift booked, lift access, and a clear site. A job shows what's holding it up.
- **Double-booking warning** when someone is on two jobs the same day, with a link to check the drive between them.
- **Reasons for date changes** are recorded and counted, to show what delays jobs most.
- **Crew schedule** for phones: upcoming jobs, what isn't ready, and directions.
- **Paid in full is now protected** by the database: a job can't be finished while money is owed.
- **Credits:** invoices can be negative, and a credit comes off the customer's next payment.
- **Fixed:** a payment for a deleted invoice is now recorded instead of lost.

## V1.2: Live job board (December 23, 2026)

- **Drag-and-drop board** at `/board` for admins, with one column per step. Every card also has a menu, so it works with a keyboard and without dragging.
- **Live updates.** When a job moves, open pages update by themselves. Each person only hears about jobs they're allowed to see.
- **No silent overwrites.** If two admins move the same job, the second one is told instead of undoing the first.
- **Undo**, plus a warning when a job moves to Paid in full with money still owed.
- **Fixed:** moving a job back a step used to leave the dates of later steps behind.
- New code is in TypeScript.

## V1.1: Automated checks (December 23, 2026)

- 34 tests that build the real database from the `sql/` files and try to break its security rules as each kind of user.
- GitHub Actions runs the tests and a full build on every push.

## V1.0: Job portal (December 22, 2026)

- Logins by emailed code, three roles, progress tracker, photos, quotes, invoices, Stripe payments and look-only demo accounts.
