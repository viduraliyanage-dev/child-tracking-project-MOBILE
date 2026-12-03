import { javascript as leafletJS, stylesheet as leafletCSS } from "../assets/maps/leaflet.json";
import { DEFAULT_CENTER, isLatLng, scriptJSON, type LatLng } from "./map-model";

// Kept separate from React so the actual browser engine can be exercised in tests.
export const MAP_RUNTIME = String.raw`
(function () {
  'use strict';
  var settings = window.ILAMA_MAP_SETTINGS;
  var map = L.map('map', {zoomControl: true, attributionControl: true, fadeAnimation: false}).setView(
    [settings.center.latitude, settings.center.longitude], settings.zoom
  );
  map.attributionControl.setPrefix(false);
  var attribution = document.createElement('a');
  attribution.href = 'https://www.openstreetmap.org/copyright';
  attribution.textContent = settings.attribution;
  // Attribution is configured by the app, never interpreted as HTML.
  var tiles = L.tileLayer(settings.tileUrl, {maxZoom: 19, minZoom: 2, keepBuffer: 1, updateWhenIdle: true, attribution: attribution.outerHTML}).addTo(map);
  var tileError = document.getElementById('tile-error');
  tiles.on('tileerror', function () { tileError.hidden = false; });
  tiles.on('tileload', function () { tileError.hidden = true; });
  document.getElementById('retry-tiles').addEventListener('click', function () { tiles.redraw(); });
  var markers = new Map(), lines = new Map();
  var send = function (event) { if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(JSON.stringify(event)); };
  function valid(point) { return point && Number.isFinite(point.latitude) && Math.abs(point.latitude) <= 90 && Number.isFinite(point.longitude) && Math.abs(point.longitude) <= 180; }
  function pair(point) { return [point.latitude, point.longitude]; }
  function color(value) { return typeof value === 'string' && /^#[0-9a-f]{3,8}$/i.test(value) ? value : '#208577'; }
  function text(tag, value, className) {
    var element = document.createElement(tag); element.textContent = value || ''; if (className) element.className = className; return element;
  }
  function popup(spec) {
    var element = document.createElement('div'); element.appendChild(text('strong', spec.title));
    if (spec.description) element.appendChild(text('div', spec.description, 'popup-description'));
    return element;
  }
  var busSvg = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><rect x="4" y="3" width="16" height="17" rx="4" fill="#f4c657" stroke="#133e3b" stroke-width="1.6"/><path d="M7 6h10v6H7z" fill="#133e3b"/><circle cx="8" cy="16" r="1.5" fill="#fff"/><circle cx="16" cy="16" r="1.5" fill="#fff"/><path d="M7 20v2m10-2v2" stroke="#133e3b" stroke-width="3"/></svg>';
  var schoolSvg = '<svg viewBox="0 0 24 24" width="25" height="25" aria-hidden="true"><path d="M3 10l9-7 9 7M5 9v12h14V9M10 21v-6h4v6" fill="none" stroke="#208577" stroke-width="2"/><path d="M8 11h2m4 0h2" stroke="#208577" stroke-width="2"/></svg>';
  function icon(spec) {
    var kind = ['pin','bus','nursery','route'].includes(spec.kind) ? spec.kind : 'pin';
    var large = kind === 'bus' || kind === 'nursery', size = large ? 44 : kind === 'route' ? 14 : 26;
    var html = '<div class="map-symbol ' + kind + '" style="--marker-color:' + color(spec.color) + '">' + (kind === 'bus' ? busSvg : kind === 'nursery' ? schoolSvg : '') + '</div>';
    return L.divIcon({className: 'map-marker', html: html, iconSize: [size,size], iconAnchor: [size/2, kind === 'pin' ? size : size/2], popupAnchor: [0, -size/2]});
  }
  function stop(entry) { if (entry.frame) cancelAnimationFrame(entry.frame); entry.frame = 0; }
  function move(entry, target, duration) {
    if (entry.target && entry.target.latitude === target.latitude && entry.target.longitude === target.longitude) return;
    stop(entry); entry.target = target;
    if (!duration) { entry.layer.setLatLng(pair(target)); return; }
    var origin = entry.layer.getLatLng(), start = performance.now();
    function frame(now) {
      var t = Math.min(1, Math.max(0, (now-start)/duration)), eased = t*t*(3-2*t);
      entry.layer.setLatLng([origin.lat+(target.latitude-origin.lat)*eased, origin.lng+(target.longitude-origin.lng)*eased]);
      entry.frame = t < 1 ? requestAnimationFrame(frame) : 0;
    }
    entry.frame = requestAnimationFrame(frame);
  }
  function update(data) {
    var keep = new Set();
    (data.markers || []).forEach(function (spec) {
      if (!spec || typeof spec.id !== 'string' || !valid(spec.coordinate)) return;
      keep.add(spec.id);
      var entry = markers.get(spec.id);
      if (!entry) {
        entry = {layer: L.marker(pair(spec.coordinate), {icon: icon(spec), title: spec.title || '', keyboard: true, draggable: !!spec.draggable, zIndexOffset: spec.kind === 'bus' ? 1000 : spec.label ? 500 : 0}).addTo(map), spec: spec, frame: 0, target: spec.coordinate};
        markers.set(spec.id, entry);
        entry.layer.on('dragend', function () {
          var position = entry.layer.getLatLng(); entry.target = {latitude: position.lat, longitude: position.lng};
          send({type: 'drag', id: spec.id, coordinate: entry.target});
        });
      }
      var before = entry.spec;
      if (before.kind !== spec.kind || before.color !== spec.color) entry.layer.setIcon(icon(spec));
      if (entry.layer.dragging) { if (spec.draggable) entry.layer.dragging.enable(); else entry.layer.dragging.disable(); }
      if (!entry.layer.getPopup()) entry.layer.bindPopup(popup(spec));
      else if (before.title !== spec.title || before.description !== spec.description) entry.layer.setPopupContent(popup(spec));
      if (!spec.label) entry.layer.unbindTooltip();
      else if (!entry.layer.getTooltip()) entry.layer.bindTooltip(text('div', spec.label), {permanent: true, direction: 'top', offset: [0,-28], className: 'pickup-label', opacity: 1});
      else if (before.label !== spec.label) entry.layer.setTooltipContent(text('div', spec.label));
      move(entry, spec.coordinate, Math.min(5000, Math.max(0, spec.animationDuration || 0)));
      entry.spec = spec;
    });
    markers.forEach(function (entry,id) { if (!keep.has(id)) { stop(entry); map.removeLayer(entry.layer); markers.delete(id); } });
    var keepLines = new Set();
    (data.lines || []).forEach(function (spec) {
      var coordinates = (spec.coordinates || []).filter(valid).map(pair); if (coordinates.length < 2) return;
      keepLines.add(spec.id);
      var layer = lines.get(spec.id), style = {color: color(spec.color), weight: spec.width || 4, dashArray: spec.dashed ? '8 6' : null};
      if (!layer) { layer = L.polyline(coordinates, style).addTo(map); lines.set(spec.id,layer); }
      else { layer.setLatLngs(coordinates); layer.setStyle(style); }
    });
    lines.forEach(function (layer,id) { if (!keepLines.has(id)) { map.removeLayer(layer); lines.delete(id); } });
  }
  window.IlamaMap = {receive: function (command) {
    if (!command) return;
    if (command.type === 'data') update(command.data || {});
    else if (command.type === 'camera' && valid(command.camera && command.camera.center)) {
      var zoom = Number.isFinite(command.camera.zoom) ? Math.max(2, Math.min(19, command.camera.zoom)) : map.getZoom();
      map.stop(); map.setView(pair(command.camera.center), zoom, {animate: true, duration: (command.duration || 1200)/1000});
    } else if (command.type === 'fit') {
      var points = (command.coordinates || []).filter(valid).map(pair); if (!points.length) return;
      var padding = command.options && command.options.edgePadding || {top:55,right:45,bottom:55,left:45};
      // Large native-map padding would leave no viewport on small inline maps.
      var size = map.getSize();
      map.stop(); map.fitBounds(L.latLngBounds(points), {maxZoom: 16, animate: !command.options || command.options.animated !== false, paddingTopLeft: [Math.min(padding.left,size.x/4),Math.min(padding.top,size.y/4)], paddingBottomRight: [Math.min(padding.right,size.x/4),Math.min(padding.bottom,size.y/4)]});
    }
  }};
  var gesture = function () { send({type:'gesture'}); };
  map.on('dragstart', gesture);
  map.on('click', function (event) { send({type:'tap', coordinate:{latitude:event.latlng.lat,longitude:event.latlng.lng}}); });
  var container = map.getContainer();
  container.addEventListener('wheel', gesture, {passive:true});
  container.addEventListener('touchstart', function (event) { if (event.touches.length > 1) gesture(); }, {passive:true});
  container.querySelectorAll('.leaflet-control-zoom a').forEach(function (button) { button.addEventListener('click', gesture); });
  if (window.ResizeObserver) new ResizeObserver(function () { map.invalidateSize({pan:false}); }).observe(container);
  window.addEventListener('resize', function () { map.invalidateSize({pan:false}); });
  map.whenReady(function () { send({type:'ready'}); });
})();
`;

export function mapDocument(options: { center?: LatLng; zoom?: number; tileUrl: string; attribution: string }): string {
  const settings = { ...options, center: isLatLng(options.center) ? options.center : DEFAULT_CENTER, zoom: Number.isFinite(options.zoom) ? Math.max(2, Math.min(19, options.zoom!)) : 13 };
  const tileOrigin = new URL(options.tileUrl.replace(/\{[zxy]\}/g, "0")).origin;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"><meta name="referrer" content="strict-origin-when-cross-origin"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${tileOrigin} data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';"><style>${leafletCSS}
html,body,#map{height:100%;width:100%;margin:0;overflow:hidden;background:#e8eeeb;font-family:Arial,sans-serif} .map-marker{background:transparent;border:0}.map-symbol{box-sizing:border-box;width:100%;height:100%;background:var(--marker-color);border:3px solid white;box-shadow:0 2px 5px #0004}.map-symbol.pin{border-radius:50% 50% 50% 0;transform:rotate(-45deg)}.map-symbol.route{border-radius:50%;border-width:2px}.map-symbol.bus,.map-symbol.nursery{border-radius:50%;display:flex;align-items:center;justify-content:center;background:#e0f0f9}.map-symbol.nursery{background:#e4f3ec}.pickup-label{white-space:pre-line;text-align:center;font-weight:bold;font-size:12px;line-height:17px;max-width:200px;color:#133e3b;border:1px solid #ef8965;border-radius:10px;padding:7px 10px;box-shadow:0 2px 5px #0002}.popup-description{white-space:pre-line;margin-top:5px;font-size:12px}.leaflet-control-attribution{font-size:10px!important;max-width:100%;padding:2px 5px!important}.leaflet-control-zoom a{width:34px!important;height:34px!important;line-height:34px!important}#tile-error{position:absolute;bottom:28px;left:8px;right:8px;z-index:1000;background:#fff8e8;color:#5d4016;border-radius:10px;padding:10px;font-size:12px}#tile-error[hidden]{display:none}#retry-tiles{margin-left:8px;padding:6px;border:0;border-radius:6px;background:#208577;color:white}
</style></head><body><div id="map" role="application" aria-label="School bus map"></div><div id="tile-error" hidden>Map tiles could not load. Check your connection.<button id="retry-tiles">Retry</button></div><script>${leafletJS.replace(/<\/script/gi, "<\\/script")}</script><script>window.ILAMA_MAP_SETTINGS=${scriptJSON(settings)};${MAP_RUNTIME}</script></body></html>`;
}
