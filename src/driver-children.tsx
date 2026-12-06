import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { BoardingStatus } from "./boarding-status";
import type { AssignedStudent } from "./boarding-match";
import { resetStudentBoarding } from "./student-boarding";
import { C, s } from "./theme";

type Filter = "all" | "waiting" | "boarded";

export function DriverChildren({ students, driverId, loading, error, onScan, absentCount = 0 }: {
  students: AssignedStudent[]; driverId: string; loading: boolean; error: string; onScan: () => void; absentCount?: number;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [resetting, setResetting] = useState("");
  const [feedback, setFeedback] = useState("");
  const [failed, setFailed] = useState(false);
  const boarded = students.filter(child => child.status === "boarded").length;
  const waiting = students.length - boarded;
  const visible = students.filter(child => filter === "all" || (child.status || "waiting") === filter);

  async function reset(child: AssignedStudent) {
    if (resetting) return;
    setResetting(child.firebaseKey); setFeedback(""); setFailed(false);
    try { await resetStudentBoarding(child, driverId); setFeedback(`${child.name} is waiting for the next boarding scan.`); }
    catch (e) { setFailed(true); setFeedback(e instanceof Error ? e.message : "Could not reset boarding. Please try again."); }
    finally { setResetting(""); }
  }

  return <>
    <Text style={s.eyebrow}>YOUR RIDERS</Text><Text style={styles.title}>Available children</Text><Text style={s.subtitle}>Check in each child with their parent&apos;s student pass.</Text>
    {absentCount > 0 ? <Text style={s.small}>{absentCount} {absentCount === 1 ? "child is" : "children are"} marked absent today and excluded from this list.</Text> : null}
    <View style={styles.summary}>
      <View style={styles.stat}><Text style={styles.number}>{students.length}</Text><Text style={styles.statLabel}>Available</Text></View>
      <View style={[styles.stat, { backgroundColor: C.mint }]}><Text style={styles.number}>{boarded}</Text><Text style={styles.statLabel}>Boarded</Text></View>
      <View style={[styles.stat, { backgroundColor: C.softOrange }]}><Text style={styles.number}>{waiting}</Text><Text style={styles.statLabel}>Waiting</Text></View>
    </View>
    <Pressable accessibilityRole="button" disabled={!driverId || loading || Boolean(error) || !students.length} style={[s.button, styles.scan, (!driverId || loading || Boolean(error) || !students.length) && { opacity: 0.5 }]} onPress={onScan}><Ionicons name="qr-code-outline" size={21} color={C.white} /><Text style={s.buttonText}>Scan student QR</Text></Pressable>
    <View style={styles.filters}>{([ ["all", "All", students.length], ["waiting", "Waiting", waiting], ["boarded", "Boarded", boarded] ] as const).map(([key, label, count]) => <Pressable accessibilityRole="tab" accessibilityState={{ selected: filter === key }} onPress={() => setFilter(key)} key={key} style={[styles.filter, filter === key && styles.filterOn]}><Text style={[styles.filterText, filter === key && { color: C.white }]}>{label} ({count})</Text></Pressable>)}</View>
    {error ? <Text style={s.error}>{error}</Text> : null}
    {feedback ? <Text accessibilityLiveRegion="polite" style={failed ? s.error : styles.success}>{feedback}</Text> : null}
    {loading ? <ActivityIndicator color={C.green} style={{ marginTop: 24 }} /> : !error && !visible.length ? <View style={[s.card, s.empty]}><Ionicons name="people-outline" size={38} color={C.muted} /><Text style={styles.emptyTitle}>{!students.length ? absentCount ? "No children travelling today" : "No available children" : filter === "boarded" ? "No children boarded yet" : "All children have boarded"}</Text><Text style={[s.subtitle, { textAlign: "center" }]}>{!students.length ? absentCount ? "Your children are marked absent today. They return when marked present or on the next school day." : "The nursery needs to assign children and activate their parent access." : (filter === "boarded"
  ? "Switch to Waiting to see children ready for QR check-in."
  : "Switch to All to see the full list.")}</Text></View> : visible.map(child => <View key={child.firebaseKey} style={s.card}>
      <View style={styles.child}><View style={s.itemIcon}><Text style={styles.initial}>{child.name?.[0]?.toUpperCase() || "S"}</Text></View><View style={{ flex: 1 }}><Text style={s.itemTitle}>{child.name}</Text><Text style={s.itemSub}>{child.className} · {child.id}</Text></View></View>
      <View style={styles.actions}><BoardingStatus status={child.status} />{child.status === "boarded" ? <Pressable accessibilityRole="button" accessibilityLabel={`Mark ${child.name} waiting for the next trip`} disabled={Boolean(resetting)} onPress={() => reset(child)} style={styles.reset}>{resetting === child.firebaseKey ? <ActivityIndicator size="small" color={C.green} /> : <><Ionicons name="refresh-outline" size={14} color={C.green} /><Text style={styles.resetText}>Mark waiting</Text></>}</Pressable> : <Text style={styles.waitingHint}>Ready for QR check-in</Text>}</View>
    </View>)}
  </>;
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: "800", color: C.ink, marginTop: 8, letterSpacing: -0.7 },
  summary: { flexDirection: "row", gap: 10, marginTop: 20 },
  stat: { flex: 1, padding: 16, backgroundColor: C.white, borderRadius: 20, borderWidth: 1, borderColor: C.line },
  number: { fontSize: 27, fontWeight: "800", color: C.green },
  statLabel: { color: C.muted, fontSize: 11, marginTop: 4 },
  scan: { flexDirection: "row", gap: 9 },
  filters: { flexDirection: "row", gap: 8, marginTop: 20 },
  filter: { flex: 1, alignItems: "center", justifyContent: "center", minHeight: 44, paddingVertical: 10, paddingHorizontal: 5, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.white },
  filterOn: { backgroundColor: C.green, borderColor: C.green },
  filterText: { color: C.ink, fontSize: 11, fontWeight: "700" },
  child: { flexDirection: "row", alignItems: "center" },
  initial: { color: C.green, fontWeight: "800", fontSize: 19 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 16, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.line },
  reset: { flexDirection: "row", alignItems: "center", gap: 5, minHeight: 44, paddingHorizontal: 7 },
  resetText: { color: C.green, fontSize: 11, fontWeight: "700" },
  waitingHint: { color: C.muted, fontSize: 11 },
  success: { marginTop: 12, padding: 14, borderRadius: 14, backgroundColor: C.mint, color: C.green, fontSize: 12, lineHeight: 19 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: C.ink, marginTop: 12, textAlign: "center" },
});
