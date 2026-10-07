import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { boardStudent, type BoardingResult } from "./student-boarding";
import { C, s } from "./theme";

export function StudentScanner({ driverId, onClose }: { driverId: string; onClose: () => void }) {
  const [permission, requestPermission] = useCameraPermissions();
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BoardingResult>();
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState("");
  const [torch, setTorch] = useState(false);
  const [cameraKey, setCameraKey] = useState(0);
  const locked = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    const subscription = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => { mounted.current = false; subscription.remove(); };
  }, []);

  async function scan({ data }: BarcodeScanningResult) {
    if (locked.current || !foreground) return;
    locked.current = true;
    setBusy(true); setError("");
    try {
      const next = await boardStudent(data, driverId);
      if (mounted.current) setResult(next);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : "Could not save boarding. Check your connection and try again.");
    } finally { if (mounted.current) setBusy(false); }
  }

  function scanNext() {
    setResult(undefined); setError(""); locked.current = false;
  }

  async function allowCamera() {
    try {
      if (permission?.canAskAgain === false) await Linking.openSettings();
      else await requestPermission();
    } catch { setCameraError("Camera permission could not be opened. Enable it in your phone settings."); }
  }

  return <SafeAreaView style={s.safe}>
    <View style={styles.header}><View><Text style={s.eyebrow}>STUDENT CHECK-IN</Text><Text style={styles.title}>Scan & board</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close QR scanner" onPress={onClose} style={styles.close}><Ionicons name="close" size={24} color={C.ink} /></Pressable></View>
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.description}>Scan the student pass in the parent&apos;s Profile. A matching active child will be marked as boarded.</Text>
      {!permission ? <View style={styles.permission}><ActivityIndicator color={C.green} /></View> : !permission.granted ? <View style={styles.permission}>
        <Ionicons name="camera-outline" size={44} color={C.green} /><Text style={styles.permissionTitle}>Allow camera access</Text><Text style={styles.description}>Your camera reads student QR codes for boarding.</Text><Pressable style={s.button} onPress={allowCamera}><Text style={s.buttonText}>{permission.canAskAgain ? "Enable camera" : "Open phone settings"}</Text></Pressable>
      </View> : !result && !error ? <>
        <View style={styles.cameraFrame}>
          {foreground && !result && !error && !cameraError && <CameraView key={cameraKey} style={StyleSheet.absoluteFill} facing="back" autofocus="on" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={busy ? undefined : scan} onMountError={() => setCameraError("The camera could not start. Close other camera apps and try again.")} />}
          <View pointerEvents="none" style={styles.overlay}><View style={styles.scanBox} /><Text style={styles.scanHint}>{busy ? "Saving boarding…" : "Place the student QR code inside the frame"}</Text>{busy && <ActivityIndicator color={C.white} style={{ marginTop: 12 }} />}</View>
          <Pressable accessibilityRole="button" accessibilityLabel={torch ? "Turn torch off" : "Turn torch on"} style={styles.torch} onPress={() => setTorch(!torch)}><Ionicons name={torch ? "flash" : "flash-outline"} size={21} color={C.white} /></Pressable>
        </View>
      </> : null}
      {cameraError ? <View style={s.card}><Text style={s.error}>{cameraError}</Text><Pressable style={s.button} onPress={() => { setCameraError(""); setCameraKey(key => key + 1); }}><Text style={s.buttonText}>Retry camera</Text></Pressable></View> : null}
      {result ? <View accessibilityLiveRegion="polite" style={styles.result}>
        <View style={styles.resultIcon}><Ionicons name="checkmark-circle" size={36} color={C.green} /></View>
        <Text style={styles.resultTitle}>{result.alreadyBoarded ? "Already boarded" : "Boarded successfully"}</Text>
        <Text style={styles.studentName}>{result.student.name}</Text><Text style={styles.description}>{result.student.className} · Student ID {result.student.id}</Text><Text style={styles.resultNote}>{result.alreadyBoarded ? "This child has already been checked in." : "Boarding is saved and visible to the parent."}</Text>
        <Pressable style={[s.button, { alignSelf: "stretch" }]} onPress={scanNext}><Text style={s.buttonText}>Scan next child</Text></Pressable>
      </View> : error ? <View accessibilityLiveRegion="polite" style={s.card}><Text style={styles.errorTitle}>Check-in unsuccessful</Text><Text style={s.error}>{error}</Text><Pressable style={s.button} onPress={scanNext}><Text style={s.buttonText}>Scan again</Text></Pressable></View> : <View style={styles.note}><Ionicons name="shield-checkmark-outline" size={17} color={C.green} /><Text style={styles.noteText}>Only active children assigned to you can board.</Text></View>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  header: { padding: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  title: { fontSize: 27, fontWeight: "800", color: C.ink, marginTop: 7, letterSpacing: -0.7 },
  close: { width: 44, height: 44, backgroundColor: C.white, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  description: { fontSize: 13, lineHeight: 21, color: C.muted, marginTop: 8 },
  permission: { padding: 30, marginTop: 20, backgroundColor: C.white, borderRadius: 24, alignItems: "center" },
  permissionTitle: { fontSize: 20, fontWeight: "800", color: C.ink, marginTop: 16 },
  cameraFrame: { height: 300, marginTop: 20, borderRadius: 26, overflow: "hidden", backgroundColor: C.navy },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center" },
  scanBox: { width: 200, height: 200, borderWidth: 3, borderColor: C.yellow, borderRadius: 22, backgroundColor: "transparent" },
  scanHint: { fontSize: 11, color: C.white, backgroundColor: "#133E3BCC", padding: 8, borderRadius: 8, marginTop: 12, textAlign: "center" },
  torch: { position: "absolute", top: 14, right: 14, backgroundColor: "#133E3BCC", width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  result: { marginTop: 18, borderWidth: 1, borderColor: "#BBDCCD", padding: 22, borderRadius: 24, backgroundColor: C.white, alignItems: "center" },
  resultIcon: { backgroundColor: C.mint, width: 62, height: 62, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  resultTitle: { color: C.green, fontSize: 21, fontWeight: "800", marginTop: 16 },
  studentName: { color: C.ink, fontSize: 18, fontWeight: "800", marginTop: 10, textAlign: "center" },
  resultNote: { color: C.muted, fontSize: 12, lineHeight: 19, textAlign: "center", marginTop: 8 },
  errorTitle: { color: "#B4493D", fontSize: 17, fontWeight: "800" },
  note: { flexDirection: "row", gap: 8, alignItems: "center", marginTop: 20 },
  noteText: { flex: 1, fontSize: 12, color: C.muted, lineHeight: 18 },
});
