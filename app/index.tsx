import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Redirect } from "expo-router";
import { useAuth } from "@/src/auth";
import { ReplayAppGuide } from "@/src/app-guide";
import { C, s } from "@/src/theme";
import type { Role } from "@/src/types";

export default function Login() {
  const { user, role, loading, login } = useAuth();
  const [selected, setSelected] = useState<Role>("parent");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  async function submit() {
    if (busy) return;
    if (!email.trim() || !password) { setError("Enter your approved email and password to continue."); return; }
    setBusy(true); setError("");
    try { await login(email.trim(), password, selected); }
    catch (firstError) {
      if (selected === "driver" && process.env.EXPO_PUBLIC_WEB_API_URL) {
        try {
          const response = await fetch(`${process.env.EXPO_PUBLIC_WEB_API_URL}/api/driver-register`, {
            method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: email.trim(), password }),
          });
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Driver activation failed.");
          await login(email.trim(), password, "driver");
        } catch (e) { setError(e instanceof Error ? e.message : "Driver activation failed"); }
      } else setError(firstError instanceof Error ? firstError.message : "Login failed");
    } finally { setBusy(false); }
  }
  if (loading) return <View style={[s.safe, s.empty]}><ActivityIndicator color={C.green} /></View>;
  if (user && role === "parent") return <Redirect href="/parent" />;
  if (user && role === "driver") return <Redirect href="/driver" />;
  return <SafeAreaView style={s.safe}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={x.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={x.brandRow}><View style={x.brandIcon}><Ionicons name="bus" size={24} color={C.white} /></View><Text style={[s.brand, { flex: 1, fontSize: 20 }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>Ilama <Text style={s.brandAccent}>Preschool</Text></Text><View style={x.safety}><Ionicons name="shield-checkmark-outline" size={19} color={C.green} /></View></View>
        <View style={x.illustration}>
          <View style={x.sun} /><View style={x.circle} />
          <View style={x.routeLine} />
          <View style={x.pin}><Ionicons name="location" size={24} color={C.orange} /></View>
          <View style={x.bus}><Ionicons name="bus" size={58} color={C.green} /></View>
          <View style={x.journeyPill}><View style={x.dot} /><Text style={x.journeyText}>A little peace of mind.</Text></View>
        </View>
        <Text style={s.eyebrow}>Safe little journeys</Text>
        <Text style={s.title}>Stay close,{"\n"}every mile.</Text>
        <Text style={s.subtitle}>A calmer school run starts here. Sign in to keep your little one&apos;s journey in sight.</Text>
        <View style={s.roleRow}>
          {([ ["parent", "people-outline", "Parent", "Follow your child's journey"], ["driver", "bus-outline", "Driver", "Keep every journey safe"] ] as const).map(([key, icon, title, description]) => <Pressable key={key} disabled={busy} accessibilityRole="radio" accessibilityState={{ checked: selected === key }} onPress={() => { setSelected(key); setError(""); }} style={[s.role, selected === key && s.roleOn]}>
            <View style={s.between}><Ionicons name={icon} size={25} color={selected === key ? C.green : C.muted} /><Ionicons name={selected === key ? "checkmark-circle" : "ellipse-outline"} size={18} color={selected === key ? C.green : C.line} /></View>
            <Text style={s.roleTitle}>{title}</Text><Text style={s.roleText}>{description}</Text>
          </Pressable>)}
        </View>
        <View style={x.roleHint} accessibilityLiveRegion="polite">
          <View style={x.roleHintIcon}>
            <Ionicons name={selected === "parent" ? "heart-outline" : "navigate-outline"} size={21} color={C.green} />
          </View>
          <View style={x.roleHintContent}>
            <Text style={x.roleHintTitle}>{selected === "parent" ? "Your child's journey, in one place" : "Ready for the school run?"}</Text>
            <Text style={x.roleHintText}>{selected === "parent" ? "Track the bus, view student passes and stay in touch with your driver." : "View your route, check children on board and share journey updates."}</Text>
          </View>
        </View>
        <Text style={s.label}>Approved email</Text>
        <View style={x.field}><Ionicons name="mail-outline" size={19} color={C.muted} /><TextInput accessibilityLabel="Approved email" style={x.input} value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" placeholder="you@example.com" placeholderTextColor={C.muted} editable={!busy} /></View>
        <Text style={s.label}>{selected === "driver" ? "Password (create one on first login)" : "Password"}</Text>
        <View style={x.field}><Ionicons name="lock-closed-outline" size={19} color={C.muted} /><TextInput accessibilityLabel="Password" style={x.input} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} placeholder="Enter your password" placeholderTextColor={C.muted} editable={!busy} returnKeyType="go" onSubmitEditing={submit} /><Pressable accessibilityRole="button" accessibilityLabel={showPassword ? "Hide password" : "Show password"} onPress={() => setShowPassword(!showPassword)} style={x.eye}><Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={C.muted} /></Pressable></View>
        {selected === "driver" && <Text style={s.small}>On your first login, an approved driver email is activated with this password.</Text>}
        {error ? <Text accessibilityRole="alert" style={s.error}>{error}</Text> : null}
        <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} style={[s.button, x.submit, busy && { opacity: 0.65 }]} onPress={submit} disabled={busy}>{busy ? <ActivityIndicator color={C.white} /> : <><Text style={s.buttonText}>Continue as {selected}</Text><Ionicons name="arrow-forward" size={19} color={C.white} /></>}</Pressable>
        <ReplayAppGuide />
        <View style={x.footer}><Ionicons name="shield-checkmark-outline" size={14} color={C.muted} /><Text style={x.footerText}>For nursery-approved parents and drivers</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const x = StyleSheet.create({
  content: { padding: 24, paddingTop: 18, paddingBottom: 32, flexGrow: 1, maxWidth: 520, width: "100%", alignSelf: "center" },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  brandIcon: { width: 44, height: 44, backgroundColor: C.green, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  safety: { marginLeft: "auto", backgroundColor: C.mint, borderRadius: 12, padding: 10 },
  illustration: { height: 142, marginTop: 24, marginBottom: 24, borderRadius: 26, backgroundColor: C.mint, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  circle: { position: "absolute", width: 140, height: 140, borderRadius: 70, backgroundColor: "#D6EAE0", left: -38, bottom: -55 },
  sun: { position: "absolute", width: 54, height: 54, borderRadius: 27, backgroundColor: C.yellow, top: 19, right: 27 },
  routeLine: { position: "absolute", width: "75%", height: 50, borderWidth: 2, borderStyle: "dashed", borderColor: "#A7CFC0", borderRadius: 24, top: 39 },
  pin: { position: "absolute", left: "13%", top: 21, backgroundColor: C.white, padding: 8, borderRadius: 16 },
  bus: { backgroundColor: C.white, padding: 13, borderRadius: 24, marginBottom: 25, transform: [{ rotate: "-5deg" }] },
  journeyPill: { position: "absolute", bottom: 13, flexDirection: "row", alignItems: "center", gap: 7, borderRadius: 20, backgroundColor: C.white, paddingHorizontal: 14, paddingVertical: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: C.green },
  journeyText: { fontSize: 10, fontWeight: "700", color: C.ink },
  roleHint: { flexDirection: "row", alignItems: "flex-start", gap: 12, backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 18, padding: 14, marginTop: 14 },
  roleHintIcon: { width: 38, height: 38, borderRadius: 12, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  roleHintContent: { flex: 1, minWidth: 0 },
  roleHintTitle: { color: C.ink, fontSize: 13, fontWeight: "700", lineHeight: 19 },
  roleHintText: { color: C.muted, fontSize: 12, lineHeight: 18, marginTop: 4 },
  field: { flexDirection: "row", alignItems: "center", backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingLeft: 16, minHeight: 54, gap: 10 },
  input: { flex: 1, minWidth: 0, height: 54, color: C.ink, fontSize: 14, paddingRight: 12 },
  eye: { padding: 14 },
  submit: { flexDirection: "row", gap: 10 },
  footer: { flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center", marginTop: 22 },
  footerText: { fontSize: 10, color: C.muted },
});
