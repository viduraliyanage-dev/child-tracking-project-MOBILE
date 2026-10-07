import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, Text, View } from "react-native";
import { C } from "./theme";

export function BoardingStatus({ status, absent = false }: { status?: "boarded" | "waiting"; absent?: boolean }) {
  const boarded = status === "boarded";
  const color = absent ? C.muted : boarded ? C.green : "#A45B33";
  return <View style={[styles.badge, { backgroundColor: absent ? C.cream : boarded ? C.mint : C.softOrange }]}>
    <Ionicons name={absent ? "remove-circle-outline" : boarded ? "checkmark-circle" : "time-outline"} size={14} color={color} />
    <Text style={[styles.text, { color }]}>{absent ? "Absent today" : boarded ? "Boarded" : "Waiting"}</Text>
  </View>;
}

const styles = StyleSheet.create({
  badge: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 12 },
  text: { fontSize: 11, fontWeight: "800" },
});
