import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "./auth";
import { C, s } from "./theme";

type GuideKind = "welcome" | "parent" | "driver";
type GuideStep = {
  icon: ComponentProps<typeof Ionicons>["name"];
  section: string;
  title: string;
  description: string;
  tip: string;
};

const guides: Record<GuideKind, GuideStep[]> = {
  welcome: [
    {
      icon: "bus-outline", section: "Welcome", title: "A little guide to safer journeys",
      description: "Welcome to Ilama Preschool. Keep your child's school journey in sight, or manage your bus route as a driver.",
      tip: "Use Next to take a quick look around. You can skip this guide at any time.",
    },
    {
      icon: "people-outline", section: "Choose your role", title: "Sign in as a parent or driver",
      description: "Select Parent or Driver on the sign-in screen, then enter the email approved by your nursery and your password.",
      tip: "Approved drivers can choose their password on their first login. Ask the nursery for account access if you need help.",
    },
    {
      icon: "compass-outline", section: "You're ready", title: "Your own guided tour is next",
      description: "After signing in for the first time, you'll see a guide to the features available to your role.",
      tip: "Replay the guide from this sign-in screen, Parent Profile, or Driver Home whenever you need a reminder.",
    },
  ],
  parent: [
    {
      icon: "home-outline", section: "Home", title: "Your children's journeys, together",
      description: "Home shows the children linked to your account and their boarding status. Use Absent today when a child will miss the school run, or Mark present if plans change.",
      tip: "Absence applies for today only. Use Message driver on a child's card to contact their assigned driver.",
    },
    {
      icon: "map-outline", section: "Track", title: "Follow the bus on the map",
      description: "Open Track to see the shared bus position, journey trail, pickup point, and nursery destination. Use Full View for a larger map.",
      tip: "Live tracking depends on the driver sharing GPS. With multiple children, select the child whose journey you want to see.",
    },
    {
      icon: "location-outline", section: "Pickup", title: "Show the driver where to stop",
      description: "Open Pickup and use your current GPS location, or tap Choose on map. On the map, tap a point or drag the pin, then tap Save this location.",
      tip: "Choosing on the map works without GPS permission. Your driver can see the saved pickup point on their map.",
    },
    {
      icon: "notifications-outline", section: "Alerts", title: "Keep safety updates close",
      description: "Driver emergency messages appear in Alerts. Tap an alert to open its map with the available alert location, bus position, and nursery destination.",
      tip: "You can dismiss a notification and use Undo if you removed it by mistake.",
    },
    {
      icon: "school-outline", section: "School", title: "Check your child's school records",
      description: "Open School to check nursery fees and classroom attendance for your linked children. Switch between Fees and Attendance, then choose the month or day you want to see.",
      tip: "These records are updated by your nursery teacher. Select a child to see their own fees and attendance.",
    },
    {
      icon: "qr-code-outline", section: "Profile", title: "Keep student passes ready",
      description: "Profile contains a separate QR pass for each linked child. Tap a QR code to enlarge it and show it to the driver for boarding.",
      tip: "Tap Replay app guide in Profile to view this tour again at any time.",
    },
  ],
  driver: [
    {
      icon: "bus-outline", section: "Home", title: "Start your trip from Home",
      description: "Tap Start trip & share GPS when the journey begins and allow the requested location access. Tap Stop trip & GPS when the trip ends.",
      tip: "Home also shows your vehicle, pickup count, and the children available for today's journey.",
    },
    {
      icon: "map-outline", section: "Map", title: "Find your pickup points",
      description: "Map shows the bus, waiting children's pickup locations, saved route points, and the nursery destination. Student names appear above each pickup marker. Tap Full View to expand the map.",
      tip: "Boarding removes a child's name. A shared pickup stays until all waiting children have boarded. Mark waiting restores it for the next trip; absent children are left out.",
    },
    {
      icon: "navigate-outline", section: "Route", title: "Save the journey and destination",
      description: "Route shows your assigned route and saved points. During an active trip, GPS route points save automatically every minute. You can also save a point yourself.",
      tip: "Save the nursery using your current GPS location or Choose on map. Tap the map or drag the pin, then save to share the destination with parents.",
    },
    {
      icon: "qr-code-outline", section: "Children", title: "Scan a pass to mark boarding",
      description: "Use Scan & board a child on Home, or open Children and choose Scan student QR. Allow camera access and scan the child's student pass.",
      tip: "Only your assigned, active children who are present today can board. Use Mark waiting to prepare for the next trip.",
    },
    {
      icon: "chatbubbles-outline", section: "Chat", title: "Stay in touch with parents",
      description: "Open Chat to find conversations for your assigned children. Select a child's conversation to read messages and reply to their parent.",
      tip: "Each conversation shows the child's name and student ID so you can identify the correct family.",
    },
    {
      icon: "warning-outline", section: "Safety & help", title: "Send an update when it matters",
      description: "On Home, add an optional emergency message. Slide the warning handle to the right edge and release to notify parents on your route. The app attaches a current GPS location when available.",
      tip: "Releasing the handle before the end cancels the alert. Tap Replay app guide on Home whenever you'd like to take this tour again.",
    },
  ],
};

const GuideContext = createContext<(() => void) | null>(null);

export function AppGuideProvider({ children }: { children: ReactNode }) {
  const { user, role, loading } = useAuth();
  const kind: GuideKind | null = loading ? null : !user ? "welcome" : role === "parent" || role === "driver" ? role : null;
  const storageKey = kind ? `@ilama/app-guide/v1/${kind}/${kind === "welcome" ? "device" : user?.uid}` : null;
  const [tour, setTour] = useState<{ scope: string; index: number } | null>(null);
  const dismissed = useRef(new Set<string>());
  const scroll = useRef<ScrollView>(null);

  useEffect(() => {
    if (!storageKey) return;
    let active = true;
    const showIfNew = (completed: string | null) => {
      if (active && completed !== "done" && !dismissed.current.has(storageKey)) {
        setTour(current => current?.scope === storageKey ? current : { scope: storageKey, index: 0 });
      }
    };
    // A storage failure should never prevent someone from using the app.
    AsyncStorage.getItem(storageKey).then(showIfNew).catch(() => showIfNew(null));
    return () => { active = false; };
  }, [storageKey]);

  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [tour]);

  function replay() {
    if (storageKey) setTour({ scope: storageKey, index: 0 });
  }

  function finish() {
    if (!storageKey) return;
    dismissed.current.add(storageKey);
    setTour(null);
    // Skip and Get started both count as seen, including the Android back button.
    AsyncStorage.setItem(storageKey, "done").catch(error => console.warn("Could not save app guide progress", error));
  }

  const steps = kind ? guides[kind] : [];
  const visible = Boolean(storageKey && tour?.scope === storageKey);
  const index = visible && tour ? tour.index : 0;
  const step = steps[index];
  const last = index === steps.length - 1;

  return <GuideContext.Provider value={storageKey ? replay : null}>
    {children}
    <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={finish}>
      {visible && step ? <SafeAreaView style={styles.safe}>
        <View style={styles.shell}>
          <View style={styles.topBar}>
            <View style={styles.brand}><Ionicons name="bus" size={22} color={C.green} /><Text style={styles.brandText}>Ilama Preschool</Text></View>
            <Pressable accessibilityRole="button" accessibilityLabel="Skip app guide" onPress={finish} style={styles.textButton}><Text style={styles.skip}>Skip</Text></Pressable>
          </View>
          <ScrollView ref={scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.illustration}>
              <View style={styles.sun} /><View style={styles.circle} />
              <View style={styles.icon}><Ionicons name={step.icon} size={64} color={C.green} /></View>
              <View style={styles.sectionPill}><Text style={styles.sectionText}>{step.section}</Text></View>
            </View>
            <Text style={s.eyebrow}>{kind === "welcome" ? "A quick introduction" : `${kind} app guide`}</Text>
            <View key={`${kind}-${index}`} accessibilityLiveRegion="polite">
              <Text accessibilityRole="header" style={styles.title}>{step.title}</Text>
              <Text style={styles.description}>{step.description}</Text>
              <View style={styles.tip}><Ionicons name="bulb-outline" size={22} color={C.green} /><Text style={styles.tipText}>{step.tip}</Text></View>
            </View>
          </ScrollView>
          <View style={styles.footer}>
            <View style={styles.progress} accessibilityLabel={`Step ${index + 1} of ${steps.length}`}>
              <View style={styles.dots} importantForAccessibility="no-hide-descendants">{steps.map((_, dot) => <View key={dot} style={[styles.dot, dot === index && styles.activeDot]} />)}</View>
              <Text style={styles.count}>{index + 1} / {steps.length}</Text>
            </View>
            <View style={styles.actions}>
              {index > 0 ? <Pressable accessibilityRole="button" onPress={() => setTour(current => current ? { ...current, index: Math.max(0, current.index - 1) } : null)} style={styles.back}><Ionicons name="arrow-back" size={18} color={C.ink} /><Text style={styles.backText}>Back</Text></Pressable> : null}
              <Pressable accessibilityRole="button" onPress={last ? finish : () => setTour(current => current ? { ...current, index: Math.min(steps.length - 1, current.index + 1) } : null)} style={styles.next}>
                <Text style={s.buttonText}>{last ? "Get started" : "Next"}</Text><Ionicons name={last ? "checkmark" : "arrow-forward"} size={20} color={C.white} />
              </Pressable>
            </View>
          </View>
        </View>
      </SafeAreaView> : null}
    </Modal>
  </GuideContext.Provider>;
}

export function ReplayAppGuide() {
  const replay = useContext(GuideContext);
  return <Pressable accessibilityRole="button" accessibilityLabel="Replay app guide" disabled={!replay} onPress={replay ?? undefined} style={({ pressed }) => [styles.replay, pressed && { opacity: 0.7 }]}>
    <View style={styles.replayIcon}><Ionicons name="help-circle-outline" size={25} color={C.green} /></View>
    <View style={styles.replayCopy}><Text style={s.itemTitle}>Replay app guide</Text><Text style={s.small}>Take a quick tour of the app</Text></View>
    <Ionicons name="refresh-outline" size={20} color={C.green} />
  </Pressable>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: C.cream },
  shell: { flex: 1, width: "100%", maxWidth: 560, alignSelf: "center" },
  topBar: { paddingHorizontal: 24, paddingTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  brandText: { color: C.ink, fontSize: 16, fontWeight: "800", flexShrink: 1 },
  textButton: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center" },
  skip: { color: C.muted, fontSize: 14, fontWeight: "700" },
  content: { paddingHorizontal: 24, paddingTop: 20, paddingBottom: 20, flexGrow: 1, justifyContent: "center" },
  illustration: { height: 190, borderRadius: 30, backgroundColor: C.mint, alignItems: "center", justifyContent: "center", overflow: "hidden", marginBottom: 28 },
  sun: { position: "absolute", right: 22, top: 20, width: 52, height: 52, borderRadius: 26, backgroundColor: C.yellow },
  circle: { position: "absolute", left: -24, bottom: -62, width: 170, height: 170, borderRadius: 85, backgroundColor: "#D6EAE0" },
  icon: { width: 108, height: 108, borderRadius: 32, backgroundColor: C.white, alignItems: "center", justifyContent: "center", marginBottom: 20, transform: [{ rotate: "-5deg" }] },
  sectionPill: { position: "absolute", bottom: 16, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: C.white },
  sectionText: { color: C.green, fontSize: 12, fontWeight: "800" },
  title: { fontSize: 30, lineHeight: 37, letterSpacing: -0.8, fontWeight: "800", color: C.ink, marginTop: 12 },
  description: { color: C.muted, fontSize: 15, lineHeight: 24, marginTop: 14 },
  tip: { flexDirection: "row", alignItems: "flex-start", gap: 10, padding: 16, borderRadius: 18, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, marginTop: 22 },
  tipText: { flex: 1, color: C.ink, fontSize: 13, lineHeight: 21 },
  footer: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, borderTopWidth: 1, borderTopColor: C.line },
  progress: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  dots: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#C5DAD2" },
  activeDot: { width: 25, backgroundColor: C.green },
  count: { color: C.muted, fontSize: 12, fontWeight: "700" },
  actions: { flexDirection: "row", gap: 12 },
  back: { minHeight: 54, paddingHorizontal: 18, borderRadius: 17, borderWidth: 1, borderColor: C.line, backgroundColor: C.white, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  backText: { color: C.ink, fontWeight: "700", fontSize: 14 },
  next: { flex: 1, minHeight: 54, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 17, backgroundColor: C.green, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  replay: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 20, padding: 16, borderRadius: 20, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, minHeight: 76 },
  replayIcon: { width: 42, height: 42, borderRadius: 14, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  replayCopy: { flex: 1 },
});
