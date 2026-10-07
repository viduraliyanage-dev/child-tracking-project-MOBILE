import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocationObject } from "expo-location";
import { equalTo, get, orderByChild, query, ref, set, update } from "firebase/database";
import { db } from "./firebase";
import { autoRoutePointKey, type RouteSaveSession } from "./route-save-policy";
import type { Driver } from "./types";

const SESSION_KEY = "little-routes-auto-route-session";
let saving = false;
let lastAttemptAt = 0;

export async function beginRouteAutoSave(driverId: string, startedAt: number): Promise<void> {
  lastAttemptAt = 0;
  await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ driverId, startedAt, lastSavedAt: startedAt } satisfies RouteSaveSession));
}

export async function endRouteAutoSave(): Promise<void> {
  await AsyncStorage.removeItem(SESSION_KEY);
  lastAttemptAt = 0;
}

export async function maybeSaveAutoRoutePoint(driverId: string, point: LocationObject): Promise<void> {
  if (saving) return;
  saving = true;
  try {
    const stored = await AsyncStorage.getItem(SESSION_KEY);
    if (!stored) return;
    const session = JSON.parse(stored) as RouteSaveSession;
    const now = Date.now();
    if (session.driverId !== driverId || !Number.isFinite(session.startedAt) || !Number.isFinite(session.lastSavedAt)) return;
    const pointKey = autoRoutePointKey(session, now);
    if (!pointKey || now - lastAttemptAt < 30000) return;
    // Background batches may include old fixes; never save an old position as current GPS.
    if (point.timestamp < now - 60000 || !Number.isFinite(point.coords.latitude) || !Number.isFinite(point.coords.longitude)) return;
    lastAttemptAt = now;
    const status = (await get(ref(db, `tripStatus/${driverId}`))).val();
    if (!status?.active || status.startedAt !== session.startedAt) return;
    const drivers = (await get(query(ref(db, "drivers"), orderByChild("id"), equalTo(driverId)))).val() as Record<string, Driver> | null;
    const routeId = Object.values(drivers || {})[0]?.routeId;
    if (!routeId) return;
    // One key per trip/time slot makes retries idempotent, including after app restarts.
    await update(ref(db), {
      [`routeLocations/${routeId}/${pointKey}`]: {
        lat: point.coords.latitude, lng: point.coords.longitude, updatedAt: now,
        driverId, label: "Automatic route point", automatic: true, tripStartedAt: session.startedAt,
      },
      [`tripStatus/${driverId}/lastAutoRoutePointAt`]: now,
      [`tripStatus/${driverId}/routeAutoSaveError`]: null,
    });
    // A trip may have stopped or restarted while the write was in flight.
    if (await AsyncStorage.getItem(SESSION_KEY) === stored) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, lastSavedAt: now }));
    }
  } catch {
    // Keep normal live GPS working if a route save fails; a later fix retries the save.
    await set(ref(db, `tripStatus/${driverId}/routeAutoSaveError`), "The automatic route point could not be saved. Check your connection and route assignment.").catch(() => {});
  } finally { saving = false; }
}
