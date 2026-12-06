import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { C, s } from "./theme";
import { BoardingStatus } from "./boarding-status";
import { isStudentAbsent } from "./attendance";
import { useCurrentTime } from "./use-current-time";
import type { Student } from "./types";

export function StudentPass({ student }: { student: Student }) {
  const [expanded, setExpanded] = useState(false);
  const now = useCurrentTime();
  const { width } = useWindowDimensions();
  const size = Math.max(120, Math.min(240, width - 112));
  const hasId = typeof student.id === "string" && student.id.trim().length > 0;
  const identity = <>
    <Text style={styles.name}>{student.name}</Text>
    <Text style={styles.className}>{student.className || "Class not assigned"}</Text>
  </>;
  return <View style={styles.card}>
    <View style={styles.top}>
      <View style={styles.icon}><Ionicons name="school-outline" size={20} color={C.green} /></View>
      <View style={{ flex: 1 }}><Text style={styles.eyebrow}>ILAMA PRESCHOOL</Text><Text style={styles.heading}>Student pass</Text></View>
      <Ionicons name="qr-code-outline" size={22} color={C.green} />
    </View>
    <View style={styles.body}>
      {identity}
      <View style={{ marginTop: 12 }}><BoardingStatus status={student.status} absent={isStudentAbsent(student, now)} /></View>
      {hasId ? <Pressable onPress={() => setExpanded(true)} accessibilityRole="button" accessibilityLabel={`Enlarge QR code for ${student.name}, student ID ${student.id}`} style={styles.qr}>
        <QRCode value={student.id} size={Math.min(176, size)} color="#102B29" backgroundColor="#FFFFFF" quietZone={16} ecl="M" />
      </Pressable> : <Text style={s.error}>A student ID is needed to generate this pass.</Text>}
      <Text style={styles.idLabel}>STUDENT ID</Text>
      <Text selectable style={styles.id}>{student.id || "Not assigned"}</Text>
      {hasId && <View style={styles.hint}><Ionicons name="scan-outline" size={15} color={C.muted} /><Text style={styles.hintText}>Show this code to your driver at boarding. Tap to enlarge.</Text></View>}
    </View>
    <View style={styles.footer}><Ionicons name="shield-checkmark-outline" size={16} color={C.green} /><Text style={styles.footerText}>Linked to your parent account</Text></View>
    <Modal visible={expanded} animationType="slide" onRequestClose={() => setExpanded(false)}>
      <SafeAreaView style={s.safe}>
        <View style={styles.modalHeader}><Text style={styles.heading}>Student pass</Text><Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel="Close student pass" style={styles.close}><Ionicons name="close" size={24} color={C.ink} /></Pressable></View>
        <ScrollView contentContainerStyle={styles.modalBody}>
          <View style={styles.modalIcon}><Ionicons name="school-outline" size={32} color={C.green} /></View>
          {identity}
          {hasId && <View style={styles.qr}><QRCode value={student.id} size={size} color="#102B29" backgroundColor="#FFFFFF" quietZone={16} ecl="M" /></View>}
          <Text style={styles.idLabel}>STUDENT ID</Text><Text selectable style={styles.id}>{student.id}</Text>
          <Text style={styles.caption}>Scanning this code shows the student ID above.</Text>
          <Pressable onPress={() => setExpanded(false)} style={[s.button, { alignSelf: "stretch" }]}><Text style={s.buttonText}>Done</Text></Pressable>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  </View>;
}

const styles = StyleSheet.create({
  card: { marginTop: 16, borderRadius: 26, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, overflow: "hidden" },
  top: { padding: 18, flexDirection: "row", gap: 12, alignItems: "center", backgroundColor: C.mint },
  icon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  eyebrow: { fontSize: 9, fontWeight: "800", letterSpacing: 1.6, color: C.green },
  heading: { fontSize: 17, fontWeight: "800", color: C.ink, marginTop: 3 },
  body: { padding: 22, alignItems: "center" },
  name: { fontSize: 23, fontWeight: "800", color: C.ink, textAlign: "center", letterSpacing: -0.5 },
  className: { fontSize: 13, color: C.muted, marginTop: 6, textAlign: "center" },
  qr: { marginTop: 22, padding: 4, backgroundColor: "#FFFFFF", borderRadius: 18, borderWidth: 1, borderColor: C.line },
  idLabel: { fontSize: 9, fontWeight: "800", letterSpacing: 1.8, color: C.muted, marginTop: 18 },
  id: { fontSize: 19, fontWeight: "800", color: C.ink, marginTop: 5, letterSpacing: 1, textAlign: "center" },
  hint: { flexDirection: "row", gap: 6, alignItems: "center", marginTop: 14 },
  hintText: { fontSize: 11, color: C.muted },
  footer: { borderTopWidth: 1, borderTopColor: C.line, padding: 14, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  footerText: { fontSize: 11, fontWeight: "600", color: C.green },
  modalHeader: { padding: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  close: { width: 44, height: 44, borderRadius: 16, backgroundColor: C.white, alignItems: "center", justifyContent: "center" },
  modalBody: { flexGrow: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32, paddingBottom: 32 },
  modalIcon: { width: 70, height: 70, borderRadius: 24, backgroundColor: C.mint, justifyContent: "center", alignItems: "center", marginBottom: 24 },
  caption: { fontSize: 13, lineHeight: 20, color: C.muted, textAlign: "center", marginTop: 16 },
});
