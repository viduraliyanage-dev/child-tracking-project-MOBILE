import { isSavedLocation } from "./location-data";
import type { SavedLocation } from "./types";

export type EmergencyAlert = { id: string; routeId: string; driverId: string; driverName: string; vehicle?: string; message: string; createdAt: number; active: boolean; location?: SavedLocation; locationSource?: string };

export function emergencyAlerts(records: unknown, routeId: string): EmergencyAlert[] {
  if (!records || typeof records !== "object" || Array.isArray(records)) return [];
  return Object.entries(records).flatMap(([id, value]) => {
    if (!value || typeof value !== "object") return [];
    const alert = value as EmergencyAlert;
    if (typeof alert.driverId !== "string" || typeof alert.message !== "string" || !Number.isFinite(alert.createdAt)) return [];
    return [{ ...alert, id, routeId, location: isSavedLocation(alert.location) ? alert.location : undefined }];
  }).sort((a, b) => b.createdAt - a.createdAt);
}
