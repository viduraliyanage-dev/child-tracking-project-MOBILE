import { Ionicons } from "@expo/vector-icons";
import { ref, set } from "firebase/database";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { currentGps } from "./current-gps";
import { db } from "./firebase";
import { C, s } from "./theme";
import type { NurseryLocation } from "./types";

export function DriverNursery({ driverId, nursery }: { driverId: string; nursery?: NurseryLocation }) {
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  async function save() {
    if (locked.current || !driverId) return;
    locked.current = true; setSaving(true); setFeedback(""); setFailed(false);
    try {
      const point = await currentGps();
      await set(ref(db, `nurseryLocations/${driverId}`), { ...point, driverId, name: "Nursery" });
      setFeedback("Nursery location saved. Parents can see the destination on their map.");
    } catch (error) { setFailed(true); setFeedback(error instanceof Error ? error.message : "Could not save the nursery location."); }
    finally { locked.current = false; setSaving(false); }
  }
  return <View style={s.card}>
    <View style={[s.row, { gap: 10 }]}><View style={styles.icon}><Ionicons name="school-outline" size={23} color={C.green} /></View><View style={{ flex: 1 }}><Text style={s.eyebrow}>FINAL DESTINATION</Text><Text style={styles.title}>Nursery location</Text></View></View>
    <Text style={s.subtitle}>Stand at the nursery and save this phone&apos;s current GPS position.</Text>
    {nursery ? <><Text selectable style={styles.coordinates}>{nursery.lat.toFixed(6)}, {nursery.lng.toFixed(6)}</Text><Text style={s.small}>Saved {new Date(nursery.updatedAt).toLocaleString()}</Text></> : <Text style={s.small}>No nursery GPS location saved yet.</Text>}
    <Pressable accessibilityRole="button" disabled={saving || !driverId} onPress={save} style={[s.button, saving && { opacity: 0.65 }]}>{saving ? <ActivityIndicator color={C.white} /> : <Text style={s.buttonText}>{nursery ? "Update nursery GPS location" : "Save nursery GPS location"}</Text>}</Pressable>
    {feedback ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : styles.success}>{feedback}</Text> : null}
  </View>;
}
const styles = StyleSheet.create({
  icon: { width: 45, height: 45, backgroundColor: C.mint, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, color: C.ink, fontWeight: "800", marginTop: 5 },
  coordinates: { color: C.ink, fontSize: 16, fontWeight: "800", marginTop: 14 },
  success: { marginTop: 12, color: C.green, fontSize: 12, lineHeight: 19 },
});
