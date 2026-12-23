import test from "node:test";
import assert from "node:assert/strict";
import { addDays, blockers, countReasons, findClashes, forNewDate, isDate, mondayOf, needsDate, NOT_CHECKED, today, workDays } from "./schedule.ts";

const marcus = { id: "m", name: "Marcus" };
const tony = { id: "t", name: "Tony" };
const job = (id, more = {}) => ({ id, title: id, address: null, stage: "ordered", date: "2026-12-29", days: 1, people: [marcus], readiness: NOT_CHECKED, ...more });
const ready = { material: true, lift: "not_needed", liftFits: false, siteClear: true, note: "" };

test("a job is ready only when nothing is in the way", () => {
  assert.deepEqual(blockers(ready), []);
  assert.deepEqual(blockers({ ...ready, lift: "booked", liftFits: true }), []);
  assert.deepEqual(blockers({ ...ready, material: false }), ["Waiting on material"]);
  assert.deepEqual(blockers({ ...ready, siteClear: false }), ["Site not confirmed clear"]);
});

test("a booked lift that can't reach the spot still isn't ready", () => {
  assert.deepEqual(blockers({ ...ready, lift: "booked" }), ["Lift access not checked"]);
  assert.deepEqual(blockers({ ...ready, lift: "needed" }), ["Lift not booked", "Lift access not checked"]);
});

test("a job nobody has looked at isn't ready", () => assert.equal(blockers(NOT_CHECKED).length, 3));

test("a new date clears the lift booking and the site, but not the material", () => {
  const moved = forNewDate({ material: true, lift: "booked", liftFits: true, siteClear: true, note: "Gate code 12" });
  assert.deepEqual(moved, { material: true, lift: "needed", liftFits: true, siteClear: false, note: "Gate code 12" });
  assert.equal(forNewDate({ ...ready, lift: "not_needed" }).lift, "not_needed");
});

test("jobs longer than a day skip the weekend", () => {
  assert.deepEqual(workDays("2026-12-31", 3), ["2026-12-31", "2027-01-01", "2027-01-04"]);
  assert.deepEqual(workDays("2027-01-02", 2), ["2027-01-02", "2027-01-04"]); // a planned Saturday counts
});

test("adding days works across months and daylight saving", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-13", 2), "2027-03-15");
  assert.equal(addDays("2026-11-01", -1), "2026-10-31");
});

test("weeks start on Monday", () => {
  assert.equal(mondayOf("2026-12-23"), "2026-12-21");
  assert.equal(mondayOf("2026-12-21"), "2026-12-21");
  assert.equal(mondayOf("2026-12-27"), "2026-12-21"); // Sunday belongs to the week before
});

test("today is Charlotte's date, not the server's", () => {
  assert.equal(today(new Date("2026-12-24T03:00:00Z")), "2026-12-23");
});

test("impossible dates are refused", () => {
  assert.ok(isDate("2028-02-29"));
  for (const bad of ["2027-02-29", "2027-13-01", "12/29/2026", "", null, 5]) assert.equal(isDate(bad), false);
});

test("the same person on two jobs in one day is a clash on both", () => {
  const clashes = findClashes([job("a"), job("b", { people: [tony, marcus] })]);
  assert.deepEqual(clashes.get("a").map((c) => [c.person, c.other.id]), [["Marcus", "b"]]);
  assert.deepEqual(clashes.get("b").map((c) => [c.person, c.other.id]), [["Marcus", "a"]]);
});

test("a long job clashes on its later days too", () => {
  const clashes = findClashes([job("long", { days: 2 }), job("next day", { date: "2026-12-30" })]);
  assert.equal(clashes.get("long")[0].day, "2026-12-30");
});

test("different people, different days and finished jobs don't clash", () => {
  assert.equal(findClashes([job("a"), job("b", { people: [tony] })]).size, 0);
  assert.equal(findClashes([job("a"), job("b", { date: "2026-12-30" })]).size, 0);
  assert.equal(findClashes([job("a"), job("b", { stage: "installed" })]).size, 0);
});

test("only approved, unfinished jobs ask for a date", () => {
  assert.ok(needsDate(job("a", { date: null })));
  assert.ok(!needsDate(job("a", { date: null, stage: "quote_sent" })));
  assert.ok(!needsDate(job("a", { date: null, stage: "installed" })));
  assert.ok(!needsDate(job("a")));
});

test("the most common delay comes first", () => {
  assert.deepEqual(countReasons([{ reason: "lift" }, { reason: "rain" }, { reason: "rain" }]), [{ reason: "rain", count: 2 }, { reason: "lift", count: 1 }]);
});
