import { activeStudents, type AssignedStudent } from "./boarding-match";
import { isSavedLocation } from "./location-data";
import type { SavedLocation } from "./types";

export type PickupLocation = SavedLocation & {
  parentUid: string;
  routeId: string;
  parentName?: string;
  studentIds?: string[];
};
export type DriverPickup = PickupLocation & { studentIds: string[]; studentNames: string[] };

export function pickupLocations(value: unknown, routeId: string): PickupLocation[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value).flatMap(([parentUid, point]) => {
    if (!isSavedLocation(point)) return [];
    const metadata = point as SavedLocation & { parentName?: unknown; studentIds?: unknown };
    return [{
      lat: point.lat, lng: point.lng, updatedAt: point.updatedAt, parentUid, routeId,
      parentName: typeof metadata.parentName === "string" ? metadata.parentName : undefined,
      studentIds: Array.isArray(metadata.studentIds) ? metadata.studentIds.filter((id): id is string => typeof id === "string" && Boolean(id)) : undefined,
    }];
  });
}

export function waitingPickupLocations(pickups: readonly PickupLocation[], students: AssignedStudent[], driverId: string, now = Date.now()): DriverPickup[] {
  if (!driverId) return [];
  const waiting = activeStudents(students, driverId, now).filter(student => student.status !== "boarded");
  return pickups.flatMap(pickup => {
    const children = waiting.filter(student => {
      if (student.routeId && student.routeId !== pickup.routeId) return false;
      // The path's parent UID includes newly linked siblings even if studentIds is old.
      // Legacy students without a parent UID can still match an explicitly saved ID.
      return student.parentUid ? student.parentUid === pickup.parentUid : pickup.studentIds?.includes(student.id);
    });
    if (!children.length) return [];
    return [{
      ...pickup,
      studentIds: children.map(student => student.id),
      studentNames: children.map(student => student.name?.trim() || student.id),
    }];
  });
}
