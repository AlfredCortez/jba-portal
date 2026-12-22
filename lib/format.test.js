import test from "node:test";
import assert from "node:assert/strict";
import { isId, money } from "./format.js";

test("money turns cents into dollars", () => {
  assert.equal(money(125000), "$1,250.00");
  assert.equal(money(5), "$0.05");
});

test("isId only accepts real ids", () => {
  assert.ok(isId("de000000-0000-0000-0000-000000000001"));
  assert.ok(!isId("1"));
  assert.ok(!isId("de000000-0000-0000-0000-000000000001; drop table jobs"));
});
