import { Ionicons } from "@expo/vector-icons";
import { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { isCoordinate } from "./location-data";
import { OpenStreetMap } from "./open-street-map";
import { C, s } from "./theme";
import type { Coordinate } from "./types";

type Props = {
  title: string;
  initialLocation?: Coordinate;
  nearbyLocation?: Coordinate;
  onSave: (point: Coordinate) => Promise<void>;
  onClose: () => void;
};

export function LocationPicker({ title, initialLocation, nearbyLocation, onSave, onClose }: Props) {
  const [selected, setSelected] = useState<Coordinate | undefined>(() => isCoordinate(initialLocation) ? initialLocation : undefined);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const [center] = useState(() => isCoordinate(initialLocation) ? initialLocation : isCoordinate(nearbyLocation) ? nearbyLocation : { lat: 6.9271, lng: 79.8612 });

  function choose(latitude: number, longitude: number) {
    if (locked.current) return;
    const point = { lat: latitude, lng: longitude };
    if (isCoordinate(point)) { setSelected(point); setError(""); }
  }

  function close() {
    if (!locked.current) onClose();
  }

  async function save() {
    if (locked.current || !isCoordinate(selected)) return;
    locked.current = true; setSaving(true); setError("");
    try {
      await onSave({ lat: selected.lat, lng: selected.lng });
      onClose();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save this location. Please try again.");
    } finally { locked.current = false; setSaving(false); }
  }

  return <Modal visible animationType="slide" onRequestClose={close}>
    <SafeAreaView style={s.safe}>
      <View style={styles.header}><View style={{ flex: 1 }}><Text style={s.eyebrow}>CHOOSE ON MAP</Text><Text style={styles.title}>{title}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Cancel location selection" disabled={saving} onPress={close} style={styles.close}><Ionicons name="close" size={25} color={C.ink} /></Pressable></View>
      <Text style={styles.hint}>Tap the map to place a pin. Drag the pin to adjust it.</Text>
      <View style={styles.map}>
        <OpenStreetMap style={StyleSheet.absoluteFill} initialCenter={{ latitude: center.lat, longitude: center.lng }} initialZoom={15}
          onPress={point => choose(point.latitude, point.longitude)} onMarkerDragEnd={(_, point) => choose(point.latitude, point.longitude)}
          markers={selected ? [{ id: "selected", coordinate: { latitude: selected.lat, longitude: selected.lng }, draggable: !saving, color: C.orange, title }] : []} />
      </View>
      <View style={styles.footer}>
        <Text style={s.small}>{selected ? `${selected.lat.toFixed(6)}, ${selected.lng.toFixed(6)}` : "Choose a point on the map to continue."}</Text>
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: saving || !selected, busy: saving }} disabled={saving || !selected} onPress={save} style={[s.button, (!selected || saving) && { opacity: 0.6 }]}>
          {saving ? <ActivityIndicator color={C.white} /> : <Text style={s.buttonText}>Save this location</Text>}
        </Pressable>
        <Pressable accessibilityRole="button" disabled={saving} onPress={close} style={styles.cancel}><Text style={styles.cancelText}>Cancel</Text></Pressable>
      </View>
    </SafeAreaView>
  </Modal>;
}

const styles = StyleSheet.create({
  header: { padding: 20, flexDirection: "row", alignItems: "center", gap: 12 },
  title: { fontSize: 23, fontWeight: "800", color: C.ink, marginTop: 6 },
  close: { padding: 10, borderRadius: 14, backgroundColor: C.white },
  hint: { paddingHorizontal: 20, paddingBottom: 14, color: C.muted, fontSize: 13, lineHeight: 20 },
  map: { flex: 1, minHeight: 150 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8, backgroundColor: C.white },
  cancel: { alignItems: "center", padding: 13 },
  cancelText: { color: C.muted, fontWeight: "700" },
});
