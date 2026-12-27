import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pagesFor,
  quote,
  totalFor,
  defaults,
} from "../packages/pricing/index.mjs";
const options = {
  range: "all",
  sides: "long",
  copies: 2,
  paper: "A4",
  ink: "bw",
  fit: true,
  orientation: "auto",
  nup: 1,
  collate: true,
};
test("duplex sheets are rounded per copy", () =>
  assert.deepEqual(quote(3, options, defaults), {
    pages: [1, 2, 3],
    sheets: 4,
    sides: 6,
    total: 1200,
  }));
test("paper surcharge is applied once per sheet", () => {
  const rates={...defaults,extraPerSheet:{A4:125}};
  assert.equal(quote(3,options,rates).total,1700);
  assert.throws(()=>quote(3,options,{...rates,extraPerSheet:{A4:-1}}));
});
test("ranges, odd and even", () => {
  assert.deepEqual(pagesFor(9, "1-3, 2, 7"), [1, 2, 3, 7]);
  assert.deepEqual(pagesFor(5, "odd"), [1, 3, 5]);
  assert.deepEqual(pagesFor(6, "even"), [2, 4, 6]);
  for (const bad of ["0", "2-1", "1,", "6", "-1", ""])
    assert.throws(() => pagesFor(5, bad));
});
test("two-up colour and minimum charge", () => {
  const line = quote(7, { ...options, nup: 2, ink: "colour" }, defaults);
  assert.equal(line.total, 7200);
  assert.equal(totalFor([line], { minimum: 7500 }), 7500);
});
test("unsupported options and invalid quantities", () => {
  for (const opt of [
    { copies: -1 },
    { copies: 1.2 },
    { paper: "A3" },
    { copies: 99 },
  ])
    assert.throws(() => quote(4, { ...options, ...opt }, defaults));
  assert.throws(() => quote(4, options, { ...defaults, duplex: false }));
});
