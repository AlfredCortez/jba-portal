import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

// Real accounts, next to the 6 demo ones. The rules treat the two differently.
export const people = {
  admin: "admin@jba.test",
  crew: "crew@jba.test",
  customer: "customer@jba.test",
  stranger: "stranger@jba.test",
  demoAdmin: "admin.demo@example.com",
  demoLead: "lead.demo@example.com",
  demoCrew: "crew.demo@example.com",
  demoManager: "pm.demo@example.com",
  demoOwner: "owner.demo@example.com",
  demoContractor: "gc.demo@example.com",
};

export const demoJob = (n) => `de000000-0000-0000-0000-${String(n).padStart(12, "0")}`;

// Builds a fresh database in memory by running the same SQL files, in the same
// order, that set up the real one.
export async function openDatabase() {
  const db = new PGlite();
  await db.exec(await read("./fake-supabase.sql"));

  const files = (await readdir(new URL("../sql/", import.meta.url))).filter((f) => f.endsWith(".sql")).sort();
  for (const file of files) {
    // The demo data needs the logins to exist, and logins need file 01.
    if (file.startsWith("05")) {
      for (const email of Object.values(people)) {
        await db.query("insert into auth.users (email) values ($1)", [email]);
      }
    }
    try {
      await db.exec(await read(`../sql/${file}`));
    } catch (error) {
      throw new Error(`sql/${file} failed: ${error.message}`);
    }
  }

  // Run the demo data again now that every table exists, like resetting the real demo.
  await db.exec(await read("../sql/05_demo_data.sql"));

  const { rows } = await db.query("select id, email from auth.users");
  const idOf = Object.fromEntries(rows.map((row) => [row.email, row.id]));

  // Real crew and real customer both go on job 7. The stranger is on nothing.
  await db.query("update public.profiles set role = 'admin' where id = $1", [idOf[people.admin]]);
  await db.query("update public.profiles set role = 'employee' where id = $1", [idOf[people.crew]]);
  await db.query("insert into public.job_crew (job_id, employee_id) values ($1, $2)", [demoJob(7), idOf[people.crew]]);
  await db.query("insert into public.job_contacts (job_id, customer_id) values ($1, $2)", [demoJob(7), idOf[people.customer]]);

  // Runs one query as a person, the way the website would, then undoes it so
  // tests can't affect each other. Leave "email" out for a logged-out visitor.
  // "thenRead" is an optional second query, to see what the first one changed.
  async function as(email, sql, values = [], thenRead) {
    return tryOut(async (tx) => {
      const claims = email ? { sub: idOf[email], email } : {};
      await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
      await tx.exec(`set local role ${email ? "authenticated" : "anon"}`);
      const result = await tx.query(sql, values);
      return thenRead ? tx.query(thenRead, values) : result;
    });
  }

  // Runs several steps with full access, then undoes them.
  async function tryOut(steps) {
    let result;
    await db.transaction(async (tx) => {
      result = await steps(tx);
      await tx.rollback();
    });
    return result;
  }

  return { db, as, idOf, tryOut };
}
