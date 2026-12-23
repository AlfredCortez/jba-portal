# Releases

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
