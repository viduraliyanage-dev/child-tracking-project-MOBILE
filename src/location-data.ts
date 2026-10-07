import type { Coordinate, SavedLocation } from "./types";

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
