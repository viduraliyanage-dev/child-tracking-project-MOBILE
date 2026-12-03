import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { isCoordinate, type BusLocation } from "./location-data";
import { DEFAULT_CENTER, isLatLng, type LatLng, type MapHandle, type MapMarker } from "./map-model";
import { OpenStreetMap } from "./open-street-map";
import { C, s } from "./theme";
import type { Coordinate } from "./types";

type Props = { live?: BusLocation; trail: LatLng[]; routePoints: LatLng[]; pickup?: Coordinate; nursery?: Coordinate; full?: boolean; suspended?: boolean };

export function ParentLiveMap({ live, trail, routePoints, pickup, nursery, full = false, suspended = false }: Props) {
  const map = useRef<MapHandle>(null);
  const [ready, setReady] = useState(false);
  const [following, setFollowing] = useState(true);
  const focused = useRef(false);
  const bus = isCoordinate(live) ? live : undefined;
  const latitude = bus?.lat, longitude = bus?.lng;
  const hasBus = bus !== undefined;
  const [initialCenter] = useState(() => bus ? { latitude: bus.lat, longitude: bus.lng } : DEFAULT_CENTER);
  const markers: MapMarker[] = routePoints.filter(isLatLng).map((coordinate, index) => ({ id: `route-${index}`, coordinate, title: `Route point ${index + 1}`, kind: "route", color: C.green }));
  if (isCoordinate(nursery)) markers.push({ id: "nursery", coordinate: { latitude: nursery.lat, longitude: nursery.lng }, title: "Nursery destination", kind: "nursery" });
  if (isCoordinate(pickup)) markers.push({ id: "pickup", coordinate: { latitude: pickup.lat, longitude: pickup.lng }, title: "Your pickup point", color: C.orange });
  if (bus) markers.push({ id: "bus", coordinate: { latitude: bus.lat, longitude: bus.lng }, title: "School bus", kind: "bus", animationDuration: 1200,
    description: bus.sharing ? `${bus.speed} km/h` : `Last saved location: ${new Date(bus.updatedAt).toLocaleTimeString()}` });
  const coordinates = JSON.stringify([...markers.map(marker => marker.coordinate), ...trail.filter(isLatLng)]);

  const focusBus = useCallback(() => {
    if (!ready || suspended || latitude === undefined || longitude === undefined) return;
    map.current?.animateCamera({ center: { latitude, longitude }, ...(!focused.current ? { zoom: 16 } : {}) }, { duration: 1200 });
    focused.current = true;
  }, [ready, suspended, latitude, longitude]);
  useEffect(() => { if (following) focusBus(); }, [following, focusBus]);
  const overview = useCallback(() => {
    if (ready && !suspended) map.current?.fitToCoordinates(JSON.parse(coordinates), { edgePadding: { top: 65, right: 50, bottom: 85, left: 50 }, animated: true });
  }, [ready, suspended, coordinates]);
  useEffect(() => { if (!hasBus && following) overview(); }, [hasBus, following, overview]);

  return <View style={full ? StyleSheet.absoluteFill : s.map}>
    <OpenStreetMap ref={map} style={StyleSheet.absoluteFill} initialCenter={initialCenter} initialZoom={16}
      markers={markers} lines={[
        { id: "trail", coordinates: trail, color: C.blue, width: 5 },
        { id: "route", coordinates: routePoints, color: C.green, width: 4, dashed: true },
      ]} onMapReady={() => { focused.current = false; setReady(true); }} onPanDrag={() => setFollowing(false)} />
    <View style={styles.controls}>
      <Pressable accessibilityRole="button" accessibilityLabel="Show full route" onPress={() => { setFollowing(false); overview(); }} style={styles.control}>
        <Ionicons name="map-outline" size={18} color={C.ink} /><Text style={styles.controlText}>View route</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Focus on bus and follow GPS updates" accessibilityState={{ selected: following, disabled: !hasBus }}
        disabled={!hasBus} onPress={() => { focused.current = false; if (following) focusBus(); else setFollowing(true); }} style={[styles.control, following && hasBus && styles.controlOn, !hasBus && { opacity: 0.6 }]}>
        <Ionicons name="locate" size={18} color={following && hasBus ? C.white : C.green} /><Text style={[styles.controlText, following && hasBus && { color: C.white }]}>{following && hasBus ? "Following bus" : "Follow bus"}</Text>
      </Pressable>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  controls: { position: "absolute", bottom: 40, left: 12, right: 12, flexDirection: "row", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" },
  control: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, elevation: 3 },
  controlOn: { backgroundColor: C.green, borderColor: C.green }, controlText: { color: C.ink, fontSize: 11, fontWeight: "800" },
});
