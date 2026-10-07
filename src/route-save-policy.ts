export const ROUTE_SAVE_INTERVAL = 10 * 60 * 1000;
export type RouteSaveSession = { driverId: string; startedAt: number; lastSavedAt: number };

export function autoRoutePointKey(session: RouteSaveSession, now: number): string | undefined {
  if (now - session.lastSavedAt < ROUTE_SAVE_INTERVAL || now - session.startedAt < ROUTE_SAVE_INTERVAL) return;
  const slot = Math.floor((now - session.startedAt) / ROUTE_SAVE_INTERVAL);
  return `auto_${session.driverId}_${session.startedAt}_${slot}`;
}
