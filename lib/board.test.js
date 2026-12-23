import test from "node:test";
import assert from "node:assert/strict";
import { buildColumns, describeMove, isStage, whyNot, withMove } from "./board.ts";

const job = (id, more = {}) => ({ id, title: id, address: null, stage: "ordered", scheduledFor: null, lead: null, dueCents: 0, ...more });

test("every step gets a column, even with no jobs", () => {
  const columns = buildColumns([]);
  assert.equal(columns.length, 8);
  assert.ok(columns.every((column) => column.jobs.length === 0));
});

test("each job lands in exactly one column", () => {
  const columns = buildColumns([job("a"), job("b", { stage: "installed" })]);
  assert.deepEqual(columns.filter((c) => c.jobs.length).map((c) => [c.id, c.jobs[0].id]), [["ordered", "a"], ["installed", "b"]]);
});

test("soonest install first, jobs with no date last", () => {
  const jobs = [job("no date"), job("later", { scheduledFor: "2027-02-01" }), job("sooner", { scheduledFor: "2027-01-05" })];
  const ordered = buildColumns(jobs).find((c) => c.id === "ordered");
  assert.deepEqual(ordered.jobs.map((j) => j.id), ["sooner", "later", "no date"]);
});

test("moving a job doesn't change the original list", () => {
  const before = [job("a"), job("b")];
  const after = withMove(before, "a", "installed");
  assert.equal(before[0].stage, "ordered");
  assert.equal(after[0].stage, "installed");
  assert.equal(after[1], before[1]);
});

test("a job with money owed can't move to Paid in full", () => {
  assert.match(whyNot(job("a", { dueCents: 1 }), "paid_in_full"), /\$0\.01 is still owed/);
  assert.equal(whyNot(job("a", { dueCents: 125000 }), "ordered"), null);
  assert.equal(whyNot(job("a"), "paid_in_full"), null);
});

test("finishing a job reminds you if you owe the customer", () => {
  assert.equal(whyNot(job("a", { dueCents: -5000 }), "paid_in_full"), null);
  assert.match(describeMove(job("a", { dueCents: -5000 }), "paid_in_full"), /You still owe them \$50\.00/);
});

test("only the 8 real steps are accepted", () => {
  assert.ok(isStage("ordered"));
  for (const bad of ["nonsense", "", null, undefined, {}, 3]) assert.equal(isStage(bad), false);
});
