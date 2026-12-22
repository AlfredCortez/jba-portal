import test from "node:test";
import assert from "node:assert/strict";
import { stageColor, stageIndex, stages } from "./stages.js";

test("first step is red and last step is green", () => {
  assert.equal(stageColor(0), "hsl(0 72% 42%)");
  assert.equal(stageColor(stages.length - 1), "hsl(120 72% 42%)");
});

test("colors move steadily from red toward green", () => {
  const hues = stages.map((_, i) => Number(stageColor(i).match(/hsl\((\d+)/)[1]));
  hues.slice(1).forEach((hue, i) => assert.ok(hue > hues[i]));
});

test("stageIndex finds steps by id", () => {
  assert.equal(stageIndex("quote_sent"), 0);
  assert.equal(stageIndex("paid_in_full"), 7);
  assert.equal(stageIndex("nonsense"), -1);
});
