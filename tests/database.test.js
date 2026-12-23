import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { demoJob, openDatabase, people } from "./database.js";

let db, as, idOf;
before(async () => ({ db, as, idOf } = await openDatabase()));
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
    const { rows } = await db.query("select tablename from pg_publication_tables where pubname = 'supabase_realtime'");
    assert.deepEqual(rows, [{ tablename: "jobs" }]);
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
