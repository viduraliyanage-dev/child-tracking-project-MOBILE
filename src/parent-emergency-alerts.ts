import { equalTo, onValue, orderByChild, query, ref } from "firebase/database";
import { useEffect, useRef, useState } from "react";
import { emergencyAlerts, type EmergencyAlert } from "./emergency-data";
import { db } from "./firebase";
import type { Driver, Student } from "./types";

export function useParentEmergencyAlerts(students: Student[], onIncoming: (alert: EmergencyAlert) => void) {
  const [alerts, setAlerts] = useState<EmergencyAlert[]>([]);
  const [error, setError] = useState("");
  const incoming = useRef(onIncoming);
  useEffect(() => { incoming.current = onIncoming; }, [onIncoming]);
  const routeIds = JSON.stringify([...new Set(students.map(student => student.routeId).filter(Boolean))].sort());
  const driverIds = JSON.stringify([...new Set(students.filter(student => !student.routeId).map(student => student.driverId).filter(Boolean))].sort());

  useEffect(() => {
    setAlerts([]); setError("");
    let disposed = false;
    const directRoutes = JSON.parse(routeIds) as string[];
    const fallbackRoutes: Record<string, string | undefined> = {};
    const unsubscribes = new Map<string, () => void>();
    const snapshots = new Map<string, EmergencyAlert[]>();
    const known = new Map<string, Set<string>>();
    const publish = () => { if (!disposed) setAlerts([...snapshots.values()].flat().sort((a, b) => b.createdAt - a.createdAt)); };
    function reconcile() {
      if (disposed) return;
      const routes = new Set([...directRoutes, ...Object.values(fallbackRoutes).filter((id): id is string => Boolean(id))]);
      for (const [id, unsubscribe] of unsubscribes) if (!routes.has(id)) { unsubscribe(); unsubscribes.delete(id); snapshots.delete(id); known.delete(id); }
      for (const routeId of routes) if (!unsubscribes.has(routeId)) {
        const stop = onValue(ref(db, `emergencyAlerts/${routeId}`), snapshot => {
          if (disposed) return;
          const next = emergencyAlerts(snapshot.val(), routeId);
          const previous = known.get(routeId);
          if (previous) for (const alert of next.filter(alert => !previous.has(alert.id)).reverse()) incoming.current(alert);
          known.set(routeId, new Set(next.map(alert => alert.id))); snapshots.set(routeId, next); publish();
        }, () => { if (!disposed) setError("Some route alerts could not be loaded. Check your connection."); });
        unsubscribes.set(routeId, stop);
      }
      publish();
    }
    reconcile();
    const stopDrivers = (JSON.parse(driverIds) as string[]).map(id => onValue(query(ref(db, "drivers"), orderByChild("id"), equalTo(id)), snapshot => {
      const driver = Object.values(snapshot.val() || {})[0] as Driver | undefined;
      fallbackRoutes[id] = driver?.routeId; reconcile();
    }, () => { if (!disposed) setError("Some route alerts could not be loaded. Check your connection."); }));
    return () => { disposed = true; stopDrivers.forEach(stop => stop()); unsubscribes.forEach(stop => stop()); };
  }, [routeIds, driverIds]);
  return { alerts, error };
}
