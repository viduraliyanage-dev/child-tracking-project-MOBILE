import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { commandScript, isLatLng, mapData, mapEvent, tileSettings, type LatLng, type MapCommand, type MapHandle, type MapLine, type MapMarker } from "./map-model";
import { mapDocument } from "./open-map-document";
import { C } from "./theme";

export type OpenStreetMapProps = {
  markers: MapMarker[];
  lines?: MapLine[];
  initialCenter?: LatLng;
  initialZoom?: number;
  style?: StyleProp<ViewStyle>;
  onMapReady?: () => void;
  onPanDrag?: () => void;
  onPress?: (coordinate: LatLng) => void;
  onMarkerDragEnd?: (id: string, coordinate: LatLng) => void;
};
const EMPTY_LINES: MapLine[] = [];
const tiles = tileSettings(process.env.EXPO_PUBLIC_MAP_TILE_URL, process.env.EXPO_PUBLIC_MAP_ATTRIBUTION);

function openAttribution(url: string) {
  if (url.startsWith("https://")) void Linking.openURL(url).catch(() => {});
}

export const OpenStreetMap = forwardRef<MapHandle, OpenStreetMapProps>(function OpenStreetMap({
  markers, lines = EMPTY_LINES, initialCenter, initialZoom, style, onMapReady, onPanDrag, onPress, onMarkerDragEnd,
}, ref) {
  const web = useRef<WebView>(null);
  const ready = useRef(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [generation, setGeneration] = useState(0);
  // Stable source: GPS updates only send data; they never reload the map page.
  const [source] = useState(() => ({ html: mapDocument({ center: initialCenter, zoom: initialZoom, tileUrl: tiles.url, attribution: tiles.attribution }) }));
  const data = JSON.stringify(mapData(markers, lines));
  const lastCamera = useRef<Exclude<MapCommand, { type: "data" }> | undefined>(undefined);
  const send = useCallback((command: MapCommand) => {
    if (ready.current) web.current?.injectJavaScript(commandScript(command));
  }, []);

  useImperativeHandle(ref, () => ({
    animateCamera: (camera, options) => {
      if (!isLatLng(camera.center)) return;
      const command = { type: "camera" as const, camera, duration: options?.duration };
      lastCamera.current = command; send(command);
    },
    fitToCoordinates: (coordinates, options) => {
      const valid = coordinates.filter(isLatLng);
      if (!valid.length) return;
      const command = { type: "fit" as const, coordinates: valid, options };
      lastCamera.current = command; send(command);
    },
  }), [send]);

  useEffect(() => { send({ type: "data", data: JSON.parse(data) }); }, [data, send]);
  useEffect(() => {
    const timeout = setTimeout(() => {
      if (!ready.current) { setLoading(false); setFailed(true); }
    }, 15000);
    return () => clearTimeout(timeout);
  }, [generation]);

  function message(event: WebViewMessageEvent) {
    const value = mapEvent(event.nativeEvent.data);
    if (!value) return;
    if (value.type === "ready") {
      ready.current = true; setLoading(false); setFailed(false);
      send({ type: "data", data: JSON.parse(data) });
      if (lastCamera.current) send(lastCamera.current);
      onMapReady?.();
    } else if (value.type === "gesture") onPanDrag?.();
    else if (value.type === "tap") onPress?.(value.coordinate);
    else if (value.type === "drag" && markers.some(marker => marker.id === value.id && marker.draggable)) onMarkerDragEnd?.(value.id, value.coordinate);
  }
  function failure() { ready.current = false; setLoading(false); setFailed(true); }
  function retry() { ready.current = false; setFailed(false); setLoading(true); setGeneration(value => value + 1); }

  return <View style={[styles.container, style]}>
    <WebView key={generation} ref={web} source={source} style={styles.web}
      originWhitelist={["*"]} javaScriptEnabled domStorageEnabled cacheEnabled cacheMode="LOAD_DEFAULT"
      applicationNameForUserAgent="IlamaPreschool/1.0 (com.viduraliyanage2004.littleroutesmobile)"
      mixedContentMode="never" thirdPartyCookiesEnabled={false} allowsLinkPreview={false}
      scrollEnabled={false} bounces={false} overScrollMode="never" setBuiltInZoomControls={false}
      onMessage={message} onError={failure} onRenderProcessGone={failure} onContentProcessDidTerminate={failure}
      onShouldStartLoadWithRequest={request => {
        if (request.url === "about:blank" || request.url.startsWith("about:blank#") || request.url.startsWith("data:text/html")) return true;
        openAttribution(request.url); return false;
      }} onOpenWindow={event => openAttribution(event.nativeEvent.targetUrl)} />
    {loading && !failed ? <View style={styles.status} pointerEvents="none"><ActivityIndicator color={C.green} /><Text style={styles.message}>Loading map…</Text></View> : null}
    {failed ? <View style={styles.status} accessibilityRole="alert"><Text style={styles.title}>Map could not open</Text><Text style={styles.message}>Please try again.</Text><Pressable accessibilityRole="button" onPress={retry} style={styles.retry}><Text style={styles.retryText}>Retry map</Text></Pressable></View> : null}
  </View>;
});

const styles = StyleSheet.create({
  container: { overflow: "hidden", backgroundColor: "#e8eeeb" }, web: { flex: 1, backgroundColor: "#e8eeeb" },
  status: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", backgroundColor: "#e8eeeb", padding: 24, gap: 10 },
  title: { color: C.ink, fontSize: 17, fontWeight: "800" }, message: { color: C.muted, fontSize: 13, textAlign: "center" },
  retry: { backgroundColor: C.green, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 }, retryText: { color: C.white, fontWeight: "800" },
});
