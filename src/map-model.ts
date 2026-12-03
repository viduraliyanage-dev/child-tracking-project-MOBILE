import { isCoordinate } from "./location-data";

export type LatLng = { latitude: number; longitude: number };
export type MapMarker = {
  id: string;
  coordinate: LatLng;
  title: string;
  description?: string;
  label?: string;
  kind?: "pin" | "bus" | "nursery" | "route";
  color?: string;
  draggable?: boolean;
  animationDuration?: number;
};
export type MapLine = { id: string; coordinates: LatLng[]; color: string; width?: number; dashed?: boolean };
export type MapData = { markers: MapMarker[]; lines: MapLine[] };
export type MapCamera = { center: LatLng; zoom?: number };
export type FitOptions = { edgePadding?: { top: number; right: number; bottom: number; left: number }; animated?: boolean };
export type MapCommand =
  | { type: "data"; data: MapData }
  | { type: "camera"; camera: MapCamera; duration?: number }
  | { type: "fit"; coordinates: LatLng[]; options?: FitOptions };
export type MapHandle = {
  animateCamera: (camera: MapCamera, options?: { duration?: number }) => void;
  fitToCoordinates: (coordinates: LatLng[], options?: FitOptions) => void;
};

export const DEFAULT_CENTER: LatLng = { latitude: 6.9271, longitude: 79.8612 };
export const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION = "© OpenStreetMap contributors";

export function isLatLng(value: unknown): value is LatLng {
  if (!value || typeof value !== "object") return false;
  const point = value as LatLng;
  return isCoordinate({ lat: point.latitude, lng: point.longitude });
}

export function mapData(markers: MapMarker[], lines: MapLine[]): MapData {
  return {
    markers: markers.filter(marker => marker && typeof marker.id === "string" && isLatLng(marker.coordinate)),
    lines: lines.filter(line => line && typeof line.id === "string").map(line => ({ ...line, coordinates: line.coordinates.filter(isLatLng) })).filter(line => line.coordinates.length > 1),
  };
}

// Names and messages must stay data, even when injected into a WebView script.
export function scriptJSON(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
}

export function commandScript(command: MapCommand): string {
  return `window.IlamaMap && window.IlamaMap.receive(${scriptJSON(command)});true;`;
}

export type MapEvent = { type: "ready" | "gesture" } | { type: "tap"; coordinate: LatLng } | { type: "drag"; id: string; coordinate: LatLng };
export function mapEvent(raw: string): MapEvent | undefined {
  if (raw.length > 4096) return;
  try {
    const value = JSON.parse(raw);
    if (value?.type === "ready" || value?.type === "gesture") return { type: value.type };
    if (value?.type === "tap" && isLatLng(value.coordinate)) return { type: "tap", coordinate: value.coordinate };
    if (value?.type === "drag" && typeof value.id === "string" && isLatLng(value.coordinate)) return { type: "drag", id: value.id, coordinate: value.coordinate };
  } catch { /* Ignore malformed or unrelated WebView messages. */ }
}

export function tileSettings(url?: string, attribution?: string): { url: string; attribution: string } {
  // Provider changes are optional. An invalid/missing template uses OSM.
  let valid = false;
  try {
    const parsed = new URL((url || "").replace(/\{[zxy]\}/g, "0"));
    valid = /^https:\/\/[^\s/?#{}]+\//i.test(url || "") && parsed.protocol === "https:" && !parsed.username && !parsed.password && ["{z}", "{x}", "{y}"].every(token => url!.includes(token));
  } catch { /* Use the default provider for an invalid URL. */ }
  return { url: valid ? url! : DEFAULT_TILE_URL, attribution: valid && attribution?.trim() ? attribution.trim() : OSM_ATTRIBUTION };
}
