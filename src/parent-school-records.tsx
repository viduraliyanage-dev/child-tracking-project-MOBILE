import { useEffect, useState } from "react";
import { onValue, ref } from "firebase/database";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "./auth";
import { db } from "./firebase";
import { C, s } from "./theme";
import type { AssignedStudent } from "./boarding-match";

type Fee = { due: number; paid: number; note: string; updatedAt: number };
type Attendance = { status: "present" | "absent" | "late"; updatedAt: number };
type Records = { scope: string; fee: Fee | null; attendance: Attendance | null; feeReady: boolean; attendanceReady: boolean; error: string };
function todayInColombo() {
  const parts = new Intl.DateTimeFormat("en", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  return ["year", "month", "day"].map(type => parts.find(p => p.type === type)?.value).join("-");
}
function movePeriod(value: string, delta: number, monthly: boolean) {
  const date = new Date(`${monthly ? `${value}-01` : value}T12:00:00Z`);
  if (monthly) date.setUTCMonth(date.getUTCMonth() + delta); else date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, monthly ? 7 : 10);
}
const money = (value: number) => `LKR ${value.toLocaleString("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export function ParentSchoolRecords({ students }: { students: AssignedStudent[] }) {
  const { user, role } = useAuth();
  const [today] = useState(todayInColombo), [month, setMonth] = useState(today.slice(0, 7)), [date, setDate] = useState(today), [tab, setTab] = useState<"fees" | "attendance">("fees"), [selectedKey, setSelectedKey] = useState("");
  const children = students.filter(child => child.parentUid === user?.uid && child.accessStatus === "active");
  const child = children.find(c => c.firebaseKey === selectedKey) || children[0];
  const key = child?.firebaseKey, scope = `${user?.uid || ""}:${key || ""}:${month}:${date}`;
  const [records, setRecords] = useState<Records | null>(null);
  useEffect(() => {
    if (!user || role !== "parent" || !key) return;
    let active = true;
    setRecords({ scope, fee: null, attendance: null, feeReady: false, attendanceReady: false, error: "" });
    const fail = () => { if (active) setRecords({ scope, fee: null, attendance: null, feeReady: true, attendanceReady: true, error: "Could not load your child's records. Check your nursery access or try again later." }); };
    const off = [
      onValue(ref(db, `studentFees/${month}/${key}`), snapshot => { if (active) setRecords(current => current?.scope === scope ? { ...current, fee: snapshot.val(), feeReady: true } : current); }, fail),
      onValue(ref(db, `studentAttendance/${date}/${key}`), snapshot => { if (active) setRecords(current => current?.scope === scope ? { ...current, attendance: snapshot.val(), attendanceReady: true } : current); }, fail),
    ];
    return () => { active = false; off.forEach(stop => stop()); };
  }, [user, role, key, month, date, scope]);
  const current = records?.scope === scope ? records : null, fee = current?.fee, attendance = current?.attendance;
  const loading = !current || (tab === "fees" ? !current.feeReady : !current.attendanceReady);
  const period = tab === "fees" ? month : date;
  function move(delta: number) { if (tab === "fees") setMonth(movePeriod(month, delta, true)); else setDate(movePeriod(date, delta, false)); }
  if (!user || role !== "parent" || !child) return <View style={s.card}><Text style={s.name}>No active student access</Text><Text style={s.small}>Ask the nursery to link your children and grant access.</Text></View>;
  return <View><Text style={s.eyebrow}>YOUR CHILD&apos;S SCHOOL RECORDS</Text><Text style={[s.name, { marginTop: 8 }]}>Fees & attendance</Text><Text style={s.small}>Updates recorded by your nursery teacher.</Text>
    <View style={styles.children}>{children.map(c => <Pressable key={c.firebaseKey} accessibilityRole="button" accessibilityState={{ selected: key === c.firebaseKey }} onPress={() => setSelectedKey(c.firebaseKey)} style={[s.tab, key === c.firebaseKey && s.tabOn]}><Text style={[s.tabText, key === c.firebaseKey && s.tabTextOn]}>{c.name}</Text></Pressable>)}</View>
    <View style={s.tabs}>{([['fees', 'Fees'], ['attendance', 'Attendance']] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={[s.tab, { flex: 1 }, tab === value && s.tabOn]}><Text style={[s.tabText, { textAlign: "center" }, tab === value && s.tabTextOn]}>{label}</Text></Pressable>)}</View>
    <View style={styles.period}><Pressable accessibilityLabel={tab === "fees" ? "Previous month" : "Previous day"} onPress={() => move(-1)} style={styles.arrow}><Ionicons name="chevron-back" size={22} color={C.green} /></Pressable><View style={{ alignItems: "center" }}><Text style={s.small}>{tab === "fees" ? "Fee month" : "Attendance date"}</Text><Text style={styles.periodText}>{period}</Text></View><Pressable accessibilityLabel={tab === "fees" ? "Next month" : "Next day"} disabled={tab === "attendance" && date >= today} onPress={() => move(1)} style={[styles.arrow, tab === "attendance" && date >= today && { opacity: 0.3 }]}><Ionicons name="chevron-forward" size={22} color={C.green} /></Pressable></View>
    accessibilityLabel={tab === "fees" ? "Next month" : "Next day"}
    <View style={s.card}><Text style={s.name}>{child.name}</Text><Text style={s.small}>{child.className} · {child.id}</Text>
      {current?.error ? <Text accessibilityLiveRegion="polite" style={s.error}>{current.error}</Text> : loading ? <ActivityIndicator color={C.green} style={{ marginTop: 24 }} /> : tab === "fees" ? fee ? <><View style={styles.row}><Text style={s.small}>Amount due</Text><Text style={styles.amount}>{money(fee.due)}</Text></View><View style={styles.row}><Text style={s.small}>Total paid</Text><Text style={styles.amount}>{money(fee.paid)}</Text></View><View style={styles.row}><Text style={s.small}>Outstanding balance</Text><Text style={styles.amount}>{money(fee.due - fee.paid)}</Text></View>{fee.note ? <Text style={[s.small, { marginTop: 18 }]}>Teacher note: {fee.note}</Text> : null}<Text style={s.small}>Updated {new Date(fee.updatedAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" })}</Text></> : <Text style={[s.small, { marginTop: 20 }]}>No fee details recorded for {month} yet.</Text> : attendance ? <><Text style={[s.pill, styles.status]}>{attendance.status.toUpperCase()}</Text><Text style={s.small}>Updated {new Date(attendance.updatedAt).toLocaleString("en-LK", { timeZone: "Asia/Colombo" })}</Text></> : <Text style={[s.small, { marginTop: 20 }]}>Attendance has not been marked for {date} yet.</Text>}
    </View>
  </View>;
}
const styles = StyleSheet.create({ children: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 20 }, period: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 10 }, arrow: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }, periodText: { color: C.ink, fontSize: 17, fontWeight: "800", marginTop: 5 }, row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10, borderBottomWidth: 1, borderBottomColor: C.line, paddingVertical: 15 }, amount: { color: C.green, fontSize: 17, fontWeight: "800" }, status: { alignSelf: "flex-start", marginVertical: 20, fontSize: 15 } });
