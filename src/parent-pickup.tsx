import { Ionicons } from "@expo/vector-icons";
import { ref, set } from "firebase/database";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { currentGps } from "./current-gps";
import { db } from "./firebase";
import { isCoordinate } from "./location-data";
import { LocationPicker } from "./location-picker";
import { C, s } from "./theme";
import type { Coordinate, SavedLocation } from "./types";

type Props = {
  parentUid: string;
  parentName: string;
  routeId?: string;
  studentIds: string[];
  pickup?: SavedLocation;
  nearbyLocation?: Coordinate;
};

export function ParentPickup({ parentUid, parentName, routeId, studentIds, pickup, nearbyLocation }: Props) {
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);

  async function save(selected?: Coordinate) {
    if (locked.current) throw new Error("A location save is already in progress.");
    locked.current = true; setSaving(true); setFeedback(""); setFailed(false);
    try {
      if (!routeId || !parentUid) throw new Error({!routeId ? (
  <Text style={s.error}>
    Ask the nursery to assign a route before setting this child's pickup location.
  </Text>
) : null});
      if (selected && !isCoordinate(selected)) throw new Error("Choose a valid pickup location.");
      const point = selected ? { lat: selected.lat, lng: selected.lng, updatedAt: Date.now() } : await currentGps();
      await set(ref(db, `routePickupLocations/${routeId}/${parentUid}`), { ...point, parentName, routeId, studentIds });
      setFeedback("Pickup location saved. The driver can see it now.");
    } catch (error) {
      setFailed(true); setFeedback(error instanceof Error ? error.message : "Could not save the pickup location.");
      throw error;
    } finally { locked.current = false; setSaving(false); }
  }

  return <>
    <View style={styles.card}>
      <Ionicons name="location" size={42} color={C.orange} /><Text style={styles.title}>Set pickup location</Text>
      <Text style={[s.subtitle, { textAlign: "center" }]}>Use your current GPS location or choose a pickup point on the map. Your driver will see the saved point.</Text>
      <Pressable accessibilityRole="button" disabled={saving || !routeId} onPress={() => { void save().catch(() => {}); }} style={[s.button, styles.button, (saving || !routeId) && { opacity: 0.6 }]}>
        {saving ? <ActivityIndicator color={C.white} /> : <Text style={s.buttonText}>{pickup ? "Update current location" : "Use my current location"}</Text>}
      </Pressable>
      <Pressable accessibilityRole="button" disabled={saving || !routeId} onPress={() => setPicking(true)} style={[styles.mapButton, (saving || !routeId) && { opacity: 0.6 }]}>
        <Ionicons name="map-outline" size={20} color={C.green} /><Text style={styles.mapButtonText}>Choose on map</Text>
      </Pressable>
      {!routeId ? <Text style={s.error}>No route is assigned to this child.</Text> : null}
    </View>
    {pickup ? <View style={s.card}><Text style={s.eyebrow}>Saved pickup point</Text><Text style={styles.coordinates}>{pickup.lat.toFixed(6)}, {pickup.lng.toFixed(6)}</Text><Text style={s.small}>Updated {new Date(pickup.updatedAt).toLocaleString()}</Text></View> : null}
    {feedback ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : styles.success}>{feedback}</Text> : null}
    {picking ? <LocationPicker title="Pickup location" initialLocation={pickup} nearbyLocation={nearbyLocation} onSave={save} onClose={() => setPicking(false)} /> : null}
  </>;
}

const styles = StyleSheet.create({
  card: { alignItems: "center", backgroundColor: C.white, borderRadius: 26, padding: 24, borderWidth: 1, borderColor: C.line, marginTop: 12 },
  title: { fontSize: 23, fontWeight: "800", color: C.ink, marginTop: 12 },
  button: { width: "100%" },
  mapButton: { width: "100%", minHeight: 52, marginTop: 12, borderRadius: 17, backgroundColor: C.mint, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  mapButtonText: { color: C.green, fontWeight: "800", fontSize: 14 },
  coordinates: { fontSize: 16, fontWeight: "800", color: C.ink, marginTop: 8 },
  success: { color: C.green, fontSize: 12, lineHeight: 18, backgroundColor: C.mint, padding: 14, borderRadius: 14, marginTop: 12 },
});
