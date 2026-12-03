import { onValue, ref } from "firebase/database";
import { useEffect, useState } from "react";
import { db } from "./firebase";
import { busLocation, isSavedLocation, type BusLocation } from "./location-data";
import { tripTime, type TripTime } from "./trip-time";

type Tracking = {
  driverId: string;
  live?: BusLocation;
  active: boolean;
  trip?: TripTime;
  trail: { latitude: number; longitude: number }[];
};
const EMPTY_TRACKING: Omit<Tracking, "driverId"> = { active: false, trail: [] };

export function useDriverTracking(driverId?: string) {
  const [tracking, setTracking] = useState<Tracking>();
  useEffect(() => {
    if (!driverId) return;
    let listening = true;
    const update = (change: (current: Tracking) => Tracking) => {
      if (listening) setTracking(previous => change(previous?.driverId === driverId ? previous : { driverId, active: false, trail: [] }));
    };
    const off = [
      onValue(ref(db, `liveLocations/${driverId}`), snapshot => update(current => ({ ...current, live: busLocation(snapshot.val(), current.live) }))),
      onValue(ref(db, `tripStatus/${driverId}`), snapshot => {
        const trip = tripTime(snapshot.val());
        update(current => ({ ...current, active: trip.active, trip }));
      }, () => update(current => ({ ...current, active: false, trip: undefined }))),
      onValue(ref(db, `tripTracks/${driverId}`), snapshot => {
        const points = Object.values(snapshot.val() || {}).filter(isSavedLocation).sort((a, b) => a.updatedAt - b.updatedAt);
        update(current => ({ ...current, trail: points.map(point => ({ latitude: point.lat, longitude: point.lng })) }));
      }),
    ];
    return () => { listening = false; off.forEach(stop => stop()); };
  }, [driverId]);
  // Clear the previous bus immediately when switching children/drivers, before new snapshots arrive.
  return tracking && tracking.driverId === driverId ? tracking : EMPTY_TRACKING;
}
