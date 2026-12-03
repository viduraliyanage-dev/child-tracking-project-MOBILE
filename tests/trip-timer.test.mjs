import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const timing = require("../src/trip-time.ts");

function compile(file, mocks, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInThisContext(`(function(exports,require,${Object.keys(globals).join(",")}){${source}\n})`)(exports, name => mocks[name] || require(name), ...Object.values(globals));
  return exports;
}

test("trip time formats hours, minutes and seconds without wrapping hours after a day", () => {
  for (const [seconds, expected] of [[0, "00:00:00"], [59, "00:00:59"], [60, "00:01:00"], [3723, "01:02:03"], [90061, "25:01:01"], [-3, "00:00:00"], [NaN, "00:00:00"]]) {
    assert.equal(timing.formatTripTime(seconds), expected);
  }
});

test("active timers derive elapsed time from the shared start timestamp, including after reopening", () => {
  const firstPhone = timing.tripTime({ active: true, startedAt: 1000000 });
  const reopenedPhone = timing.tripTime(JSON.parse(JSON.stringify(firstPhone)));
  assert.equal(timing.elapsedTripSeconds(firstPhone, 4723000), 3723);
  assert.equal(timing.elapsedTripSeconds(reopenedPhone, 4723000), 3723);
  assert.equal(timing.elapsedTripSeconds(firstPhone, 4723999), 3723);
});

test("stopped timers freeze at the shared stop time and a new start resets the duration", () => {
  const stopped = timing.tripTime({ active: false, startedAt: 1000, stoppedAt: 61000 });
  assert.equal(timing.elapsedTripSeconds(stopped, 61000), 60);
  assert.equal(timing.elapsedTripSeconds(stopped, 9999999), 60);
  const restarted = timing.tripTime({ active: true, startedAt: 200000 });
  assert.equal(timing.elapsedTripSeconds(restarted, 200000), 0);
  assert.equal(timing.elapsedTripSeconds(restarted, 201000), 1);
});

test("missing or invalid timestamps never produce a negative or invalid clock", () => {
  for (const value of [null, {}, { active: true, startedAt: "now" }, { startedAt: NaN }, { startedAt: -1 }, { active: false, startedAt: 1000 }]) {
    assert.equal(timing.elapsedTripSeconds(timing.tripTime(value), 10000), 0);
  }
  assert.equal(timing.elapsedTripSeconds({ active: true, startedAt: 20000 }, 10000), 0);
});

function text(node) {
  if (Array.isArray(node)) return node.map(text).join(" ");
  if (typeof node === "string") return node;
  return node && typeof node === "object" ? text(node.props?.children) : "";
}

test("the shared Driver and Parent timer updates each second only while a trip is active", () => {
  let now = 4000;
  const subscriptions = [];
  const { TripTimer } = compile("../src/trip-timer.tsx", {
    "@expo/vector-icons": { Ionicons: "icon" },
    "react-native": { View: "view", Text: "text", StyleSheet: { create: styles => styles } },
    "./theme": { C: {} }, "./trip-time": timing,
    "./use-current-time": { useCurrentTime: (interval, enabled) => { subscriptions.push({ interval, enabled }); return now; } },
  });
  assert.match(text(TripTimer({ trip: { active: true, startedAt: 1000 } })), /Trip time 00:00:03/);
  now = 5000;
  assert.match(text(TripTimer({ trip: { active: true, startedAt: 1000 } })), /00:00:04/);
  assert.match(text(TripTimer({ trip: { active: false, startedAt: 1000, stoppedAt: 4000 } })), /Trip finished 00:00:03/);
  assert.equal(TripTimer({}), null);
  assert.deepEqual(subscriptions, [
    { interval: 1000, enabled: true }, { interval: 1000, enabled: true },
    { interval: 1000, enabled: false }, { interval: 1000, enabled: false },
  ]);
});

test("the clock refreshes after the app resumes and unsubscribes when unmounted", () => {
  let now = 1000, state, effect, intervalCallback, appChanged, cleared = false, removed = false;
  const { useCurrentTime } = compile("../src/use-current-time.ts", {
    react: {
      useState: initial => { if (state === undefined) state = initial; return [state, value => { state = value; }]; },
      useEffect: callback => { effect = callback; },
    },
    "react-native": { AppState: { addEventListener: (_, callback) => { appChanged = callback; return { remove: () => { removed = true; } }; } } },
  }, {
    Date: class extends Date { static now() { return now; } },
    setInterval: (callback, delay) => { assert.equal(delay, 1000); intervalCallback = callback; return 1; },
    clearInterval: () => { cleared = true; },
  });
  assert.equal(useCurrentTime(1000), 1000);
  const cleanup = effect();
  now = 2000; intervalCallback();
  assert.equal(useCurrentTime(1000), 2000);
  now = 65000; appChanged("active");
  assert.equal(useCurrentTime(1000), 65000);
  cleanup();
  assert.equal(cleared, true);
  assert.equal(removed, true);
});

test("Parent tracking restores full trip timestamps and clears them immediately when switching drivers", () => {
  let state, effect;
  const listeners = new Map();
  const { useDriverTracking } = compile("../src/use-driver-tracking.ts", {
    react: {
      useState: () => [state, next => { state = typeof next === "function" ? next(state) : next; }],
      useEffect: callback => { effect = callback; },
    },
    "firebase/database": { ref: (_, path) => path, onValue: (path, callback, failed) => { listeners.set(path, { callback, failed }); return () => {}; } },
    "./firebase": { db: {} }, "./trip-time": timing,
    "./location-data": require("../src/location-data.ts"),
  });
  useDriverTracking("DRV-001");
  const cleanup = effect();
  const old = listeners.get("tripStatus/DRV-001");
  old.callback({ val: () => ({ active: true, startedAt: 1000 }) });
  assert.equal(useDriverTracking("DRV-001").trip.startedAt, 1000);
  assert.equal(useDriverTracking("DRV-002").trip, undefined);
  cleanup(); effect();
  old.callback({ val: () => ({ active: true, startedAt: 9999 }) });
  assert.equal(useDriverTracking("DRV-002").trip, undefined);
  listeners.get("tripStatus/DRV-002").callback({ val: () => ({ active: false, startedAt: 2000, stoppedAt: 12000 }) });
  const restored = useDriverTracking("DRV-002");
  assert.equal(restored.active, false);
  assert.equal(timing.elapsedTripSeconds(restored.trip, 99000), 10);
  listeners.get("tripStatus/DRV-002").failed();
  assert.equal(useDriverTracking("DRV-002").trip, undefined);
});
