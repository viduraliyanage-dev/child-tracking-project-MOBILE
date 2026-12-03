import { useEffect, useState } from "react";
import { AppState } from "react-native";

export function useCurrentTime(interval = 30000, enabled = true): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    setNow(Date.now());
    const timer = enabled ? setInterval(() => setNow(Date.now()), interval) : undefined;
    const subscription = AppState.addEventListener("change", state => { if (state === "active") setNow(Date.now()); });
    return () => { if (timer !== undefined) clearInterval(timer); subscription.remove(); };
  }, [interval, enabled]);
  return now;
}
