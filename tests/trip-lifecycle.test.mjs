import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const policy = require("../src/route-save-policy.ts");
const locationData = require("../src/location-data.ts");
const timing = require("../src/trip-time.ts");
const point = (overrides = {}) => ({ lat: 6.9, lng: 79.8, updatedAt: 120000, driverId: "DRV-001", automatic: true, tripStartedAt: 1000, ...overrides });
const sessionKey = "little-routes-auto-route-session";

function compile(file, mocks, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const names = Object.keys(globals);
  vm.runInThisContext(`(function(exports,require,${names.join(",")}){${source}\n})`)(exports, name => mocks[name] || require(name), ...Object.values(globals));
  return exports;
}

function harness(options = {}) {
  let now = 121000, cleanupFailures = options.cleanupFailures || 0, driverReads = 0;
  const storage = new Map([[sessionKey, JSON.stringify({ driverId: "DRV-001", startedAt: 1000, lastSavedAt: 1000 })]]);
  const database = {
    tripStatus: { "DRV-001": { active: true, startedAt: 1000, lastAutoRoutePointAt: 120000, autoRouteIds: { "RT-001": true } } },
    liveLocations: { "DRV-001": { ...point(), speed: 20, sharing: true } },
    drivers: { driverKey: { id: "DRV-001", routeId: "RT-001" } },
    routeLocations: { "RT-001": { auto: point(), manual: point({ automatic: false }), other: point({ driverId: "DRV-002" }), futureTrip: point({ tripStartedAt: 2000 }) } },
    tripTracks: { "DRV-001": { trail: point() } },
    nurseryLocations: { "DRV-001": { ...point(), name: "Nursery" } },
    routePickupLocations: { "RT-001": { parent: point() } },
  };
  const events = [];
  const read = path => path.split("/").reduce((value, key) => value?.[key], database) ?? null;
  const write = (path, value) => {
    const keys = path.split("/");
    let target = database;
    for (const key of keys.slice(0, -1)) target = target[key] ||= {};
    if (value === null) delete target[keys.at(-1)]; else target[keys.at(-1)] = value;
  };
  const firebase = {
    ref: (_, path = "") => path,
    orderByChild: field => ({ field }), equalTo: value => ({ value }),
    query: (path, order, equal) => ({ path, field: order.field, value: equal.value }),
    get: async target => {
      if (typeof target === "object") {
        driverReads++;
        if (options.beforeDriverRead) await options.beforeDriverRead(driverReads);
        return { val: () => Object.fromEntries(Object.entries(read(target.path) || {}).filter(([, value]) => value[target.field] === target.value)) };
      }
      events.push(`read:${target}`);
      return { val: () => structuredClone(read(target)) };
    },
    set: async (path, value) => { events.push(`set:${path}`); write(path, value); },
    update: async (_, updates) => {
      const deleting = Object.entries(updates).some(([path, value]) => path.startsWith("routeLocations/") && value === null);
      if (deleting && cleanupFailures-- > 0) throw new Error("offline");
      // Model the existing database rule: stopped trips cannot create automatic points.
      for (const [path, value] of Object.entries(updates)) {
        if (path.startsWith("routeLocations/") && value?.automatic === true) {
          const status = database.tripStatus[value.driverId];
          if (!status?.active || status.startedAt !== value.tripStartedAt) throw new Error("permission denied");
        }
      }
      events.push(deleting ? "delete-auto-points" : updates["tripStatus/DRV-001/active"] === false ? "stop-trip" : "update");
      for (const [path, value] of Object.entries(updates)) write(path, value);
    },
  };
  const api = compile("../src/route-auto-save.ts", {
    "@react-native-async-storage/async-storage": { __esModule: true, default: {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => storage.set(key, value), removeItem: async key => storage.delete(key),
    } },
    "firebase/database": firebase, "./firebase": { db: {} },
    "./route-save-policy": policy, "./location-data": locationData,
  }, { Date: class extends Date { static now() { return now; } } });
  return { api, database, storage, events, setNow: value => { now = value; } };
}

test("Stop removes only this driver's completed automatic points and freezes the shared timer", async () => {
  const h = harness();
  const nursery = structuredClone(h.database.nurseryLocations);
  const pickups = structuredClone(h.database.routePickupLocations);
  await h.api.stopRouteTrip("DRV-001");
  assert.equal(h.database.tripStatus["DRV-001"].active, false);
  assert.equal(h.database.tripStatus["DRV-001"].stoppedAt, 121000);
  assert.equal(h.database.liveLocations["DRV-001"].sharing, false);
  assert.equal(h.database.routeLocations["RT-001"].auto, undefined);
  assert.deepEqual(Object.keys(h.database.routeLocations["RT-001"]).sort(), ["futureTrip", "manual", "other"]);
  assert.deepEqual(h.database.nurseryLocations, nursery);
  assert.deepEqual(h.database.routePickupLocations, pickups);
  assert.equal(h.storage.has(sessionKey), false);
  const trip = timing.tripTime(h.database.tripStatus["DRV-001"]);
  assert.equal(timing.elapsedTripSeconds(trip, 99999999), 120);
  assert.ok(h.events.indexOf("stop-trip") < h.events.indexOf("delete-auto-points"));
});

test("Stop clears automatic points on every route used during a trip, including older leftovers", async () => {
  const h = harness();
  h.database.tripStatus["DRV-001"].autoRouteIds["RT-OLD"] = true;
  h.database.routeLocations["RT-OLD"] = { old: point({ tripStartedAt: 500 }), manual: point({ automatic: false }) };
  await h.api.stopRouteTrip("DRV-001");
  assert.equal(h.database.routeLocations["RT-OLD"].old, undefined);
  assert.ok(h.database.routeLocations["RT-OLD"].manual);
});

test("Stop also cleans an existing trip recorded before route history tracking was added", async () => {
  const h = harness();
  delete h.database.tripStatus["DRV-001"].autoRouteIds;
  await h.api.stopRouteTrip("DRV-001");
  assert.equal(h.database.routeLocations["RT-001"].auto, undefined);
});

test("stopping before the first GPS sample does not create an invalid partial live location", async () => {
  const h = harness();
  delete h.database.liveLocations["DRV-001"];
  await h.api.stopRouteTrip("DRV-001");
  assert.equal(h.database.liveLocations["DRV-001"], undefined);
  assert.equal(h.database.tripStatus["DRV-001"].active, false);
});

test("a failed cleanup leaves the trip stopped and retries before starting the next trip", async () => {
  const h = harness({ cleanupFailures: 1 });
  await assert.rejects(h.api.stopRouteTrip("DRV-001"), /Trip stopped, but automatic route points could not be cleared/);
  assert.equal(h.database.tripStatus["DRV-001"].active, false);
  assert.ok(h.database.routeLocations["RT-001"].auto);
  h.setNow(130000);
  const startedAt = await h.api.startRouteTrip("DRV-001");
  assert.equal(startedAt, 130000);
  assert.equal(h.database.routeLocations["RT-001"].auto, undefined);
  assert.equal(h.database.tripStatus["DRV-001"].startedAt, 130000);
  assert.equal(h.database.tripStatus["DRV-001"].stoppedAt, undefined);
  assert.equal(h.database.tripStatus["DRV-001"].active, true);
  assert.equal(timing.elapsedTripSeconds(timing.tripTime(h.database.tripStatus["DRV-001"]), 130000), 0);
});

test("repeating Stop preserves the original finish time and is safe after points were deleted", async () => {
  const h = harness();
  await h.api.stopRouteTrip("DRV-001");
  h.setNow(200000);
  await h.api.stopRouteTrip("DRV-001");
  assert.equal(h.database.tripStatus["DRV-001"].stoppedAt, 121000);
});

test("an in-flight auto save cannot recreate a route point after Stop", async () => {
  let release, entered;
  const pending = new Promise(resolve => { release = resolve; });
  const reached = new Promise(resolve => { entered = resolve; });
  const h = harness({ beforeDriverRead: async count => { if (count === 1) { entered(); await pending; } } });
  const save = h.api.maybeSaveAutoRoutePoint("DRV-001", { timestamp: 121000, coords: { latitude: 6.95, longitude: 79.85 } });
  await reached;
  await h.api.stopRouteTrip("DRV-001");
  release(); await save;
  assert.deepEqual(Object.keys(h.database.routeLocations["RT-001"]).sort(), ["futureTrip", "manual", "other"]);
  assert.equal(h.database.tripStatus["DRV-001"].routeAutoSaveError, undefined);
});

test("an automatic save records its route for later cleanup and a new trip gets a fresh schedule", async () => {
  const h = harness();
  h.database.drivers.driverKey.routeId = "RT-NEW";
  await h.api.maybeSaveAutoRoutePoint("DRV-001", { timestamp: 121000, coords: { latitude: 6.95, longitude: 79.85 } });
  assert.equal(h.database.tripStatus["DRV-001"].autoRouteIds["RT-NEW"], true);
  assert.equal(Object.values(h.database.routeLocations["RT-NEW"])[0].automatic, true);
  await h.api.stopRouteTrip("DRV-001");
  assert.deepEqual(h.database.routeLocations["RT-NEW"], {});
  h.setNow(200000);
  await h.api.startRouteTrip("DRV-001");
  assert.deepEqual(JSON.parse(h.storage.get(sessionKey)), { driverId: "DRV-001", startedAt: 200000, lastSavedAt: 200000 });
  assert.equal(h.database.tripTracks["DRV-001"], undefined);
});

test("background trip stopping calls native GPS stop and the same shared cleanup path", async () => {
  const events = [];
  const api = compile("../src/background-location.ts", {
    "@react-native-async-storage/async-storage": { __esModule: true, default: { removeItem: async () => events.push("remove-driver") } },
    "expo-location": { hasStartedLocationUpdatesAsync: async () => true, stopLocationUpdatesAsync: async () => events.push("stop-native-gps") },
    "expo-task-manager": { isTaskDefined: () => true },
    "firebase/auth": {}, "firebase/database": {}, "./firebase": { auth: {}, db: {} },
    "./route-auto-save": { stopRouteTrip: async id => events.push(`cleanup:${id}`) },
  });
  await api.stopBackgroundTrip("DRV-001");
  assert.deepEqual(events, ["stop-native-gps", "remove-driver", "cleanup:DRV-001"]);
});
