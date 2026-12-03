import { Ionicons } from "@expo/vector-icons";
import { ref, set } from "firebase/database";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { currentGps } from "./current-gps";
import { db } from "./firebase";
import { isCoordinate } from "./location-data";
import { LocationPicker } from "./location-picker";
import { C, s } from "./theme";
import type { Coordinate, NurseryLocation } from "./types";

export function DriverNursery({ driverId, nursery, nearbyLocation }: { driverId: string; nursery?: NurseryLocation; nearbyLocation?: Coordinate }) {
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  async function save(selected?: Coordinate) {
    if (locked.current) throw new Error("A location save is already in progress.");
    locked.current = true; setSaving(true); setFeedback(""); setFailed(false);
    try {
      if (!driverId) throw new Error("No driver is linked to this account.");
      if (selected && !isCoordinate(selected)) throw new Error("Choose a valid nursery location.");
      const point = selected ? { lat: selected.lat, lng: selected.lng, updatedAt: Date.now() } : await currentGps();
      await set(ref(db, `nurseryLocations/${driverId}`), { ...point, driverId, name: "Nursery" });
      setFeedback("Nursery location saved. Parents can see the destination on their map.");
    } catch (error) { setFailed(true); setFeedback(error instanceof Error ? error.message : "Could not save the nursery location."); throw error; }
    finally { locked.current = false; setSaving(false); }
  }
  return <View style={s.card}>
    <View style={[s.row, { gap: 10 }]}><View style={styles.icon}><Ionicons name="school-outline" size={23} color={C.green} /></View><View style={{ flex: 1 }}><Text style={s.eyebrow}>FINAL DESTINATION</Text><Text style={styles.title}>Nursery location</Text></View></View>
    <Text style={s.subtitle}>Save your current GPS position at the nursery, or choose its location on the map.</Text>
    {nursery ? <><Text selectable style={styles.coordinates}>{nursery.lat.toFixed(6)}, {nursery.lng.toFixed(6)}</Text><Text style={s.small}>Saved {new Date(nursery.updatedAt).toLocaleString()}</Text></> : <Text style={s.small}>No nursery location saved yet.</Text>}
    <Pressable accessibilityRole="button" disabled={saving || !driverId} onPress={() => { void save().catch(() => {}); }} style={[s.button, (saving || !driverId) && { opacity: 0.65 }]}>{saving ? <ActivityIndicator color={C.white} /> : <Text style={s.buttonText}>{nursery ? "Update nursery GPS location" : "Save nursery GPS location"}</Text>}</Pressable>
    <Pressable accessibilityRole="button" disabled={saving || !driverId} onPress={() => setPicking(true)} style={[styles.mapButton, (saving || !driverId) && { opacity: 0.65 }]}><Ionicons name="map-outline" size={20} color={C.green} /><Text style={styles.mapButtonText}>Choose on map</Text></Pressable>
    {feedback ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : styles.success}>{feedback}</Text> : null}
    {picking ? <LocationPicker title="Nursery location" initialLocation={nursery} nearbyLocation={nearbyLocation} onSave={save} onClose={() => setPicking(false)} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  icon: { width: 45, height: 45, backgroundColor: C.mint, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 20, color: C.ink, fontWeight: "800", marginTop: 5 },
  coordinates: { color: C.ink, fontSize: 16, fontWeight: "800", marginTop: 14 },
  success: { marginTop: 12, color: C.green, fontSize: 12, lineHeight: 19 },
  mapButton: { minHeight: 52, marginTop: 12, borderRadius: 17, backgroundColor: C.mint, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  mapButtonText: { color: C.green, fontWeight: "800", fontSize: 14 },
});
