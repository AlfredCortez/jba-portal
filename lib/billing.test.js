import test from "node:test";
import assert from "node:assert/strict";
import { balance, centsFrom, openCredit } from "./billing.ts";

const bill = (amount_cents, status = "sent") => ({ amount_cents, status });

test("credits come off the balance; drafts, paid and void don't count", () => {
  const bills = [bill(437500), bill(-25000), bill(99900, "draft"), bill(50000, "paid"), bill(-1000, "void")];
  assert.equal(balance(bills), 412500);
  assert.equal(openCredit(bills), -25000);
});

test("typed amounts turn into cents", () => {
  assert.equal(centsFrom("$1,250.50"), 125050);
  assert.equal(centsFrom("-250"), -25000);
  assert.equal(centsFrom("−19.99"), -1999); // the long minus sign some keyboards type
  assert.equal(centsFrom("0.1"), 10);
  assert.equal(centsFrom("1.15"), 115);
  assert.ok(Object.is(centsFrom("-0"), 0));
});

test("anything that isn't an amount is refused", () => {
  for (const bad of ["", "abc", "--5", "1.234", "5-", "1e9", "."]) assert.equal(centsFrom(bad), null, bad);
});
