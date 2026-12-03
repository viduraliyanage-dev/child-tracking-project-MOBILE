export const ROUTE_SAVE_INTERVAL = 60 * 1000;
export type RouteSaveSession = { driverId: string; startedAt: number; lastSavedAt: number };

export function autoRoutePointKey(session: RouteSaveSession, now: number): string | undefined {
  if (now - session.lastSavedAt < ROUTE_SAVE_INTERVAL || now - session.startedAt < ROUTE_SAVE_INTERVAL) return;
  const slot = Math.floor((now - session.startedAt) / ROUTE_SAVE_INTERVAL);
  return `auto_${session.driverId}_${session.startedAt}_${slot}`;
}

export function completedRoutePointDeletes(routeId: string, value: unknown, driverId: string, startedAt: number): Record<string, null> {
  const updates: Record<string, null> = {};
  if (!value || typeof value !== "object" || !Number.isFinite(startedAt)) return updates;
  for (const [key, entry] of Object.entries(value)) {
    if (!entry || typeof entry !== "object") continue;
    const point = entry as Record<string, unknown>;
    if (point.automatic === true && point.driverId === driverId && typeof point.tripStartedAt === "number" && point.tripStartedAt <= startedAt) {
      updates[`routeLocations/${routeId}/${key}`] = null;
    }
  }
  return updates;
}
