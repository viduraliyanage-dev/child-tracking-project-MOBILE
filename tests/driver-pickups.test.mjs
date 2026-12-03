import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { assignedStudents } = require("../src/boarding-match.ts");
const { pickupLocations, waitingPickupLocations } = require("../src/driver-pickups.ts");
const point = { lat: 6.9271, lng: 79.8612, updatedAt: 1000, parentName: "Parent", studentIds: ["STU-001"] };
const child = (overrides = {}) => ({
  id: "STU-001", name: "Asha", age: 4, className: "Nursery", parentName: "Parent", parentEmail: "parent@example.com",
  parentUid: "parent-uid", routeId: "RT-001", driverId: "DRV-001", accessStatus: "active", status: "waiting", ...overrides,
});
const pickups = pickupLocations({ "parent-uid": point }, "RT-001");
const waiting = (records, locations = pickups) => waitingPickupLocations(locations, assignedStudents(records), "DRV-001", 10000);

test("pickup parsing preserves the parent and route from the path and rejects invalid GPS", () => {
  const parsed = pickupLocations({
    "parent-uid": { ...point, parentUid: "forged", routeId: "wrong-route" },
    invalid: { ...point, lat: 91 }, noTime: { lat: 6.9, lng: 79.8 }, missing: null,
  }, "RT-001");
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].parentUid, "parent-uid");
  assert.equal(parsed[0].routeId, "RT-001");
  assert.deepEqual(pickupLocations(null, "RT-001"), []);
});

test("boarding hides the pickup immediately and marking waiting restores it without changing the saved location", () => {
  const before = waiting({ first: child() });
  assert.deepEqual(before[0].studentNames, ["Asha"]);
  assert.deepEqual(waiting({ first: child({ status: "boarded" }) }), []);
  const restored = waiting({ first: child({ status: "waiting" }) });
  assert.equal(restored[0].lat, point.lat);
  assert.equal(restored[0].lng, point.lng);
  assert.equal(restored[0].updatedAt, point.updatedAt);
  assert.deepEqual(pickups[0].studentIds, ["STU-001"]);
});

test("a shared pickup shows only waiting names and disappears when the last sibling boards", () => {
  const second = child({ id: "STU-002", name: "Nimal" });
  const before = waiting({ first: child(), second });
  assert.deepEqual(before[0].studentNames, ["Asha", "Nimal"]);
  const afterFirst = waiting({ first: child({ status: "boarded" }), second });
  assert.deepEqual(afterFirst[0].studentIds, ["STU-002"]);
  assert.deepEqual(afterFirst[0].studentNames, ["Nimal"]);
  assert.deepEqual(waiting({ first: child({ status: "boarded" }), second: { ...second, status: "boarded" } }), []);
});

test("absent, revoked, pending, other-driver and other-route students do not keep a pickup visible", () => {
  const records = {
    boarded: child({ status: "boarded" }), absent: child({ id: "STU-002", absentUntil: 20000 }),
    revoked: child({ id: "STU-003", accessStatus: "revoked" }), pending: child({ id: "STU-004", accessStatus: "pending" }),
    otherDriver: child({ id: "STU-005", driverId: "DRV-002" }), otherRoute: child({ id: "STU-006", routeId: "RT-002" }),
  };
  assert.deepEqual(waiting(records), []);
  assert.deepEqual(waitingPickupLocations(pickups, assignedStudents({ first: child() }), "", 10000), []);
});

test("current parent links support old pickup records and siblings added after the pickup was saved", () => {
  const legacy = pickupLocations({ "parent-uid": { ...point, studentIds: undefined } }, "RT-001");
  const records = { first: child(), second: child({ id: "STU-002", name: "Nimal" }) };
  assert.deepEqual(waiting(records, legacy)[0].studentNames, ["Asha", "Nimal"]);
  assert.deepEqual(waiting(records)[0].studentIds, ["STU-001", "STU-002"]);
  assert.deepEqual(waiting({ first: child({ status: "boarded" }) }, legacy), []);
});

test("stale student IDs cannot associate a child with another parent's pickup", () => {
  const other = pickupLocations({ "other-parent": { ...point, studentIds: ["STU-001"] } }, "RT-001");
  assert.deepEqual(waiting({ first: child() }, other), []);
});

test("legacy children without a parent UID use explicit student IDs and still disappear after boarding", () => {
  assert.deepEqual(waiting({ first: child({ parentUid: undefined }) })[0].studentNames, ["Asha"]);
  assert.deepEqual(waiting({ first: child({ parentUid: undefined, status: "boarded" }) }), []);
  assert.deepEqual(waiting({ first: child({ parentUid: undefined, id: "STU-OTHER" }) }), []);
});

test("co-located parents remain separate stops and unnamed children use their student ID", () => {
  const locations = pickupLocations({ "parent-uid": point, "other-parent": point }, "RT-001");
  const result = waiting({ first: child(), second: child({ id: "STU-002", name: "", parentUid: "other-parent" }) }, locations);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(pickup => pickup.parentUid), ["parent-uid", "other-parent"]);
  assert.deepEqual(result[1].studentNames, ["STU-002"]);
});

