import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";
import { createRequire } from "node:module";
import { mapHarness, findNode, nodes } from "./map-harness.mjs";

const require = createRequire(import.meta.url);
const { mapData, mapEvent, commandScript, tileSettings, DEFAULT_TILE_URL } = require("../src/map-model.ts");
const { mapDocument } = require("../src/open-map-document.ts");
const { latestDriverLocation, savedRoutePoints } = require("../src/location-data.ts");
const { pickupLocations, waitingPickupLocations } = require("../src/driver-pickups.ts");
const { assignedStudents } = require("../src/boarding-match.ts");
const coordinate = { latitude: 6.9271, longitude: 79.8612 };
const bus = (next = {}) => ({ id: "bus", coordinate, title: "School bus", kind: "bus", animationDuration: 1200, ...next });

test("map data rejects malformed GPS and bridge events validate type, coordinates and size", () => {
  const data = mapData([bus(), bus({ id: "invalid", coordinate: { latitude: NaN, longitude: 79 } }), bus({ id: "outside", coordinate: { latitude: 91, longitude: 79 } })], [
    { id: "route", coordinates: [coordinate, null, { latitude: 7, longitude: 80 }, { latitude: 8, longitude: 181 }], color: "#208577" },
  ]);
  assert.equal(data.markers.length, 1);
  assert.equal(data.lines[0].coordinates.length, 2);
  assert.deepEqual(mapEvent(JSON.stringify({ type: "tap", coordinate })), { type: "tap", coordinate });
  for (const value of ["no JSON", "null", JSON.stringify({ type: "tap", coordinate: { latitude: "6", longitude: 79 } }), JSON.stringify({ type: "login", token: "x" }), "x".repeat(4097)]) assert.equal(mapEvent(value), undefined);
});

test("student names remain data in the injected script and local map HTML does not require Google or remote JavaScript", () => {
  const name = '</script><script>throw new Error("injected")</script>';
  const command = { type: "data", data: { markers: [bus({ title: name })], lines: [] } };
  let received;
  const script = commandScript(command);
  assert.ok(!script.includes("</script>"));
  vm.runInNewContext(script, { window: { IlamaMap: { receive: data => { received = data; } } } });
  assert.equal(received.data.markers[0].title, name);
  const html = mapDocument({ tileUrl: DEFAULT_TILE_URL, attribution: "© OpenStreetMap contributors" });
  assert.match(html, /Leaflet/);
  assert.match(html, /openstreetmap.org/);
  assert.ok(!/<script[^>]+src=/i.test(html));
  assert.ok(!/maps.googleapis.com|AIza/.test(html));
  assert.equal(tileSettings().url, DEFAULT_TILE_URL);
  assert.equal(tileSettings("http://insecure/{z}/{x}/{y}").url, DEFAULT_TILE_URL);
  assert.equal(tileSettings("https:///{z}/{x}/{y}").url, DEFAULT_TILE_URL);
});

test("the WebView queues its camera until ready and changes GPS without reloading the document", () => {
  let ready = 0;
  const props = { markers: [bus()], onMapReady: () => ready++ };
  const h = mapHarness("../src/open-street-map.tsx", "OpenStreetMap", props);
  let view = findNode(h.render(), "webview");
  const scripts = [];
  view.props.ref.current = { injectJavaScript: script => scripts.push(script) };
  const source = view.props.source;
  h.flush();
  h.ref.current.animateCamera({ center: coordinate, zoom: 16 });
  assert.equal(scripts.length, 0);
  view.props.onMessage({ nativeEvent: { data: '{"type":"ready"}' } });
  assert.equal(ready, 1);
  assert.equal(scripts.length, 2);
  assert.match(scripts[0], /"type":"data"/);
  assert.match(scripts[1], /"type":"camera"/);
  view = findNode(h.render({ ...props, markers: [bus({ coordinate: { latitude: 6.94, longitude: 79.87 } })] }), "webview");
  h.flush();
  assert.equal(view.props.source, source);
  assert.match(scripts.at(-1), /6.94/);
  assert.match(scripts.at(-1), /"id":"bus"/);
  assert.equal(view.props.cacheMode, "LOAD_DEFAULT");
  assert.match(view.props.applicationNameForUserAgent, /IlamaPreschool/);
  h.unmount();
});

test("WebView failures offer a retry which restores the latest markers and camera", () => {
  const props = { markers: [bus()] };
  const h = mapHarness("../src/open-street-map.tsx", "OpenStreetMap", props);
  let tree = h.render(), view = findNode(tree, "webview");
  const scripts = [];
  view.props.ref.current = { injectJavaScript: script => scripts.push(script) };
  h.flush();
  view.props.onMessage({ nativeEvent: { data: '{"type":"ready"}' } });
  h.ref.current.fitToCoordinates([coordinate]);
  view.props.onRenderProcessGone();
  tree = h.render();
  const retry = nodes(tree).find(node => node.type === "button");
  assert.ok(retry);
  retry.props.onPress();
  const next = findNode(h.render(), "webview");
  assert.notEqual(next.key, view.key);
  next.props.ref.current = { injectJavaScript: script => scripts.push(script) };
  next.props.onMessage({ nativeEvent: { data: '{"type":"ready"}' } });
  assert.match(scripts.at(-2), /"id":"bus"/);
  assert.match(scripts.at(-1), /"type":"fit"/);
  h.unmount();
});

test("only an editable marker can update a chosen location and map links cannot replace the app page", () => {
  const drags = [], taps = [], opened = [];
  const h = mapHarness("../src/open-street-map.tsx", "OpenStreetMap", {
    markers: [bus(), bus({ id: "selected", draggable: true })],
    onMarkerDragEnd: (...args) => drags.push(args), onPress: point => taps.push(point),
  }, { "react-native": { View: "view", Text: "text", Pressable: "button", StyleSheet: { create: value => value }, Linking: { openURL: async url => opened.push(url) } } });
  const view = findNode(h.render(), "webview");
  for (const id of ["bus", "unknown", "selected"]) view.props.onMessage({ nativeEvent: { data: JSON.stringify({ type: "drag", id, coordinate }) } });
  view.props.onMessage({ nativeEvent: { data: JSON.stringify({ type: "tap", coordinate }) } });
  assert.deepEqual(drags, [["selected", coordinate]]);
  assert.deepEqual(taps, [coordinate]);
  assert.equal(view.props.onShouldStartLoadWithRequest({ url: "about:blank" }), true);
  assert.equal(view.props.onShouldStartLoadWithRequest({ url: "https://www.openstreetmap.org/copyright" }), false);
  assert.equal(opened.length, 1);
  assert.equal(view.props.onShouldStartLoadWithRequest({ url: "javascript:alert(1)" }), false);
  assert.equal(opened.length, 1);
  h.unmount();
});

test("driver map displays waiting names, updates siblings and removes the pickup after boarding", () => {
  const point = { lat: 6.9271, lng: 79.8612, updatedAt: 1000 };
  const pickup = pickupLocations({ parent: point }, "RT-1");
  const student = (id, name, status = "waiting") => ({ id, name, parentUid: "parent", routeId: "RT-1", driverId: "DRV-1", accessStatus: "active", status });
  const waiting = records => waitingPickupLocations(pickup, assignedStudents(records), "DRV-1", 10000);
  const props = { pickups: waiting({ first: student("ST-1", "Asha"), second: student("ST-2", "Nimal") }), routePoints: [point, { ...point, lng: NaN }], live: { ...point, lat: Infinity } };
  const h = mapHarness("../src/driver-map.tsx", "DriverMap", props);
  const before = h.render();
  assert.equal(before.props.markers.find(marker => marker.id === "pickup-parent").label, "Asha\nNimal");
  assert.equal(before.props.markers.length, 2);
  const afterFirst = h.render({ ...props, pickups: waiting({ first: student("ST-1", "Asha", "boarded"), second: student("ST-2", "Nimal") }) });
  assert.equal(afterFirst.props.markers.find(marker => marker.id === "pickup-parent").label, "Nimal");
  const afterAll = h.render({ ...props, pickups: waiting({ first: student("ST-1", "Asha", "boarded"), second: student("ST-2", "Nimal", "boarded") }) });
  assert.ok(!afterAll.props.markers.some(marker => marker.id === "pickup-parent"));
});

test("Parent Track animates saved GPS, preserves zoom, pauses following on gestures and resumes on request", () => {
  const saved = lat => latestDriverLocation(undefined, savedRoutePoints({ point: { lat, lng: 79.8612, updatedAt: 60000, driverId: "DRV-1" } }), "DRV-1");
  const props = { live: saved(6.9271), trail: [], routePoints: [] };
  const h = mapHarness("../src/parent-live-map.tsx", "ParentLiveMap", props);
  let tree = h.render(), view = findNode(tree, "map");
  const cameras = [], fits = [];
  view.props.ref.current = { animateCamera: (...args) => cameras.push(args), fitToCoordinates: (...args) => fits.push(args) };
  h.flush();
  view.props.onMapReady();
  tree = h.render(); h.flush();
  assert.equal(cameras.at(-1)[0].zoom, 16);
  const next = { ...props, live: saved(6.94) };
  tree = h.render(next); h.flush();
  const marker = findNode(tree, "map").props.markers.find(marker => marker.id === "bus");
  assert.equal(marker.animationDuration, 1200);
  assert.equal(marker.coordinate.latitude, 6.94);
  assert.equal(cameras.at(-1)[0].zoom, undefined);
  assert.match(marker.description, /Last saved/);
  findNode(tree, "map").props.onPanDrag();
  tree = h.render({ ...next, live: saved(6.95) }); h.flush();
  assert.equal(cameras.length, 2);
  nodes(tree).find(node => node.props?.accessibilityLabel === "Focus on bus and follow GPS updates").props.onPress();
  tree = h.render({ ...next, live: saved(6.95) }); h.flush();
  assert.equal(cameras.at(-1)[0].center.latitude, 6.95);
  assert.equal(cameras.at(-1)[0].zoom, 16);
  nodes(tree).find(node => node.props?.accessibilityLabel === "Show full route").props.onPress();
  assert.equal(fits.length, 1);
});

test("Parent Track filters invalid GPS and suspends inline camera commands while Full View is open", () => {
  const props = { live: { lat: 91, lng: 79, updatedAt: 0 }, trail: [], routePoints: [coordinate, null], pickup: { lat: 1, lng: NaN } };
  const h = mapHarness("../src/parent-live-map.tsx", "ParentLiveMap", props);
  const tree = h.render(), map = findNode(tree, "map");
  assert.deepEqual(map.props.initialCenter, coordinate);
  assert.equal(map.props.markers.length, 1);
  let moves = 0;
  map.props.ref.current = { animateCamera: () => moves++, fitToCoordinates: () => moves++ };
  h.flush(); map.props.onMapReady();
  h.render({ ...props, suspended: true }); h.flush();
  assert.equal(moves, 0);
});

test("Android APK configuration has no Google key requirement or native Google map dependency", () => {
  const config = require("../app.json").expo;
  const pkg = require("../package.json");
  assert.equal(config.android?.config?.googleMaps, undefined);
  assert.equal(pkg.dependencies["react-native-maps"], undefined);
  assert.equal(pkg.dependencies["react-native-webview"], "13.15.0");
});

test("emergency map keeps the captured alert, realtime bus and nursery distinct and unsubscribes on close", () => {
  const callbacks = {}, stopped = [];
  const alert = { driverId: "DRV-1", driverName: "Driver", message: "Please call", createdAt: 1000, location: { lat: 6.9271, lng: 79.8612, updatedAt: 1000 } };
  const h = mapHarness("../src/emergency-map.tsx", "EmergencyMap", { alert, onClose: () => {} }, {
    "./firebase": { db: {} },
    "firebase/database": {
      ref: (_, path) => path,
      onValue: (path, callback) => { callbacks[path] = callback; return () => stopped.push(path); },
    },
  });
  let tree = h.render();
  assert.deepEqual(findNode(tree, "map").props.markers.map(marker => marker.id), ["emergency"]);
  h.flush();
  callbacks["liveLocations/DRV-1"]({ val: () => ({ lat: 6.94, lng: 79.87, updatedAt: 2000 }) });
  callbacks["nurseryLocations/DRV-1"]({ val: () => ({ lat: 6.95, lng: 79.88, updatedAt: 2000 }) });
  tree = h.render(); h.flush();
  const markers = findNode(tree, "map").props.markers;
  assert.deepEqual(markers.map(marker => marker.id), ["emergency", "bus", "nursery"]);
  assert.equal(markers[0].coordinate.latitude, 6.9271);
  assert.equal(markers[1].coordinate.latitude, 6.94);
  callbacks["liveLocations/DRV-1"]({ val: () => ({ lat: 100, lng: 79, updatedAt: 3000 }) });
  tree = h.render(); h.flush();
  assert.ok(!findNode(tree, "map").props.markers.some(marker => marker.id === "bus"));
  h.unmount();
  assert.deepEqual(stopped, ["liveLocations/DRV-1", "nurseryLocations/DRV-1"]);
});
