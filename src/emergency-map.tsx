import { Ionicons } from "@expo/vector-icons";
import { onValue, ref } from "firebase/database";
import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { EmergencyAlert } from "./emergency-data";
import { db } from "./firebase";
import { isSavedLocation } from "./location-data";
import type { MapHandle, MapMarker } from "./map-model";
import { OpenStreetMap } from "./open-street-map";
import { C, s } from "./theme";
import type { SavedLocation } from "./types";

export function EmergencyMap({ alert, onClose }: { alert: EmergencyAlert; onClose: () => void }) {
  const [live, setLive] = useState<SavedLocation>();
  const [nursery, setNursery] = useState<SavedLocation>();
  const [error, setError] = useState("");
  const map = useRef<MapHandle>(null);
  const location = isSavedLocation(alert.location) ? alert.location : undefined;
  useEffect(() => {
    setLive(undefined); setNursery(undefined); setError("");
    const failed = () => setError("Some map locations could not be loaded. Check your connection and location access.");
    const off = [onValue(ref(db, `liveLocations/${alert.driverId}`), snapshot => setLive(isSavedLocation(snapshot.val()) ? snapshot.val() : undefined), failed), onValue(ref(db, `nurseryLocations/${alert.driverId}`), snapshot => setNursery(isSavedLocation(snapshot.val()) ? snapshot.val() : undefined), failed)];
    return () => off.forEach(stop => stop());
  }, [alert.driverId]);
  const coordinates = [location, live, nursery].filter((point): point is SavedLocation => Boolean(point)).map(point => ({ latitude: point.lat, longitude: point.lng }));
  const fit = () => { if (coordinates.length) map.current?.fitToCoordinates(coordinates, { edgePadding: { top: 60, bottom: 60, left: 50, right: 50 }, animated: true }); };
  useEffect(() => {
    const points = [location, live, nursery].filter((point): point is SavedLocation => Boolean(point)).map(point => ({ latitude: point.lat, longitude: point.lng }));
    if (points.length) map.current?.fitToCoordinates(points, { edgePadding: { top: 60, bottom: 60, left: 50, right: 50 }, animated: true });
  }, [location, live, nursery]);
  const centre = coordinates[0] || { latitude: 6.9271, longitude: 79.8612 };
  const markers: MapMarker[] = [];
  if (location) markers.push({ id: "emergency", coordinate: { latitude: location.lat, longitude: location.lng }, title: "Location sent with emergency", description: `Captured ${new Date(location.updatedAt).toLocaleTimeString()}`, color: "#D94D43" });
  if (live) markers.push({ id: "bus", coordinate: { latitude: live.lat, longitude: live.lng }, title: "Latest shared bus location", description: `Updated ${new Date(live.updatedAt).toLocaleTimeString()}`, kind: "bus", animationDuration: 1200 });
  if (nursery) markers.push({ id: "nursery", coordinate: { latitude: nursery.lat, longitude: nursery.lng }, title: "Nursery destination", kind: "nursery" });
  return <SafeAreaView style={s.safe}>
    <View style={styles.header}><View style={{ flex: 1 }}><Text style={[s.eyebrow, { color: "#C84C42" }]}>EMERGENCY LOCATION</Text><Text style={styles.title}>{alert.driverName || "Driver"}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close emergency map" onPress={onClose} style={styles.close}><Ionicons name="close" size={25} color={C.ink} /></Pressable></View>
    <View style={{ flex: 1 }}><OpenStreetMap ref={map} style={StyleSheet.absoluteFill} initialCenter={centre} initialZoom={14} onMapReady={fit} markers={markers} />{!location && !live ? <View pointerEvents="none" style={styles.noLocation}><Text style={s.itemTitle}>Driver location is not available yet</Text><Text style={s.small}>The bus marker appears when the driver shares GPS.</Text></View> : null}</View>
    <ScrollView style={styles.details} contentContainerStyle={{ padding: 20 }}><Text style={styles.message}>{alert.message}</Text><Text style={s.small}>Alert sent {new Date(alert.createdAt).toLocaleString()}</Text>{location ? <Text style={s.small}>Red: location sent with alert · Blue: latest bus position · Green: nursery</Text> : <Text style={s.small}>This alert did not include GPS. Blue shows the latest shared bus position.</Text>}{error ? <Text style={s.error}>{error}</Text> : null}</ScrollView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  header: { padding: 20, flexDirection: "row", alignItems: "center", gap: 10 }, title: { fontSize: 23, fontWeight: "800", color: C.ink, marginTop: 5 },
  close: { width: 44, height: 44, borderRadius: 15, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  details: { flexGrow: 0, maxHeight: 220, backgroundColor: C.white }, message: { color: C.ink, fontSize: 14, lineHeight: 22, fontWeight: "600" },
  noLocation: { position: "absolute", top: 20, left: 20, right: 20, backgroundColor: C.white, borderRadius: 18, padding: 16 },
});
