export type TripTime = { active: boolean; startedAt?: number; stoppedAt?: number };

const timestamp = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

export function tripTime(value: unknown): TripTime {
  const data = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return {
    active: data.active === true,
    startedAt: timestamp(data.startedAt) ? data.startedAt : undefined,
    stoppedAt: timestamp(data.stoppedAt) ? data.stoppedAt : undefined,
  };
}

export function elapsedTripSeconds(trip: TripTime | undefined, now: number): number {
  if (!trip || !timestamp(trip.startedAt)) return 0;
  const end = trip.active ? now : trip.stoppedAt;
  return timestamp(end) ? Math.max(0, Math.floor((end - trip.startedAt) / 1000)) : 0;
}

export function formatTripTime(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60].map(value => String(value).padStart(2, "0")).join(":");
}
