import test from "node:test";
import assert from "node:assert/strict";
import { count, greeting, isId, money } from "./format.js";

test("money turns cents into dollars", () => {
  assert.equal(money(125000), "$1,250.00");
  assert.equal(money(5), "$0.05");
});

test("isId only accepts real ids", () => {
  assert.ok(isId("de000000-0000-0000-0000-000000000001"));
  assert.ok(!isId("1"));
  assert.ok(!isId("de000000-0000-0000-0000-000000000001; drop table jobs"));
});

test("greeting uses Charlotte time, not the server's", () => {
  // 14:00 UTC is 9 AM in Charlotte in winter.
  assert.equal(greeting(new Date("2026-12-22T14:00:00Z")), "Good morning");
  assert.equal(greeting(new Date("2026-12-22T19:00:00Z")), "Good afternoon");
  assert.equal(greeting(new Date("2026-12-22T23:30:00Z")), "Good evening");
  // 3 AM UTC is still the evening before in Charlotte.
  assert.equal(greeting(new Date("2026-12-23T03:00:00Z")), "Good evening");
});

test("count picks the right word", () => {
  assert.equal(count(1, "invoice"), "1 invoice");
  assert.equal(count(2, "invoice"), "2 invoices");
});
