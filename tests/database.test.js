import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { demoJob, openDatabase, people } from "./database.js";

let db, as, idOf, tryOut;
before(async () => ({ db, as, idOf, tryOut } = await openDatabase()));
after(() => db.close());

const howMany = async (who, table) => Number((await as(who, `select count(*) as n from ${table}`)).rows[0].n);

// Blocked by a permission or a rule: the database raises an error.
const refused = (promise) => assert.rejects(promise, /permission denied|row-level security|Only an admin/);
// Blocked quietly: the row is invisible, so nothing matches and nothing changes.
const changesNothing = async (promise) => assert.equal((await promise).affectedRows, 0);

const addPhoto = "insert into public.job_photos (job_id, storage_path) values ($1, $2)";
const addFile = "insert into storage.objects (bucket_id, name) values ($1, $2)";

describe("who can see which jobs", () => {
  const expected = { admin: 8, demoAdmin: 8, demoLead: 5, demoCrew: 5, demoManager: 3, demoOwner: 3, demoContractor: 3, crew: 1, customer: 1, stranger: 0 };
  for (const [who, jobs] of Object.entries(expected)) {
    test(`${who} sees ${jobs}`, async () => assert.equal(await howMany(people[who], "public.jobs"), jobs));
  }
  test("a logged-out visitor can't read jobs at all", () => refused(as(null, "select * from public.jobs")));
});

describe("prices", () => {
  test("crew never see quotes or invoices", async () => {
    for (const who of [people.crew, people.demoLead, people.demoCrew]) {
      assert.equal(await howMany(who, "public.quotes"), 0);
      assert.equal(await howMany(who, "public.invoices"), 0);
    }
  });
  test("customers never see a draft quote", async () => {
    const { rows } = await as(people.demoContractor, "select number, status from public.quotes");
    assert.ok(rows.length > 0);
    assert.ok(rows.every((quote) => quote.status !== "draft"));
  });
  test("a customer can't mark their own invoice paid", () =>
    changesNothing(as(people.customer, "update public.invoices set status = 'paid'")));
  test("a customer can't lower a quote", () =>
    changesNothing(as(people.customer, "update public.quotes set amount_cents = 1")));
});

describe("people and roles", () => {
  test("a customer can't make themselves an admin", () =>
    refused(as(people.customer, "update public.profiles set role = 'admin'")));
  test("a customer can't use the role tool", () =>
    refused(as(people.customer, "select public.set_user_role($1, 'admin')", [idOf[people.customer]])));
  test("a customer sees only their own profile", async () =>
    assert.equal(await howMany(people.customer, "public.profiles"), 1));
  test("an admin can't change their own role and get locked out", () =>
    assert.rejects(as(people.admin, "select public.set_user_role($1, 'customer')", [idOf[people.admin]]), /own role/));
  test("a new sign-up is always a customer, whatever they send", async () => {
    await db.query("insert into auth.users (email, raw_user_meta_data) values ('sneaky@jba.test', '{\"role\":\"admin\"}')");
    const { rows } = await db.query("select p.role from public.profiles p join auth.users u using (id) where u.email = 'sneaky@jba.test'");
    assert.equal(rows[0].role, "customer");
  });
});

describe("photos", () => {
  test("crew can add a photo to their own job", async () => {
    assert.equal((await as(people.crew, addPhoto, [demoJob(7), `${demoJob(7)}/a.jpg`])).affectedRows, 1);
    assert.equal((await as(people.crew, addFile, ["job-photos", `${demoJob(7)}/a.jpg`])).affectedRows, 1);
  });
  test("crew can't add one to a job they're not on", async () => {
    await refused(as(people.crew, addPhoto, [demoJob(1), `${demoJob(1)}/a.jpg`]));
    await refused(as(people.crew, addFile, ["job-photos", `${demoJob(1)}/a.jpg`]));
  });
  test("crew can't put a file in the price documents folder", () =>
    refused(as(people.crew, addFile, ["job-documents", `${demoJob(7)}/fake.pdf`])));
  test("customers can't add photos", () =>
    refused(as(people.customer, addPhoto, [demoJob(7), `${demoJob(7)}/a.jpg`])));
});

describe("moving a job to another step", () => {
  const move = "update public.jobs set stage = 'approved' where id = $1";
  test("a real admin can", async () => assert.equal((await as(people.admin, move, [demoJob(1)])).affectedRows, 1));
  for (const who of ["crew", "customer", "demoLead"]) {
    test(`${who} can't`, () => changesNothing(as(people[who], move, [demoJob(7)])));
  }
});

describe("demo logins can look but not change", () => {
  test("demo admin can't move, add or delete a job", async () => {
    await changesNothing(as(people.demoAdmin, "update public.jobs set title = 'changed'"));
    await changesNothing(as(people.demoAdmin, "delete from public.jobs"));
    await refused(as(people.demoAdmin, "insert into public.jobs (title) values ('new')"));
  });
  test("demo admin can't change roles", () =>
    refused(as(people.demoAdmin, "select public.set_user_role($1, 'admin')", [idOf[people.customer]])));
  test("demo crew can't upload to their own job", () =>
    refused(as(people.demoCrew, addPhoto, [demoJob(7), `${demoJob(7)}/a.jpg`])));
});

describe("payment records", () => {
  test("not even an admin can write one from the website", () =>
    refused(as(people.admin, "insert into public.payment_events (stripe_event_id, result) values ('evt_fake', 'paid')")));
  test("customers can't see them", async () => assert.equal(await howMany(people.customer, "public.payment_events"), 0));
});

test("every table in the public area has its security rules switched on", async () => {
  const { rows } = await db.query("select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity");
  assert.deepEqual(rows, []);
});

describe("the live board", () => {
  test("changes to jobs are announced, and nothing with prices is", async () => {
    const { rows } = await db.query("select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1");
    assert.deepEqual(rows.map((row) => row.tablename), ["job_readiness", "jobs"]);
  });
  test("a stale move doesn't undo someone else's", () =>
    // Job 7 is at Installed. This admin's screen still says Ordered.
    changesNothing(as(people.admin, "update public.jobs set stage = 'scheduled' where id = $1 and stage = 'ordered'", [demoJob(7)])));
  test("moving a job back clears the dates of later steps", async () => {
    const { rows } = await as(
      people.admin,
      "with moved as (update public.jobs set stage = 'measured' where id = $1 returning id) select id from moved",
      [demoJob(7)],
      "select stage from public.job_stage_dates where job_id = $1 order by stage",
    );
    assert.deepEqual(rows.map((row) => row.stage), ["quote_sent", "approved", "deposit_paid", "measured"]);
  });
});

describe("paid in full", () => {
  const finish = "update public.jobs set stage = 'paid_in_full' where id = $1";
  test("not even an admin can finish a job that has money owed", () =>
    assert.rejects(as(people.admin, finish, [demoJob(7)]), /still has money owed/));
  test("a job with nothing owed can be finished", async () => {
    await tryOut(async (tx) => {
      await tx.query("update public.invoices set status = 'paid' where job_id = $1", [demoJob(7)]);
      assert.equal((await tx.query(finish, [demoJob(7)])).affectedRows, 1);
    });
  });
  test("a credit that covers the bill counts, a smaller one doesn't", async () => {
    const withCredit = (cents) => tryOut(async (tx) => {
      await tx.query("update public.invoices set amount_cents = $2 where job_id = $1 and amount_cents < 0", [demoJob(7), cents]);
      return tx.query(finish, [demoJob(7)]);
    });
    assert.equal((await withCredit(-437500)).affectedRows, 1);
    await assert.rejects(withCredit(-437499), /still has money owed/);
  });
  test("quotes still can't be negative", () =>
    assert.rejects(as(people.admin, "insert into public.quotes (job_id, number, amount_cents) values ($1, 'Q-X', -1)", [demoJob(7)]), /quotes_amount_cents_check/));
});

describe("settling a payment", () => {
  // Riverside owes 4,375.00 and has a 250.00 credit, so Stripe should collect 4,125.00.
  const settle = async (tx, cents, session = "cs_1") => {
    const { rows } = await tx.query(
      "select public.settle_invoice((select id from public.invoices where job_id = $1 and kind = 'final'), $2, $3, 'pi_1') as result",
      [demoJob(7), cents, session],
    );
    return rows[0].result;
  };
  const stageOf = async (tx, n) => (await tx.query("select stage from public.jobs where id = $1", [demoJob(n)])).rows[0].stage;
  const unpaid = async (tx) => Number((await tx.query("select count(*) as n from public.invoices where job_id = $1 and status = 'sent'", [demoJob(7)])).rows[0].n);

  test("the right amount pays the invoice, uses the credit and finishes the job", () =>
    tryOut(async (tx) => {
      assert.equal(await settle(tx, 412500), "Invoice marked paid.");
      assert.equal(await unpaid(tx), 0);
      assert.equal(await stageOf(tx, 7), "paid_in_full");
    }));
  test("the wrong amount changes nothing", () =>
    tryOut(async (tx) => {
      assert.match(await settle(tx, 437500), /^Not applied/);
      assert.equal(await unpaid(tx), 2);
      assert.equal(await stageOf(tx, 7), "installed");
    }));
  test("the same message twice is harmless, a second payment is flagged", () =>
    tryOut(async (tx) => {
      await settle(tx, 412500);
      assert.equal(await settle(tx, 412500), "Invoice marked paid.");
      assert.match(await settle(tx, 412500, "cs_2"), /Possible double payment/);
    }));
  test("another unpaid invoice keeps the job open", () =>
    tryOut(async (tx) => {
      await tx.query("insert into public.invoices (job_id, number, amount_cents, status) values ($1, 'INV-X', 5000, 'sent')", [demoJob(7)]);
      assert.match(await settle(tx, 412500), /other invoices are still unpaid/);
      assert.equal(await stageOf(tx, 7), "installed");
    }));
  test("a payment for a deleted invoice is reported, not lost", async () => {
    const { rows } = await db.query("select public.settle_invoice(gen_random_uuid(), 100, 'cs', 'pi') as result");
    assert.match(rows[0].result, /^No matching invoice/);
  });
  test("nobody on the website can settle an invoice", async () => {
    for (const who of [people.admin, people.customer, null]) {
      await refused(as(who, "select public.settle_invoice(gen_random_uuid(), 1, 'cs', 'pi')"));
    }
  });
});

describe("scheduling", () => {
  const schedule = "select public.schedule_job($1, $2, $3, 1, $4)";
  const addReadiness = "insert into public.job_readiness (job_id, material_ready) values ($1, true)";
  const dateOf = async (n) => (await db.query("select scheduled_for::text as day from public.jobs where id = $1", [demoJob(n)])).rows[0].day;

  test("a first date needs no reason and leaves no history", async () => {
    const { rows } = await as(people.admin, "select public.schedule_job($1, null, '2027-03-01', 2)", [demoJob(3)],
      "select scheduled_for::text as day, install_days, (select count(*) from public.schedule_changes where job_id = $1)::int as changes from public.jobs where id = $1");
    assert.deepEqual(rows, [{ day: "2027-03-01", install_days: 2, changes: 0 }]);
  });
  test("moving a date needs a reason", async () =>
    assert.rejects(as(people.admin, schedule, [demoJob(5), await dateOf(5), "2027-03-01", null]), /reason_needed/));
  test("a reason from outside the list is refused", async () =>
    assert.rejects(as(people.admin, schedule, [demoJob(5), await dateOf(5), "2027-03-01", "aliens"]), /reason_check/));
  test("a move is recorded with who did it", () =>
    tryOut(async (tx) => {
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: idOf[people.admin], email: people.admin })]);
      await tx.exec("set local role authenticated");
      await tx.query(schedule, [demoJob(5), await (async () => (await tx.query("select scheduled_for::text as day from public.jobs where id = $1", [demoJob(5)])).rows[0].day)(), "2027-03-01", "rain"]);
      const { rows } = await tx.query("select reason, changed_by from public.schedule_changes where job_id = $1", [demoJob(5)]);
      assert.deepEqual(rows, [{ reason: "rain", changed_by: idOf[people.admin] }]);
    }));
  test("an out-of-date screen can't undo someone else's change", () =>
    assert.rejects(as(people.admin, schedule, [demoJob(5), "2020-01-01", "2027-03-01", "rain"]), /date_changed/));
  for (const who of ["crew", "customer", "demoAdmin", "demoLead"]) {
    test(`${who} can't change a date`, async () =>
      assert.rejects(as(people[who], schedule, [demoJob(7), await dateOf(7), "2027-03-01", "rain"]), /not_allowed/));
  }
  test("crew see readiness for their own jobs only", async () => {
    const { rows } = await as(people.demoLead, "select job_id from public.job_readiness order by 1");
    assert.deepEqual(rows.map((row) => row.job_id), [demoJob(4), demoJob(5), demoJob(6)]);
    assert.equal(await howMany(people.crew, "public.job_readiness"), 0);
  });
  test("customers never see readiness notes or date history", async () => {
    for (const table of ["public.job_readiness", "public.schedule_changes"]) {
      assert.equal(await howMany(people.demoManager, table), 0);
    }
  });
  test("only real admins can mark a job ready", async () => {
    assert.equal((await as(people.admin, addReadiness, [demoJob(7)])).affectedRows, 1);
    for (const who of [people.crew, people.customer, people.demoAdmin]) await refused(as(who, addReadiness, [demoJob(7)]));
  });
  test("date history can't be rewritten", () => refused(as(people.admin, "delete from public.schedule_changes")));
});

test("files 09 and 10 are safe to run twice", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const file of ["09_live_board.sql", "10_scheduling_and_credits.sql"]) {
    await db.exec(await readFile(new URL(`../sql/${file}`, import.meta.url), "utf8"));
  }
});
