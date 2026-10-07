import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { onAuthStateChanged, type User } from "firebase/auth";
import { ref, set, update } from "firebase/database";
import { auth, db } from "./firebase";
import { beginRouteAutoSave, endRouteAutoSave, maybeSaveAutoRoutePoint } from "./route-auto-save";

export const LOCATION_TASK = "little-routes-driver-location";
const DRIVER_KEY = "little-routes-active-driver";

async function authenticated(): Promise<User | null> {
  if (auth.currentUser) return auth.currentUser;
  return new Promise(resolve => {
    const timer = setTimeout(() => { off(); resolve(null); }, 5000);
    const off = onAuthStateChanged(auth, user => { if (user) { clearTimeout(timer); off(); resolve(user); } });
  });
}

async function publish(driverId: string, point: Location.LocationObject) {
  const updatedAt = Date.now();
  const location = {
    lat: point.coords.latitude, lng: point.coords.longitude,
    speed: Math.max(0, Math.round((point.coords.speed || 0) * 3.6)),
    heading: point.coords.heading || 0, accuracy: point.coords.accuracy || 0, updatedAt, sharing: true,
  };
  await update(ref(db), {
    [`liveLocations/${driverId}`]: location,
    [`tripTracks/${driverId}/${updatedAt}`]: { lat: location.lat, lng: location.lng, updatedAt },
  });
  await maybeSaveAutoRoutePoint(driverId, point);
}

if (!TaskManager.isTaskDefined(LOCATION_TASK)) {
  TaskManager.defineTask<{ locations: Location.LocationObject[] }>(LOCATION_TASK, async ({ data, error }) => {
    if (error || !data?.locations?.length) return;
    const driverId = await AsyncStorage.getItem(DRIVER_KEY);
    const user = await authenticated();
    if (driverId && user) await publish(driverId, data.locations[data.locations.length - 1]);
  });
}

export const backgroundSupported = () => TaskManager.isAvailableAsync();

export async function startBackgroundTrip(driverId: string) {
  const foreground = await Location.requestForegroundPermissionsAsync();
  if (foreground.status !== "granted") throw new Error("Precise location permission is required.");
  const background = await Location.requestBackgroundPermissionsAsync();
  if (background.status !== "granted") throw new Error("Select Allow all the time to share GPS in the background.");
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  const startedAt = Date.now();
  await set(ref(db, `tripTracks/${driverId}`), null);
  await beginRouteAutoSave(driverId, startedAt);
  await AsyncStorage.setItem(DRIVER_KEY, driverId);
  try {
    await set(ref(db, `tripStatus/${driverId}`), { active: true, startedAt, startedBy: auth.currentUser?.uid || null });
    await Location.startLocationUpdatesAsync(LOCATION_TASK, {
      accuracy: Location.Accuracy.High, distanceInterval: 0, timeInterval: 3000,
      deferredUpdatesDistance: 0, deferredUpdatesInterval: 3000,
      pausesUpdatesAutomatically: false, showsBackgroundLocationIndicator: true,
      activityType: Location.ActivityType.AutomotiveNavigation,
      foregroundService: {
        notificationTitle: "Ilama Preschool trip is active",
        notificationBody: "Bus GPS is live. Route points are saved every 10 minutes.",
        notificationColor: "#208577", killServiceOnDestroy: false,
      },
    });
  } catch (error) {
    await AsyncStorage.removeItem(DRIVER_KEY);
    await endRouteAutoSave();
    await set(ref(db, `tripStatus/${driverId}/active`), false).catch(() => {});
    throw error;
  }
}

export async function publishForeground(driverId: string, point: Location.LocationObject) {
  return publish(driverId, point);
}

export async function stopBackgroundTrip(driverId: string) {
  if (await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK)) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
  await AsyncStorage.removeItem(DRIVER_KEY);
  await update(ref(db), {
    [`tripStatus/${driverId}/active`]: false,
    [`tripStatus/${driverId}/stoppedAt`]: Date.now(),
    [`liveLocations/${driverId}/sharing`]: false,
  });
  await endRouteAutoSave();
}
