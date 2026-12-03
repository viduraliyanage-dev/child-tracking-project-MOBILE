import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import type { DriverPickup } from "./driver-pickups";
import { isCoordinate } from "./location-data";
import type { MapHandle, MapMarker } from "./map-model";
import { OpenStreetMap } from "./open-street-map";
import { C } from "./theme";
import type { LiveLocation, NurseryLocation, SavedLocation } from "./types";

type Props = { live?: LiveLocation; pickups: DriverPickup[]; routePoints: SavedLocation[]; nursery?: NurseryLocation };

export function DriverMap({ live, pickups, routePoints, nursery }: Props) {
  const map = useRef<MapHandle>(null);
  const [ready, setReady] = useState(false);
  const markers: MapMarker[] = [
    ...routePoints.filter(isCoordinate).map((point, index) => ({ id: `route-${point.updatedAt}-${index}`, coordinate: { latitude: point.lat, longitude: point.lng }, title: `Route point ${index + 1}`, kind: "route" as const, color: C.green })),
    ...pickups.filter(isCoordinate).map(pickup => ({
      id: `pickup-${pickup.parentUid}`, coordinate: { latitude: pickup.lat, longitude: pickup.lng },
      title: pickup.parentName || "Pickup point", label: pickup.studentNames.join("\n"),
      description: `${pickup.studentNames.join(", ")}\n${pickup.studentIds.length} ${pickup.studentIds.length === 1 ? "child" : "children"} waiting`, color: C.orange,
    })),
  ];
  if (isCoordinate(nursery)) markers.push({ id: "nursery", coordinate: { latitude: nursery.lat, longitude: nursery.lng }, title: "Nursery destination", kind: "nursery" });
  if (isCoordinate(live)) markers.push({ id: "bus", coordinate: { latitude: live.lat, longitude: live.lng }, title: "Your bus", kind: "bus", animationDuration: 1200 });
  const route = routePoints.filter(isCoordinate).map(point => ({ latitude: point.lat, longitude: point.lng }));
  // Value comparison avoids fitting again just because a timer re-rendered.
  const coordinates = JSON.stringify(markers.map(marker => marker.coordinate));
  const fit = useCallback(() => {
    if (ready) map.current?.fitToCoordinates(JSON.parse(coordinates), { edgePadding: { top: 80, right: 70, bottom: 50, left: 70 }, animated: true });
  }, [ready, coordinates]);
  useEffect(fit, [fit]);

  return <OpenStreetMap ref={map} style={StyleSheet.absoluteFill} initialZoom={13} markers={markers}
    lines={[{ id: "route", coordinates: route, color: C.green, width: 4 }]} onMapReady={() => setReady(true)} />;
}
