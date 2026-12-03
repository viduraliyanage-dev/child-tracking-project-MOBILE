import { Ionicons } from "@expo/vector-icons";
import { equalTo, onValue, orderByChild, query, ref } from "firebase/database";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";
import { BoardingStatus } from "./boarding-status";
import { db } from "./firebase";
import { C, s } from "./theme";
import type { Driver, LiveLocation, Route } from "./types";
import type { AssignedStudent } from "./boarding-match";
import { isStudentAbsent } from "./attendance";
import { setStudentAbsence } from "./student-attendance";
import { useCurrentTime } from "./use-current-time";
import { destinationLabel } from "./brand";
import { TripTimer } from "./trip-timer";
import { tripTime, type TripTime } from "./trip-time";

const first = <T,>(value: Record<string, T> | null): T | undefined => Object.values(value || {})[0];

function ChildJourney({ student, now, onTrack, onMessage }: { student: AssignedStudent; now: number; onTrack: (id: string) => void; onMessage: (id: string) => void }) {
  const [driver, setDriver] = useState<Driver>();
  const [route, setRoute] = useState<Route>();
  const [live, setLive] = useState<LiveLocation & { sharing?: boolean }>();
  const [trip, setTrip] = useState<TripTime>();
  const [driverLoading, setDriverLoading] = useState(false);
  const [routeLoading, setRouteLoading] = useState(false);
  const [driverError, setDriverError] = useState("");
  const [routeError, setRouteError] = useState("");
  const [savingAttendance, setSavingAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState("");
  const absent = isStudentAbsent(student, now);

  async function toggleAttendance() {
    if (savingAttendance) return;
    setSavingAttendance(true); setAttendanceError("");
    try { await setStudentAbsence(student, !absent); }
    catch (error) { setAttendanceError(error instanceof Error ? error.message : "Attendance could not be saved."); }
    finally { setSavingAttendance(false); }
  }

  useEffect(() => {
    let stopDriver: (() => void) | undefined;
    let stopRoute: (() => void) | undefined;
    let subscribedDriver: string | undefined;
    let subscribedRoute: string | undefined;
    setDriver(undefined); setRoute(undefined); setDriverError(""); setRouteError("");
    setDriverLoading(false); setRouteLoading(false);

    function watchDriver(id?: string) {
      if (subscribedDriver === id) return;
      stopDriver?.(); subscribedDriver = id;
      setDriver(undefined); setDriverError(""); setDriverLoading(Boolean(id));
      if (!id) { if (!student.routeId) watchRoute(undefined); return; }
      stopDriver = onValue(query(ref(db, "drivers"), orderByChild("id"), equalTo(id)), snapshot => {
        const next = first<Driver>(snapshot.val());
        setDriver(next); setDriverLoading(false);
        if (!student.routeId) watchRoute(next?.routeId);
      }, () => { setDriverLoading(false); setDriverError("Driver details could not be loaded."); });
    }

    function watchRoute(id?: string) {
      if (subscribedRoute === id) return;
      stopRoute?.(); subscribedRoute = id;
      setRoute(undefined); setRouteError(""); setRouteLoading(Boolean(id));
      if (!id) { if (!student.driverId) watchDriver(undefined); return; }
      stopRoute = onValue(query(ref(db, "routes"), orderByChild("id"), equalTo(id)), snapshot => {
        const next = first<Route>(snapshot.val());
        setRoute(next); setRouteLoading(false);
        if (!student.driverId) watchDriver(next?.driverId);
      }, () => { setRouteLoading(false); setRouteError("Route details could not be loaded."); });
    }

    if (student.driverId) watchDriver(student.driverId);
    if (student.routeId) watchRoute(student.routeId);
    return () => { stopDriver?.(); stopRoute?.(); };
  }, [student.driverId, student.routeId]);

  const driverId = student.driverId || route?.driverId;
  useEffect(() => {
    setLive(undefined); setTrip(undefined);
    if (!driverId) return;
    const off = [
      onValue(ref(db, `liveLocations/${driverId}`), snapshot => setLive(snapshot.val() || undefined), () => setLive(undefined)),
      onValue(ref(db, `tripStatus/${driverId}`), snapshot => setTrip(tripTime(snapshot.val())), () => setTrip(undefined)),
    ];
    return () => off.forEach(unsubscribe => unsubscribe());
  }, [driverId]);

  const online = Boolean(trip?.active && live?.sharing && live.updatedAt > now - 120000);
  return <View style={styles.childCard}>
    <View style={styles.childHeader}>
      <View style={styles.avatar}><Text style={styles.initial}>{student.name?.[0]?.toUpperCase() || "S"}</Text></View>
      <View style={{ flex: 1 }}><Text style={styles.childName}>{student.name}</Text><Text style={s.small}>{student.className} · {student.id}</Text></View>
    </View>
    <View style={styles.statusRow}><BoardingStatus status={student.status} absent={absent} /><View style={styles.liveStatus}><View style={[styles.dot, { backgroundColor: online ? C.green : C.muted }]} /><Text style={styles.liveText}>{online ? "Bus live" : "Bus offline"}</Text></View></View>
    <TripTimer trip={trip} />
    <Pressable accessibilityRole="button" accessibilityLabel={`${absent ? "Mark present" : "Mark absent today"}: ${student.name}`} disabled={savingAttendance} onPress={toggleAttendance} style={[styles.attendanceButton, absent && { backgroundColor: C.mint }, savingAttendance && { opacity: 0.6 }]}>
      {savingAttendance ? <ActivityIndicator size="small" color={C.green} /> : <><Ionicons name={absent ? "checkmark-circle-outline" : "remove-circle-outline"} size={18} color={absent ? C.green : "#A45B33"} /><Text style={[styles.attendanceText, absent && { color: C.green }]}>{absent ? "Mark present" : "Absent today"}</Text></>}
    </Pressable>
    <Text style={styles.attendanceHint}>{absent ? "Not on today's pickup list. Mark present to add this child back." : "Not travelling today? Let your driver know."}</Text>
    {attendanceError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{attendanceError}</Text> : null}
    <View style={styles.routeBox}>
      <View style={styles.detailHeader}><Ionicons name="git-branch-outline" size={17} color={C.green} /><Text style={s.eyebrow}>SCHOOL ROUTE</Text></View>
      <Text style={styles.routeName}>{routeLoading ? "Loading route…" : route?.name || "No route assigned"}</Text>
      {route ? <View style={styles.journey}>
        <View style={styles.stop}><View style={styles.startDot} /><Text style={styles.stopText}>{route.start || "Start not set"}</Text></View>
        <View style={styles.connector} />
        <View style={styles.stop}><Ionicons name="location" size={15} color={C.green} /><Text style={styles.stopText}>{destinationLabel(route.destination || "Destination not set")}</Text></View>
        {route.stops?.length ? <Text style={styles.stopCount}>{route.stops.length} route {route.stops.length === 1 ? "stop" : "stops"}</Text> : null}
      </View> : !routeLoading && <Text style={s.small}>The nursery will add this child&apos;s route here.</Text>}
      {routeError ? <Text style={styles.error}>{routeError}</Text> : null}
    </View>
    <View style={styles.driverRow}><View style={styles.driverIcon}><Ionicons name="bus-outline" size={21} color={C.green} /></View><View style={{ flex: 1 }}><Text style={styles.driverName}>{driverLoading ? "Loading driver…" : driver?.name || "No driver assigned"}</Text><Text style={s.small}>{driver?.vehicle || "Vehicle not assigned"}</Text>{driverError ? <Text style={styles.error}>{driverError}</Text> : null}</View></View>
    {online && live ? <Text style={styles.updated}>Updated {new Date(live.updatedAt).toLocaleTimeString()} · {live.speed || 0} km/h</Text> : null}
    <Pressable accessibilityRole="button" accessibilityLabel={`Track ${student.name}'s journey`} onPress={() => onTrack(student.id)} style={styles.trackButton}><Ionicons name="navigate-outline" size={18} color={C.green} /><Text style={styles.trackText}>Track {student.name}</Text><Ionicons name="arrow-forward" size={18} color={C.green} /></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Message the driver about ${student.name}`} disabled={!student.driverId} onPress={() => onMessage(student.id)} style={[styles.messageButton, !student.driverId && { opacity: 0.5 }]}><Ionicons name="chatbubble-ellipses-outline" size={18} color={C.green} /><Text style={styles.trackText}>Message driver</Text></Pressable>
    {!student.driverId ? <Text style={styles.attendanceHint}>The nursery needs to link a driver to enable messaging.</Text> : null}
  </View>;
}

export function ParentHome({ students, onTrack, onPasses, onMessage }: { students: AssignedStudent[]; onTrack: (id: string) => void; onPasses: () => void; onMessage: (id: string) => void }) {
  const now = useCurrentTime();
  const present = students.filter(student => !isStudentAbsent(student, now));
  const boarded = present.filter(student => student.status === "boarded").length;
  const absentCount = students.length - present.length;
  return <>
    <View style={styles.greeting}><Text style={s.eyebrow}>YOUR DAILY PEACE OF MIND</Text><Text style={styles.welcome}>Hello, {students[0]?.parentName?.split(" ")[0] || "there"}</Text><Text style={s.subtitle}>All your little journeys, together in one place.</Text></View>
    <View style={styles.overview}><View style={{ flex: 1 }}><Text style={styles.overviewLabel}>YOUR FAMILY&apos;S SCHOOL RUN</Text><Text style={styles.overviewTitle}>{students.length} little {students.length === 1 ? "journey" : "journeys"}</Text><Text style={styles.overviewText}>{boarded} boarded · {present.length - boarded} waiting · {absentCount} absent</Text></View><View style={styles.overviewIcon}><Ionicons name="people-outline" size={29} color={C.yellow} /></View></View>
    <View style={styles.section}><Text style={styles.sectionTitle}>Your children & routes</Text><Text style={s.pill}>{students.length} LINKED</Text></View>
    {students.map(student => <ChildJourney key={student.id} student={student} now={now} onTrack={onTrack} onMessage={onMessage} />)}
    <Pressable accessibilityRole="button" style={styles.passLink} onPress={onPasses}><View style={styles.driverIcon}><Ionicons name="qr-code-outline" size={23} color={C.green} /></View><View style={{ flex: 1 }}><Text style={s.itemTitle}>Your children&apos;s student passes</Text><Text style={s.small}>All student IDs & QR codes</Text></View><Ionicons name="chevron-forward" size={20} color={C.green} /></Pressable>
  </>;
}

const styles = StyleSheet.create({
  greeting: { paddingTop: 4, paddingBottom: 22 },
  welcome: { fontSize: 28, fontWeight: "800", letterSpacing: -0.8, color: C.ink, marginTop: 8 },
  overview: { backgroundColor: C.navy, borderRadius: 28, padding: 22, flexDirection: "row", alignItems: "center", gap: 12 },
  overviewLabel: { fontSize: 9, letterSpacing: 1.5, color: "#ACD6C9", fontWeight: "800" },
  overviewTitle: { fontSize: 27, fontWeight: "800", color: C.white, letterSpacing: -0.7, marginTop: 10 },
  overviewText: { fontSize: 13, color: "#BBD5CE", marginTop: 8 },
  overviewIcon: { width: 52, height: 52, borderRadius: 18, backgroundColor: "#26514C", alignItems: "center", justifyContent: "center" },
  section: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 26 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: C.ink, letterSpacing: -0.5 },
  childCard: { backgroundColor: C.white, borderRadius: 26, padding: 20, borderWidth: 1, borderColor: C.line, marginTop: 16 },
  childHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  avatar: { width: 50, height: 50, borderRadius: 17, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  initial: { fontSize: 22, fontWeight: "800", color: C.green },
  childName: { fontSize: 21, fontWeight: "800", color: C.ink, letterSpacing: -0.4 },
  statusRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginTop: 16 },
  attendanceButton: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, backgroundColor: C.softOrange, borderRadius: 14, marginTop: 14, padding: 10 },
  attendanceText: { color: "#A45B33", fontSize: 12, fontWeight: "800" },
  attendanceHint: { color: C.muted, fontSize: 11, lineHeight: 18, marginTop: 7 },
  liveStatus: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  liveText: { color: C.muted, fontSize: 11, fontWeight: "700" },
  routeBox: { backgroundColor: C.cream, borderRadius: 18, padding: 16, marginTop: 18 },
  detailHeader: { flexDirection: "row", alignItems: "center", gap: 7 },
  routeName: { fontSize: 17, fontWeight: "800", color: C.ink, marginTop: 10 },
  journey: { marginTop: 14 },
  stop: { flexDirection: "row", gap: 9, alignItems: "center" },
  startDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: C.green, marginHorizontal: 2.5 },
  stopText: { flex: 1, color: C.ink, fontSize: 12, lineHeight: 19 },
  connector: { height: 16, borderLeftWidth: 1, borderLeftColor: "#BAD8CB", marginLeft: 7, marginVertical: 3 },
  stopCount: { color: C.muted, fontSize: 11, marginTop: 10, marginLeft: 24 },
  driverRow: { flexDirection: "row", alignItems: "center", gap: 11, marginTop: 18 },
  driverIcon: { width: 43, height: 43, borderRadius: 14, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  driverName: { fontSize: 14, fontWeight: "800", color: C.ink },
  error: { color: "#B4493D", fontSize: 12, marginTop: 8, lineHeight: 18 },
  updated: { fontSize: 11, color: C.muted, marginTop: 12 },
  trackButton: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, backgroundColor: C.mint, padding: 12, borderRadius: 15, marginTop: 18 },
  trackText: { flexShrink: 1, fontSize: 13, fontWeight: "800", color: C.green, textAlign: "center" },
  messageButton: { minHeight: 46, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, borderWidth: 1, borderColor: C.line, borderRadius: 15, marginTop: 10, padding: 12 },
  passLink: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: C.white, borderRadius: 23, borderWidth: 1, borderColor: C.line, padding: 16, marginTop: 20 },
});
