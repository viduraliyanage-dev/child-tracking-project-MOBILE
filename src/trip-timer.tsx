import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { elapsedTripSeconds, formatTripTime, type TripTime } from "./trip-time";
import { useCurrentTime } from "./use-current-time";
import { C } from "./theme";

export function TripTimer({ trip }: { trip?: TripTime }) {
  const now = useCurrentTime(1000, trip?.active === true);
  if (trip?.startedAt === undefined) return null;
  const duration = formatTripTime(elapsedTripSeconds(trip, now));
  return <View style={styles.pill} accessibilityLabel={`${trip.active ? "Trip time" : "Trip finished"}, ${duration}, hours minutes seconds`}>
    <Ionicons name="time-outline" size={15} color={C.green} />
    <Text style={styles.label}>{trip.active ? "Trip time" : "Trip finished"}</Text>
    <Text style={styles.time}>{duration}</Text>
  </View>;
}

const styles = StyleSheet.create({
  pill: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6, paddingHorizontal: 10, paddingVertical: 7, marginTop: 8, borderRadius: 12, backgroundColor: C.mint },
  label: { color: C.green, fontSize: 11, fontWeight: "700" },
  time: { color: C.ink, fontSize: 13, fontWeight: "800", fontVariant: ["tabular-nums"] },
});
