import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { normalizeChatText, chatMessages } = require("../src/chat-data.ts");
const { isCoordinate, isSavedLocation, recentLocation, busLocation } = require("../src/location-data.ts");
const { emergencyAlerts } = require("../src/emergency-data.ts");
const message = overrides => ({ text: "Please pick up Asha", studentId: "STU-001", studentName: "Asha", parentUid: "parent-1", parentName: "Parent", senderUid: "parent-1", senderRole: "parent", createdAt: 1000, ...overrides });
const point = { lat: 6.9271, lng: 79.8612, updatedAt: 1000000 };

test("chat trims surrounding whitespace and rejects blank or oversized messages", () => {
  assert.equal(normalizeChatText("  Please wait\nfor my child.  "), "Please wait\nfor my child.");
  assert.throws(() => normalizeChatText(" \n "), /Enter a message/);
  assert.equal(normalizeChatText("a".repeat(2000)).length, 2000);
  assert.throws(() => normalizeChatText("a".repeat(2001)), /2,000/);
});

test("chat keeps student identity and uses database message keys in chronological order", () => {
  const result = chatMessages({ later: message({ createdAt: 2000, senderRole: "driver" }), first: message({ id: "forged" }) });
  assert.deepEqual(result.map(item => item.id), ["first", "later"]);
  assert.equal(result[0].studentId, "STU-001");
  assert.equal(result[0].studentName, "Asha");
  assert.equal(result[1].senderRole, "driver");
});

test("malformed chat records cannot become visible messages", () => {
  assert.deepEqual(chatMessages(null), []);
  assert.deepEqual(chatMessages([message()]), []);
  const records = { null: null, badTime: message({ createdAt: NaN }), noId: message({ studentId: undefined }), role: message({ senderRole: "admin" }), blank: message({ text: " " }), valid: message() };
  assert.deepEqual(chatMessages(records).map(item => item.id), ["valid"]);
});

test("GPS validation rejects invalid coordinates and timestamps but accepts zero coordinates", () => {
  assert.equal(isCoordinate({ lat: 0, lng: 0 }), true);
  assert.equal(isSavedLocation(point), true);
  for (const invalid of [null, { ...point, lat: 91 }, { ...point, lng: -181 }, { ...point, lat: "6.9" }, { ...point, lat: Infinity }, { ...point, updatedAt: NaN }, { ...point, updatedAt: -1 }]) assert.equal(isSavedLocation(invalid), false);
});

test("emergencies may reuse only a recent location, never a stale or future bus position", () => {
  assert.deepEqual(recentLocation(point, point.updatedAt + 120000), point);
  assert.equal(recentLocation(point, point.updatedAt + 120001), undefined);
  assert.equal(recentLocation({ ...point, updatedAt: point.updatedAt + 30001 }, point.updatedAt), undefined);
});

test("bus tracking keeps newer GPS fixes and accepts stop updates at the same timestamp", () => {
  const current = busLocation({ ...point, speed: 20, sharing: true });
  assert.equal(busLocation({ ...point, lat: 6.8, updatedAt: point.updatedAt - 1 }, current), current);
  const stopped = busLocation({ ...current, sharing: false }, current);
  assert.equal(stopped.sharing, false);
  assert.equal(stopped.updatedAt, current.updatedAt);
  const moved = busLocation({ ...point, lat: 6.95, updatedAt: point.updatedAt + 3000 }, current);
  assert.equal(moved.lat, 6.95);
});

test("invalid bus positions never reach map animations and deleted positions clear the bus", () => {
  const current = busLocation({ ...point, speed: 20, sharing: true });
  for (const invalid of [{ ...point, lat: NaN }, { ...point, lng: 181 }, { ...point, updatedAt: "now" }]) {
    assert.equal(busLocation(invalid, current), current);
    assert.equal(busLocation(invalid), undefined);
  }
  assert.equal(busLocation(null, current), undefined);
  assert.deepEqual(busLocation({ lat: 0, lng: 0, updatedAt: 0, speed: Infinity, heading: NaN }), {
    lat: 0, lng: 0, updatedAt: 0, speed: 0, heading: 0, sharing: false,
  });
});

test("emergency parsing preserves captured GPS and trusts the route and key from the database path", () => {
  const result = emergencyAlerts({ alertKey: { id: "forged", routeId: "wrong", driverId: "DRV-001", message: "Bus breakdown", createdAt: 2000, location: point }, old: { driverId: "DRV-001", message: "Legacy alert", createdAt: 1000 } }, "ROUTE-1");
  assert.equal(result[0].id, "alertKey");
  assert.equal(result[0].routeId, "ROUTE-1");
  assert.deepEqual(result[0].location, point);
  assert.equal(result[1].location, undefined);
});

test("bad emergency GPS is omitted while its message remains available", () => {
  const result = emergencyAlerts({ bad: { driverId: "DRV-1", message: "Help", createdAt: 1000, location: { ...point, lng: 999 } }, malformed: { message: "Unknown driver", createdAt: 1000 }, invalidTime: { driverId: "DRV-1", message: "Help", createdAt: Infinity } }, "R-1");
  assert.equal(result.length, 1);
  assert.equal(result[0].message, "Help");
  assert.equal(result[0].location, undefined);
});
