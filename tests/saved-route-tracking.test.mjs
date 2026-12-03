import assert from "node:assert/strict";
import test from "node:test";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { busLocation, latestDriverLocation, savedRoutePoints } = require("../src/location-data.ts");
const saved = (overrides = {}) => ({ lat: 6.9271, lng: 79.8612, updatedAt: 60000, driverId: "DRV-001", ...overrides });

test("route snapshots keep valid locations in save order and discard malformed GPS", () => {
  const points = savedRoutePoints({
    second: saved({ updatedAt: 120000 }), first: saved(),
    invalid: saved({ lat: 91 }), noTime: { lat: 6.9, lng: 79.8 }, missing: null,
  });
  assert.deepEqual(points.map(point => point.updatedAt), [60000, 120000]);
  assert.deepEqual(savedRoutePoints(null), []);
  assert.deepEqual(savedRoutePoints("invalid"), []);
});

test("automatic and manual saved points update the bus even without a live GPS record", () => {
  const first = latestDriverLocation(undefined, savedRoutePoints({ auto: saved() }), "DRV-001");
  assert.equal(first.lat, 6.9271);
  assert.equal(first.sharing, false);
  const next = latestDriverLocation(first, savedRoutePoints({
    auto: saved(), manual: saved({ lat: 6.94, lng: 79.87, updatedAt: 120000 }),
  }), "DRV-001");
  assert.equal(next.lat, 6.94);
  assert.equal(next.updatedAt, 120000);
  assert.equal(latestDriverLocation(next, [saved()], "DRV-001"), next);
});

test("the newest driver position wins and live GPS resumes as soon as it is newer", () => {
  const live = busLocation(saved({ updatedAt: 63000, sharing: true, speed: 25 }));
  assert.equal(latestDriverLocation(live, [saved()], "DRV-001"), live);
  assert.equal(latestDriverLocation(live, [saved({ updatedAt: 63000 })], "DRV-001"), live);
  const savedPosition = latestDriverLocation(live, [saved({ lat: 6.94, updatedAt: 120000 })], "DRV-001");
  assert.equal(savedPosition.lat, 6.94);
  assert.equal(savedPosition.sharing, false);
  const resumed = busLocation(saved({ lat: 6.95, updatedAt: 123000, sharing: true }));
  assert.equal(latestDriverLocation(resumed, [saved({ updatedAt: 120000 })], "DRV-001"), resumed);
});

test("another driver's saved points and admin route pins never become this driver's bus", () => {
  const points = savedRoutePoints({
    assigned: saved(), other: saved({ driverId: "DRV-002", lat: 7, updatedAt: 120000 }),
    admin: saved({ driverId: undefined, lat: 8, updatedAt: 180000 }),
  });
  assert.equal(latestDriverLocation(undefined, points, "DRV-001").lat, 6.9271);
  assert.equal(latestDriverLocation(undefined, points, "DRV-002").lat, 7);
  assert.equal(latestDriverLocation(undefined, points, "DRV-003"), undefined);
  assert.equal(latestDriverLocation(undefined, points), undefined);
});

