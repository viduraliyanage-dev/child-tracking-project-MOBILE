import type { Coordinate, LiveLocation, SavedLocation } from "./types";

export type BusLocation = LiveLocation & { sharing?: boolean };
export type SavedRoutePoint = SavedLocation & { driverId?: string };

export function isCoordinate(value: unknown): value is Coordinate {
  if (!value || typeof value !== "object") return false;
  const point = value as Coordinate;
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lng) && Math.abs(point.lng) <= 180;
}

export function isSavedLocation(value: unknown): value is SavedLocation {
  if (!isCoordinate(value)) return false;
  const point = value as SavedLocation;
  return Number.isFinite(point.updatedAt) && point.updatedAt >= 0;
}

export function recentLocation(value: unknown, now = Date.now()): SavedLocation | undefined {
  return isSavedLocation(value) && value.updatedAt >= now - 120000 && value.updatedAt <= now + 30000 ? { lat: value.lat, lng: value.lng, updatedAt: value.updatedAt } : undefined;
}

// A delayed GPS sample must not move the bus back along its journey.
export function busLocation(value: unknown, previous?: BusLocation): BusLocation | undefined {
  if (value == null) return undefined;
  if (!isSavedLocation(value)) return previous;
  if (previous && value.updatedAt < previous.updatedAt) return previous;
  const sample = value as SavedLocation & Partial<BusLocation>;
  return {
    lat: sample.lat, lng: sample.lng, updatedAt: sample.updatedAt,
    speed: typeof sample.speed === "number" && Number.isFinite(sample.speed) ? Math.max(0, sample.speed) : 0,
    heading: typeof sample.heading === "number" && Number.isFinite(sample.heading) ? sample.heading : 0,
    sharing: sample.sharing === true,
  };
}

export function savedRoutePoints(value: unknown): SavedRoutePoint[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.values(value).filter(isSavedLocation).map(point => {
    const driverId = (point as SavedRoutePoint).driverId;
    return { lat: point.lat, lng: point.lng, updatedAt: point.updatedAt, driverId: typeof driverId === "string" ? driverId : undefined };
  }).sort((a, b) => a.updatedAt - b.updatedAt);
}

// Saved route points can keep the bus visible when live GPS is unavailable or older.
// Only the assigned driver's points qualify; admin route pins are not bus positions.
export function latestDriverLocation(live: BusLocation | undefined, points: readonly SavedRoutePoint[], driverId?: string): BusLocation | undefined {
  let latest = live;
  if (!driverId) return latest;
  for (const point of points) {
    if (point.driverId === driverId && (!latest || point.updatedAt > latest.updatedAt)) {
      latest = busLocation(point, latest);
    }
  }
  return latest;
}
