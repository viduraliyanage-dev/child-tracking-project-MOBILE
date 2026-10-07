import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url);
const { endOfSchoolDay, isStudentAbsent } = require("../src/attendance.ts");

test("absence expires at midnight in Sri Lanka, regardless of the phone timezone", () => {
  assert.equal(endOfSchoolDay(Date.parse("2026-10-07T03:00:00Z")), Date.parse("2026-10-07T18:30:00Z"));
  assert.equal(endOfSchoolDay(Date.parse("2026-10-07T18:29:59Z")), Date.parse("2026-10-07T18:30:00Z"));
  assert.equal(endOfSchoolDay(Date.parse("2026-10-07T18:30:00Z")), Date.parse("2026-10-08T18:30:00Z"));
});

test("absence lasts only until its expiry and explicit present clears it", () => {
  const midnight = Date.parse("2026-10-07T18:30:00Z");
  assert.equal(isStudentAbsent({ absentUntil: midnight }, midnight - 1), true);
  assert.equal(isStudentAbsent({ absentUntil: midnight }, midnight), false);
  assert.equal(isStudentAbsent({ absentUntil: 0 }, midnight - 1), false);
  assert.equal(isStudentAbsent({}, midnight - 1), false);
});
