import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
const require = createRequire(import.meta.url);
const { autoRoutePointKey, ROUTE_SAVE_INTERVAL } = require("../src/route-save-policy.ts");
const startedAt = 1000000;
const session = { driverId: "DRV-001", startedAt, lastSavedAt: startedAt };

test("the first automatic route point becomes due after one minute", () => {
  assert.equal(autoRoutePointKey(session, startedAt + 59999), undefined);
  assert.equal(autoRoutePointKey(session, startedAt + 60000), `auto_DRV-001_${startedAt}_1`);
});

test("saved points throttle subsequent GPS updates for another minute", () => {
  const saved = { ...session, lastSavedAt: startedAt + ROUTE_SAVE_INTERVAL };
  assert.equal(autoRoutePointKey(saved, saved.lastSavedAt + 3000), undefined);
  assert.equal(autoRoutePointKey(saved, saved.lastSavedAt + 59999), undefined);
  assert.equal(autoRoutePointKey(saved, saved.lastSavedAt + 60000), `auto_DRV-001_${startedAt}_2`);
});

test("retrying in the same interval reuses the point key and a delayed fix does not invent past points", () => {
  assert.equal(autoRoutePointKey(session, startedAt + ROUTE_SAVE_INTERVAL + 3000), autoRoutePointKey(session, startedAt + ROUTE_SAVE_INTERVAL + 6000));
  assert.equal(autoRoutePointKey(session, startedAt + 3 * ROUTE_SAVE_INTERVAL), `auto_DRV-001_${startedAt}_3`);
});

test("a new trip gets its own point key and starts a new one-minute interval", () => {
  const next = { ...session, startedAt: startedAt + 86400000, lastSavedAt: startedAt + 86400000 };
  assert.equal(autoRoutePointKey(next, next.startedAt + 3000), undefined);
  assert.notEqual(autoRoutePointKey(next, next.startedAt + ROUTE_SAVE_INTERVAL), autoRoutePointKey(session, session.startedAt + ROUTE_SAVE_INTERVAL));
});
