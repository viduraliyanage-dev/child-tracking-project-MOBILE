import * as Location from "expo-location";
import type { SavedLocation } from "./types";
import { isSavedLocation } from "./location-data";

export async function currentGps(): Promise<SavedLocation> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== "granted") throw new Error("Location permission is required to save the current GPS position.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const point = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("GPS is taking too long. Move to an open area and try again.")), 12000); }),
    ]);
    const saved = { lat: point.coords.latitude, lng: point.coords.longitude, updatedAt: point.timestamp, ...(typeof point.coords.accuracy === "number" ? { accuracy: point.coords.accuracy } : {}) };
    if (!isSavedLocation(saved) || saved.updatedAt < Date.now() - 60000 || saved.updatedAt > Date.now() + 30000) throw new Error("A fresh GPS position is not available. Please try again.");
    return saved;
  } finally { if (timer) clearTimeout(timer); }
}
