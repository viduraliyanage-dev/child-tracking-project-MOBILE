import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { activeStudents, assignedStudents, matchStudentPass } = require("../src/boarding-match.ts");

const student = (overrides = {}) => ({
  id: "STU-001", name: "Asha", age: 4, className: "Nursery",
  parentName: "Parent", parentEmail: "parent@example.com",
  driverId: "DRV-001", accessStatus: "active", status: "waiting", ...overrides,
});

test("a parent QR matches the student ID and preserves the actual Firebase key", () => {
  const result = matchStudentPass({ "-firebasePushKey": student() }, "DRV-001", "STU-001");
  assert.equal(result.firebaseKey, "-firebasePushKey");
  assert.equal(result.id, "STU-001");
});

test("all active assigned children are eligible, including already boarded children", () => {
  const records = {
    one: student(), two: student({ id: "STU-002", status: "boarded" }),
    revoked: student({ accessStatus: "revoked" }),
    pending: student({ accessStatus: "pending" }),
    otherDriver: student({ driverId: "DRV-002" }),
    notActivated: student({ accessStatus: undefined }),
  };
  assert.deepEqual(activeStudents(assignedStudents(records), "DRV-001").map(child => child.firebaseKey), ["one", "two"]);
  assert.equal(matchStudentPass(records, "DRV-001", "STU-002").status, "boarded");
});

test("unknown IDs, database keys, URLs and JSON cannot mark a child boarded", () => {
  const records = { databaseKey: student() };
  for (const code of ["STU-999", "databaseKey", "https://example.com/STU-001", '{"id":"STU-001"}', " STU-001", "STU-001 "]) {
    assert.throws(() => matchStudentPass(records, "DRV-001", code), /No active child/);
  }
});

test("revoked and unassigned student passes are rejected", () => {
  assert.throws(() => matchStudentPass({ child: student({ accessStatus: "revoked" }) }, "DRV-001", "STU-001"), /No active child/);
  assert.throws(() => matchStudentPass({ child: student({ driverId: "DRV-002" }) }, "DRV-001", "STU-001"), /No active child/);
  assert.throws(() => matchStudentPass(null, "DRV-001", "STU-001"), /No active child/);
});

test("duplicate eligible student IDs are rejected rather than boarding the wrong child", () => {
  assert.throws(() => matchStudentPass({ a: student(), b: student({ name: "Another child" }) }, "DRV-001", "STU-001"), /duplicated/);
});

test("empty and oversized payloads are rejected", () => {
  for (const code of ["", "   ", "X".repeat(513)]) assert.throws(() => matchStudentPass({}, "DRV-001", code), /Invalid student QR/);
});

test("absent children disappear from available children and cannot board by QR", () => {
  const records = { absent: student({ absentUntil: Date.now() + 600000 }), present: student({ id: "STU-002" }) };
  assert.deepEqual(activeStudents(assignedStudents(records), "DRV-001").map(child => child.id), ["STU-002"]);
  assert.throws(() => matchStudentPass(records, "DRV-001", "STU-001"), /absent/);
});

test("marking present or reaching the next school day makes a child available again", () => {
  for (const absentUntil of [0, Date.now() - 1]) {
    const records = { child: student({ absentUntil }) };
    assert.equal(activeStudents(assignedStudents(records), "DRV-001").length, 1);
    assert.equal(matchStudentPass(records, "DRV-001", "STU-001").id, "STU-001");
  }
});
