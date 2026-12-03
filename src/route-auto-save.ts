import AsyncStorage from "@react-native-async-storage/async-storage";
import type { LocationObject } from "expo-location";
import { equalTo, get, orderByChild, query, ref, set, update } from "firebase/database";
import { db } from "./firebase";
import { autoRoutePointKey, completedRoutePointDeletes, type RouteSaveSession } from "./route-save-policy";
import { isSavedLocation } from "./location-data";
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

export async function stopRouteTrip(driverId: string): Promise<void> {
  const [statusSnapshot, liveSnapshot] = await Promise.all([
    get(ref(db, `tripStatus/${driverId}`)), get(ref(db, `liveLocations/${driverId}`)),
  ]);
  const previous = statusSnapshot.val();
  const startedAt = previous?.startedAt;
  const stoppedAt = previous?.active === false && Number.isFinite(previous?.stoppedAt) ? previous.stoppedAt : Date.now();
  // Disable the trip first: Firebase rules then reject any late automatic point write.
  await update(ref(db), {
    [`tripStatus/${driverId}/active`]: false,
    [`tripStatus/${driverId}/stoppedAt`]: stoppedAt,
    [`tripStatus/${driverId}/lastAutoRoutePointAt`]: null,
    [`tripStatus/${driverId}/routeAutoSaveError`]: null,
    ...(isSavedLocation(liveSnapshot.val()) ? { [`liveLocations/${driverId}/sharing`]: false } : {}),
  });
  await endRouteAutoSave();
  if (typeof startedAt !== "number" || !Number.isFinite(startedAt)) return;

  try {
    const [stoppedSnapshot, driverSnapshot] = await Promise.all([
      get(ref(db, `tripStatus/${driverId}`)),
      get(query(ref(db, "drivers"), orderByChild("id"), equalTo(driverId))),
    ]);
    const stopped = stoppedSnapshot.val();
    if (stopped?.startedAt !== startedAt || stopped?.active === true) return;
    // Remember every route used during the trip, including after a route reassignment.
    const routeIds = new Set<string>(Object.entries(stopped?.autoRouteIds || {}).filter(([, used]) => used === true).map(([id]) => id));
    for (const driver of Object.values(driverSnapshot.val() || {}) as Driver[]) {
      if (typeof driver.routeId === "string" && driver.routeId) routeIds.add(driver.routeId);
    }
    const snapshots = await Promise.all([...routeIds].map(async routeId => ({ routeId, value: (await get(ref(db, `routeLocations/${routeId}`))).val() })));
    const deletes = Object.assign({}, ...snapshots.map(({ routeId, value }) => completedRoutePointDeletes(routeId, value, driverId, startedAt)));
    if (Object.keys(deletes).length) await update(ref(db), deletes);
  } catch {
    // Keep route IDs and the original start time so Stop or the next Start can retry.
    throw new Error("Trip stopped, but automatic route points could not be cleared. Check your connection and try again.");
  }
}

export async function startRouteTrip(driverId: string, startedBy?: string): Promise<number> {
  const previous = (await get(ref(db, `tripStatus/${driverId}`))).val();
  if (typeof previous?.startedAt === "number") await stopRouteTrip(driverId);
  const startedAt = Date.now();
  await beginRouteAutoSave(driverId, startedAt);
  try {
    await update(ref(db), {
      [`tripStatus/${driverId}`]: { active: true, startedAt, ...(startedBy ? { startedBy } : {}) },
      [`tripTracks/${driverId}`]: null,
    });
  } catch (error) { await endRouteAutoSave(); throw error; }
  return startedAt;
}

export async function maybeSaveAutoRoutePoint(driverId: string, point: LocationObject): Promise<void> {
  if (saving) return;
  saving = true;
  let stored: string | null = null;
  try {
    stored = await AsyncStorage.getItem(SESSION_KEY);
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
    if (await AsyncStorage.getItem(SESSION_KEY) !== stored) return;
    // One key per trip/time slot makes retries idempotent, including after app restarts.
    await update(ref(db), {
      [`routeLocations/${routeId}/${pointKey}`]: {
        lat: point.coords.latitude, lng: point.coords.longitude, updatedAt: now,
        driverId, label: "Automatic route point", automatic: true, tripStartedAt: session.startedAt,
      },
      [`tripStatus/${driverId}/lastAutoRoutePointAt`]: now,
      [`tripStatus/${driverId}/routeAutoSaveError`]: null,
      [`tripStatus/${driverId}/autoRouteIds/${routeId}`]: true,
    });
    // A trip may have stopped or restarted while the write was in flight.
    if (await AsyncStorage.getItem(SESSION_KEY) === stored) {
      await AsyncStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, lastSavedAt: now }));
    }
  } catch {
    // Keep normal live GPS working if a route save fails; a later fix retries the save.
    if (stored && await AsyncStorage.getItem(SESSION_KEY).catch(() => null) === stored) {
      await set(ref(db, `tripStatus/${driverId}/routeAutoSaveError`), "The automatic route point could not be saved. Check your connection and route assignment.").catch(() => {});
    }
  } finally { saving = false; }
}
