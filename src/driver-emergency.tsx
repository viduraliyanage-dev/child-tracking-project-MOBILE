import { Ionicons } from "@expo/vector-icons";
import { equalTo, get, orderByChild, push, query, ref, serverTimestamp, set } from "firebase/database";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { currentGps } from "./current-gps";
import { db } from "./firebase";
import { recentLocation } from "./location-data";
import { C, s } from "./theme";
import type { Driver, LiveLocation } from "./types";

export function DriverEmergency({ driverId, live }: { driverId: string; live?: LiveLocation }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  async function send() {
    if (locked.current) return;
    locked.current = true; setBusy(true); setFeedback(""); setFailed(false);
    try {
      if (!driverId) throw new Error("No driver is linked to this account.");
      const drivers = (await get(query(ref(db, "drivers"), orderByChild("id"), equalTo(driverId)))).val() as Record<string, Driver> | null;
      const entry = Object.entries(drivers || {})[0];
      if (!entry || !entry[1].routeId) throw new Error("Assign a route before sending an emergency alert.");
      const [driverKey, driver] = entry;
      let location = recentLocation(live);
      let locationSource = location ? "recent-live" : "unavailable";
      try { location = await currentGps(); locationSource = "gps"; } catch { location = recentLocation(live); locationSource = location ? "recent-live" : "unavailable"; }
      await set(push(ref(db, `emergencyAlerts/${driver.routeId}`)), {
        routeId: driver.routeId, driverId, driverKey, driverName: driver.name || "Driver", vehicle: driver.vehicle || "",
        message: text.trim() || `Emergency reported by ${driver.name || "the nursery driver"}. Please check the driver location and contact the nursery.`,
        createdAt: serverTimestamp(), active: true, locationSource, ...(location ? { location } : {}),
      });
      setText(""); setFeedback(location ? "Emergency message and driver location sent to parents on your route." : "Emergency message sent. GPS was unavailable; parents can open the map to check your latest shared location.");
    } catch (error) { setFailed(true); setFeedback(error instanceof Error ? error.message : "The emergency alert could not be sent. Please try again."); }
    finally { locked.current = false; setBusy(false); }
  }
  return <View style={[s.card, styles.card]}>
    <Text style={styles.title}>Emergency message</Text><Text style={s.small}>Send an alert and your location to parents on this route.</Text>
    <TextInput accessibilityLabel="Emergency message" style={styles.input} value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Optional: explain what happened…" placeholderTextColor={C.muted} editable={!busy} />
    <Pressable accessibilityRole="button" disabled={busy} onPress={send} style={[styles.button, busy && { opacity: 0.7 }]}>{busy ? <ActivityIndicator color={C.white} /> : <Ionicons name="warning" size={24} color={C.white} />}<Text style={styles.buttonText}>{busy ? "Sending message & location…" : "Send emergency alert"}</Text></Pressable>
    {feedback ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : styles.success}>{feedback}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({
  card: { borderColor: "#F0D8D2" }, title: { color: "#B4493D", fontSize: 17, fontWeight: "800" },
  input: { minHeight: 75, textAlignVertical: "top", marginTop: 14, padding: 13, borderRadius: 15, backgroundColor: "#FFF5F2", color: C.ink, fontSize: 13, lineHeight: 20 },
  button: { minHeight: 54, marginTop: 14, padding: 14, backgroundColor: "#D94D43", borderRadius: 17, flexDirection: "row", gap: 10, justifyContent: "center", alignItems: "center" },
  buttonText: { flexShrink: 1, color: C.white, fontSize: 13, fontWeight: "800" },
  success: { color: C.green, backgroundColor: C.mint, borderRadius: 12, padding: 12, marginTop: 12, fontSize: 12, lineHeight: 19 },
});
