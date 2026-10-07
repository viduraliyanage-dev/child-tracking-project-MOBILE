import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { C, s } from "./theme";

type Icon = React.ComponentProps<typeof Ionicons>["name"];
export type NavItem<T extends string> = { key: T; icon: Icon; label: string; badge?: number };

export function AppHeader({ portal, online }: { portal: string; online?: boolean }) {
  return <View style={styles.header}>
    <View style={[s.row, { flexShrink: 1 }]}>
      <View style={styles.logo}><Ionicons name="bus" size={23} color={C.white} /></View>
      <View style={{ flexShrink: 1 }}><Text style={styles.portal}>{portal}</Text><Text style={[s.brand, { fontSize: 20 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Ilama <Text style={s.brandAccent}>Preschool</Text></Text></View>
    </View>
    {online !== undefined && <View style={styles.status} accessibilityLabel={online ? "Live" : "Offline"}>
      <View style={[styles.dot, { backgroundColor: online ? C.green : C.muted }]} />
      <Text style={styles.statusText}>{online ? "Live" : "Offline"}</Text>
    </View>}
  </View>;
}

export function BottomNav<T extends string>({ items, active, onChange }: { items: NavItem<T>[]; active: T; onChange: (key: T) => void }) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.nav, { paddingBottom: Math.max(insets.bottom, 12) }]}>
    {items.map(item => <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: active === item.key }} accessibilityLabel={item.label} onPress={() => onChange(item.key)} style={styles.navItem}>
      <View style={[styles.navIcon, active === item.key && styles.navOn]}>
        <Ionicons name={item.icon} size={22} color={active === item.key ? C.green : C.muted} />
        {Boolean(item.badge) && <View style={styles.badge}><Text style={styles.badgeText}>{item.badge! > 99 ? "99+" : item.badge}</Text></View>}
      </View>
      <Text style={[styles.navLabel, active === item.key && { color: C.green }]}>{item.label}</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 22, flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8 },
  logo: { width: 44, height: 44, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center", marginRight: 10 },
  portal: { color: C.muted, fontSize: 10, fontWeight: "700", marginBottom: 3, letterSpacing: 0.8 },
  status: { flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, paddingHorizontal: 9, paddingVertical: 7, borderRadius: 20 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontSize: 10, color: C.ink, fontWeight: "700" },
  nav: { backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, flexDirection: "row", paddingTop: 10, paddingHorizontal: 8 },
  navItem: { flex: 1, alignItems: "center", minHeight: 52 },
  navIcon: { width: 48, height: 32, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  navOn: { backgroundColor: C.mint },
  navLabel: { fontSize: 10, fontWeight: "700", color: C.muted, marginTop: 5 },
  badge: { position: "absolute", right: 0, top: -3, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: "#D74B43", alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { color: C.white, fontSize: 8, fontWeight: "800" },
});
