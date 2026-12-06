import assert from "node:assert/strict";
import { test } from "node:test";
import { centsToString, convertCents, fmtAmount, fmtRate, parseCents } from "../src/money";

test("kupno 100 EUR po ask 4.4505 = 445.05 PLN", () => {
  assert.equal(centsToString(convertCents(parseCents("100")!, "4.450500")), "445.05");
});
test("zaokraglenie half-up: 0.50 x 5.35 = 2.68 (float dalby 2.67)", () => {
  assert.equal(centsToString(convertCents(parseCents("0.50")!, "5.350000")), "2.68");
});
test("kurs 6-cyfrowy JPY: 1000 x 0.025183 = 25.18", () => {
  assert.equal(centsToString(convertCents(parseCents("1000")!, "0.025183")), "25.18");
});
test("parseCents odrzuca bledne wejscia i akceptuje przecinek", () => {
  for (const bad of ["", "abc", "1.234", "-1", "1e3", "1,2,3"]) assert.equal(parseCents(bad), null);
  assert.equal(parseCents("12,5"), 1250n);
  assert.equal(centsToString(5n), "0.05");
});
test("formatowanie", () => {
  assert.equal(fmtAmount("1234567.80", "pl"), "1 234 567,80");
  assert.equal(fmtAmount("1234567.80", "en"), "1,234,567.80");
  assert.equal(fmtRate("4.450500"), "4,4505");
  assert.equal(fmtRate("0.024685"), "0,024685");
  assert.equal(fmtRate("4.000000", "en"), "4.0000");
});
