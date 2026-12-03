import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const locationData = require("../src/location-data.ts");
const selected = { lat: 7.1, lng: 80.2 };
const tick = () => new Promise(resolve => setImmediate(resolve));
const native = {
  View: "view", Text: "text", Pressable: "button", Modal: "modal", ActivityIndicator: "spinner",
  StyleSheet: { create: value => value, absoluteFill: {} },
};

function harness(file, name, props, overrides = {}) {
  const slots = [];
  let cursor = 0;
  const memo = (factory, dependencies) => {
    const index = cursor++;
    const previous = slots[index];
    if (!previous || dependencies.some((dependency, i) => dependency !== previous.dependencies[i])) {
      slots[index] = { value: factory(), dependencies };
    }
    return slots[index].value;
  };
  const mocks = {
    react: {
      useState: initial => {
        const index = cursor++;
        if (!(index in slots)) slots[index] = typeof initial === "function" ? initial() : initial;
        return [slots[index], value => { slots[index] = typeof value === "function" ? value(slots[index]) : value; }];
      },
      useRef: initial => {
        const index = cursor++;
        if (!(index in slots)) slots[index] = { current: initial };
        return slots[index];
      },
      useMemo: memo, useCallback: (callback, dependencies) => memo(() => callback, dependencies),
    },
    "react-native": native,
    "@expo/vector-icons": { Ionicons: "icon" },
    "./open-street-map": { OpenStreetMap: "map" },
    "react-native-safe-area-context": { SafeAreaView: "safe" },
    "./theme": { C: {}, s: {} },
    "./location-data": locationData,
    "./location-picker": { LocationPicker: "picker" },
    "./firebase": { db: {} },
    ...overrides,
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(new URL(file, import.meta.url), "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInThisContext(`(function(exports,require){${source}\n})`)(exports, key => mocks[key] ?? require(key));
  return {
    render: (nextProps = props) => { cursor = 0; return exports[name](nextProps); },
  };
}

function nodes(node) {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== "object") return [];
  return [node, ...nodes(node.props?.children)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join("");
  if (typeof node === "string") return node;
  return node && typeof node === "object" ? text(node.props?.children) : "";
}
const find = (tree, type) => nodes(tree).find(node => node.type === type);
const button = (tree, label) => nodes(tree).find(node => node.type === "button" && text(node) === label);

test("map taps and pin drags update the draft; only Save persists the chosen coordinates", async () => {
  const writes = [];
  let closed = 0;
  const h = harness("../src/location-picker.tsx", "LocationPicker", {
    title: "Pickup", onSave: async point => writes.push(point), onClose: () => closed++,
  });
  let tree = h.render();
  assert.equal(button(tree, "Save this location").props.disabled, true);
  find(tree, "map").props.onPress({ latitude: 7, longitude: 80 });
  tree = h.render();
  assert.deepEqual(find(tree, "map").props.markers[0].coordinate, { latitude: 7, longitude: 80 });
  find(tree, "map").props.onMarkerDragEnd("selected", { latitude: 7.1, longitude: 80.2 });
  tree = h.render();
  assert.deepEqual(writes, []);
  await button(tree, "Save this location").props.onPress();
  assert.deepEqual(writes, [selected]);
  assert.equal(closed, 1);
});

test("cancel and Android back discard a draft without saving", () => {
  let closed = 0, saves = 0;
  const h = harness("../src/location-picker.tsx", "LocationPicker", {
    title: "Nursery", initialLocation: selected, onSave: async () => saves++, onClose: () => closed++,
  });
  const tree = h.render();
  button(tree, "Cancel").props.onPress();
  tree.props.onRequestClose();
  assert.equal(saves, 0);
  assert.equal(closed, 2);
});

test("failed map saves keep the selected pin open and can be retried", async () => {
  let attempts = 0, closed = 0;
  const h = harness("../src/location-picker.tsx", "LocationPicker", {
    title: "Nursery", initialLocation: selected,
    onSave: async () => { if (++attempts === 1) throw new Error("Connection lost"); },
    onClose: () => closed++,
  });
  await button(h.render(), "Save this location").props.onPress();
  assert.equal(closed, 0);
  assert.match(text(h.render()), /Connection lost/);
  assert.deepEqual(find(h.render(), "map").props.markers[0].coordinate, { latitude: 7.1, longitude: 80.2 });
  await button(h.render(), "Save this location").props.onPress();
  assert.equal(attempts, 2);
  assert.equal(closed, 1);
});

test("map save locks out duplicate submissions and closing while the write is pending", async () => {
  let finish, saves = 0, closed = 0;
  const h = harness("../src/location-picker.tsx", "LocationPicker", {
    title: "Pickup", initialLocation: selected,
    onSave: () => { saves++; return new Promise(resolve => { finish = resolve; }); }, onClose: () => closed++,
  });
  const tree = h.render();
  const pending = button(tree, "Save this location").props.onPress();
  await button(tree, "Save this location").props.onPress();
  tree.props.onRequestClose();
  button(tree, "Cancel").props.onPress();
  nodes(tree).find(node => node.props?.accessibilityLabel === "Cancel location selection").props.onPress();
  assert.equal(saves, 1);
  assert.equal(closed, 0);
  finish(); await pending;
  assert.equal(closed, 1);
});

function locationHarness(kind, gpsError = false) {
  let gpsCalls = 0;
  const writes = [];
  const nursery = kind === "nursery";
  const h = harness(nursery ? "../src/driver-nursery.tsx" : "../src/parent-pickup.tsx", nursery ? "DriverNursery" : "ParentPickup", nursery
    ? { driverId: "DRV-001" }
    : { parentUid: "parent-uid", parentName: "Parent", routeId: "ROUTE-001", studentIds: ["STU-001", "STU-002"] }, {
    "./current-gps": { currentGps: async () => { gpsCalls++; if (gpsError) throw new Error("GPS permission denied"); return { lat: 6.9, lng: 79.8, updatedAt: 1000 }; } },
    "firebase/database": { ref: (_, path) => path, set: async (path, value) => writes.push({ path, value }) },
  });
  return { ...h, writes, get gpsCalls() { return gpsCalls; } };
}

for (const kind of ["nursery", "pickup"]) {
  test(`${kind} map selection saves to the existing Firebase path without asking for GPS`, async () => {
    const h = locationHarness(kind, true);
    button(h.render(), "Choose on map").props.onPress();
    const picker = find(h.render(), "picker");
    const started = Date.now();
    await picker.props.onSave(selected);
    assert.equal(h.gpsCalls, 0);
    assert.equal(h.writes.length, 1);
    const { path, value } = h.writes[0];
    assert.equal(path, kind === "nursery" ? "nurseryLocations/DRV-001" : "routePickupLocations/ROUTE-001/parent-uid");
    assert.equal(value.lat, selected.lat);
    assert.equal(value.lng, selected.lng);
    assert.ok(value.updatedAt >= started);
    if (kind === "nursery") {
      assert.equal(value.driverId, "DRV-001"); assert.equal(value.name, "Nursery");
    } else {
      assert.equal(value.parentName, "Parent"); assert.equal(value.routeId, "ROUTE-001");
      assert.deepEqual(value.studentIds, ["STU-001", "STU-002"]);
    }
  });

  test(`${kind} retains its current GPS option and rejects invalid map coordinates`, async () => {
    const h = locationHarness(kind);
    button(h.render(), kind === "nursery" ? "Save nursery GPS location" : "Use my current location").props.onPress();
    await tick();
    assert.equal(h.gpsCalls, 1);
    assert.equal(h.writes[0].value.lat, 6.9);
    button(h.render(), "Choose on map").props.onPress();
    await assert.rejects(find(h.render(), "picker").props.onSave({ lat: 91, lng: 80 }), /valid/);
    assert.equal(h.writes.length, 1);
  });

  test(`${kind} can still save a map point after GPS permission was denied`, async () => {
    const h = locationHarness(kind, true);
    button(h.render(), kind === "nursery" ? "Save nursery GPS location" : "Use my current location").props.onPress();
    await tick();
    assert.equal(h.writes.length, 0);
    assert.match(text(h.render()), /GPS permission denied/);
    button(h.render(), "Choose on map").props.onPress();
    await find(h.render(), "picker").props.onSave(selected);
    assert.equal(h.gpsCalls, 1);
    assert.equal(h.writes.length, 1);
    assert.equal(h.writes[0].value.lat, selected.lat);
  });
}

function swipeHarness(onConfirm, disabled = false) {
  let pan, value;
  const dialogs = [];
  const props = { onConfirm, disabled };
  const h = harness("../src/swipe-emergency-alert.tsx", "SwipeEmergencyAlert", props, {
    "react-native": {
      ...native,
      Alert: { alert: (...args) => dialogs.push(args) },
      PanResponder: { create: handlers => { pan = handlers; return { panHandlers: {} }; } },
      Animated: {
        View: "animated",
        Value: class { constructor(initial) { this.value = initial; value = this; } setValue(next) { this.value = next; } stopAnimation() {} },
        spring: (position, { toValue }) => ({ start: () => position.setValue(toValue) }),
      },
    },
  });
  const tree = h.render();
  const track = nodes(tree).find(node => node.props?.accessibilityRole === "adjustable");
  track.props.onLayout({ nativeEvent: { layout: { width: 320 } } });
  return { ...h, props, track, pan, dialogs, get position() { return value.value; } };
}

test("emergency taps, left/short swipes and interrupted drags do not send", () => {
  let sent = 0;
  const h = swipeHarness(async () => sent++);
  for (const dx of [0, -248, 30, 200]) {
    h.pan.onPanResponderGrant();
    h.pan.onPanResponderMove(null, { dx, dy: 0 });
    h.pan.onPanResponderRelease(null, { dx, dy: 0 });
    assert.equal(h.position, 0);
  }
  h.pan.onPanResponderMove(null, { dx: 248, dy: 0 });
  h.pan.onPanResponderTerminate();
  assert.equal(h.position, 0);
  assert.equal(sent, 0);
});

test("a full right swipe sends once, stays locked while sending, then resets", async () => {
  let finish, sent = 0;
  const h = swipeHarness(() => { sent++; return new Promise(resolve => { finish = resolve; }); });
  h.pan.onPanResponderMove(null, { dx: 248, dy: 0 });
  assert.equal(sent, 0);
  h.pan.onPanResponderRelease(null, { dx: 248, dy: 0 });
  h.pan.onPanResponderRelease(null, { dx: 248, dy: 0 });
  assert.equal(sent, 1);
  assert.equal(h.position, 248);
  assert.equal(h.pan.onStartShouldSetPanResponder(), false);
  assert.match(text(h.render()), /Sending alert/);
  finish(); await tick();
  assert.equal(h.position, 0);
  assert.equal(h.pan.onStartShouldSetPanResponder(), true);
});

test("failed emergency delivery resets the slider so a deliberate swipe can retry", async () => {
  let attempts = 0;
  const h = swipeHarness(async () => { if (++attempts === 1) throw new Error("offline"); });
  h.pan.onPanResponderRelease(null, { dx: 248, dy: 0 });
  await tick();
  assert.equal(h.position, 0);
  assert.equal(h.pan.onStartShouldSetPanResponder(), true);
  h.pan.onPanResponderRelease(null, { dx: 248, dy: 0 });
  await tick();
  assert.equal(attempts, 2);
});

test("disabled emergency control cannot send and screen reader delivery requires confirmation", async () => {
  let sent = 0;
  const disabled = swipeHarness(async () => sent++, true);
  disabled.pan.onPanResponderRelease(null, { dx: 248, dy: 0 });
  assert.equal(sent, 0);
  const h = swipeHarness(async () => sent++);
  h.track.props.onAccessibilityAction({ nativeEvent: { actionName: "increment" } });
  assert.equal(sent, 0);
  assert.equal(h.dialogs.length, 1);
  const actions = h.dialogs[0][2];
  assert.equal(actions[0].style, "cancel");
  actions[1].onPress(); await tick();
  assert.equal(sent, 1);
});
