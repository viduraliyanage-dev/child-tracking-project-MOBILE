import { Ionicons } from "@expo/vector-icons";
import { onValue, ref } from "firebase/database";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { AssignedStudent } from "./boarding-match";
import { chatMessages, type ChatMessage } from "./chat-data";
import { sendChatMessage } from "./chat-service";
import { db } from "./firebase";
import { C, s } from "./theme";

export function StudentChat({ student, driverId, role, onClose }: { student: AssignedStudent; driverId: string; role: "parent" | "driver"; onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [readError, setReadError] = useState("");
  const scroll = useRef<ScrollView>(null);
  const sendLock = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    setLoading(true); setMessages([]); setReadError("");
    return onValue(ref(db, `driverChats/${driverId}/${student.firebaseKey}`), snapshot => { setMessages(chatMessages(snapshot.val())); setLoading(false); }, () => { setMessages([]); setLoading(false); setReadError("This chat could not be loaded. Check your connection or contact the nursery."); });
  }, [driverId, student.firebaseKey]);

  async function send() {
    if (sendLock.current) return;
    sendLock.current = true; setSending(true); setError("");
    try { await sendChatMessage(student, driverId, text, role); if (mounted.current) setText(""); }
    catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : "Could not send the message."); }
    finally { sendLock.current = false; if (mounted.current) setSending(false); }
  }

  return <SafeAreaView style={s.safe}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={styles.header}><View style={styles.chatIcon}><Ionicons name="chatbubbles-outline" size={24} color={C.green} /></View><View style={{ flex: 1 }}><Text style={styles.title}>{student.name}</Text><Text style={s.small}>{role === "parent" ? "Chat with your driver" : `Parent: ${student.parentName || "Parent"}`} · {student.id}</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Close chat" onPress={onClose} style={styles.close}><Ionicons name="close" size={24} color={C.ink} /></Pressable></View>
      <ScrollView ref={scroll} contentContainerStyle={styles.messages} keyboardShouldPersistTaps="handled" onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {loading ? <ActivityIndicator color={C.green} /> : readError ? <Text style={s.error}>{readError}</Text> : !messages.length ? <View style={styles.empty}><Ionicons name="chatbubble-ellipses-outline" size={42} color={C.muted} /><Text style={styles.emptyTitle}>Start the conversation</Text><Text style={[s.subtitle, { textAlign: "center" }]}>Messages here are about {student.name}&apos;s journey.</Text></View> : null}
        {messages.map(message => <View key={message.id} style={[styles.bubble, message.senderRole === role ? styles.own : styles.other]}><Text style={[styles.sender, message.senderRole === role && { color: "#C3E2D8" }]}>{message.senderRole === "driver" ? "Driver" : message.parentName || "Parent"}</Text><Text selectable style={[styles.message, message.senderRole === role && { color: C.white }]}>{message.text}</Text><Text style={[styles.time, message.senderRole === role && { color: "#C3E2D8" }]}>{new Date(message.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</Text></View>)}
      </ScrollView>
      {error ? <Text accessibilityLiveRegion="polite" style={[s.error, { marginHorizontal: 20, marginBottom: 10 }]}>{error}</Text> : null}
      <View style={styles.composer}><TextInput accessibilityLabel="Message" style={styles.input} value={text} onChangeText={setText} multiline maxLength={2000} placeholder="Type a message…" placeholderTextColor={C.muted} editable={!sending && !readError} /><Pressable accessibilityRole="button" accessibilityLabel="Send message" disabled={sending || !text.trim() || Boolean(readError)} onPress={send} style={[styles.send, (sending || !text.trim() || Boolean(readError)) && { opacity: 0.5 }]}>{sending ? <ActivityIndicator color={C.white} /> : <Ionicons name="send" size={20} color={C.white} />}</Pressable></View>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function DriverChats({ driverId, students }: { driverId: string; students: AssignedStudent[] }) {
  const [threads, setThreads] = useState<Record<string, unknown>>({});
  const [selected, setSelected] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    setThreads({}); setError(""); setLoading(true);
    if (!driverId) { setLoading(false); return; }
    return onValue(ref(db, `driverChats/${driverId}`), snapshot => { setThreads(snapshot.val() || {}); setLoading(false); }, () => { setThreads({}); setLoading(false); setError("Messages could not be loaded. Check your connection and chat access."); });
  }, [driverId]);
  const current = students.filter(student => student.driverId === driverId && student.accessStatus === "active");
  const inbox = current.flatMap(student => {
    const messages = chatMessages(threads[student.firebaseKey]);
    const latest = messages[messages.length - 1];
    return latest ? [{ student, latest }] : [];
  }).sort((a, b) => b.latest.createdAt - a.latest.createdAt);
  const student = current.find(child => child.firebaseKey === selected);
  return <>
    <Text style={s.eyebrow}>PARENT MESSAGES</Text><Text style={styles.pageTitle}>Chat</Text><Text style={s.subtitle}>Every conversation is labelled with the child&apos;s name and student ID.</Text>
    {loading ? <ActivityIndicator color={C.green} style={{ marginTop: 24 }} /> : error ? <Text style={s.error}>{error}</Text> : !inbox.length ? <View style={[s.card, s.empty]}><Ionicons name="chatbubbles-outline" size={42} color={C.muted} /><Text style={styles.emptyTitle}>No messages yet</Text><Text style={[s.subtitle, { textAlign: "center" }]}>Messages from your assigned parents will appear here, including parents of absent children.</Text></View> : inbox.map(({ student: child, latest }) => <Pressable accessibilityRole="button" accessibilityLabel={`Open chat about ${child.name}`} onPress={() => setSelected(child.firebaseKey)} key={child.firebaseKey} style={[s.card, styles.thread]}><View style={styles.chatIcon}><Ionicons name="chatbubble-outline" size={22} color={C.green} /></View><View style={{ flex: 1 }}><Text style={s.itemTitle}>{child.name}</Text><Text style={s.itemSub}>{child.id} · {child.parentName}</Text><Text numberOfLines={2} style={styles.preview}>{latest.senderRole === "driver" ? "You: " : ""}{latest.text}</Text><Text style={styles.time}>{new Date(latest.createdAt).toLocaleString()}</Text></View><Ionicons name="chevron-forward" size={20} color={C.green} /></Pressable>)}
    <Modal visible={Boolean(student)} animationType="slide" onRequestClose={() => setSelected("")}>{student ? <StudentChat student={student} driverId={driverId} role="driver" onClose={() => setSelected("")} /> : null}</Modal>
  </>;
}

const styles = StyleSheet.create({
  header: { padding: 20, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: C.line },
  chatIcon: { width: 45, height: 45, borderRadius: 16, backgroundColor: C.mint, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 19, fontWeight: "800", color: C.ink },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  messages: { padding: 20, flexGrow: 1, gap: 12 },
  bubble: { maxWidth: "88%", padding: 15, borderRadius: 20 },
  own: { alignSelf: "flex-end", backgroundColor: C.green, borderBottomRightRadius: 5 },
  other: { alignSelf: "flex-start", backgroundColor: C.white, borderWidth: 1, borderColor: C.line, borderBottomLeftRadius: 5 },
  sender: { fontSize: 10, fontWeight: "800", color: C.green, marginBottom: 6 },
  message: { fontSize: 14, lineHeight: 22, color: C.ink },
  time: { fontSize: 10, color: C.muted, marginTop: 8 },
  composer: { flexDirection: "row", gap: 10, padding: 16, backgroundColor: C.white, borderTopWidth: 1, borderTopColor: C.line, alignItems: "flex-end" },
  input: { flex: 1, backgroundColor: C.cream, borderRadius: 17, paddingHorizontal: 15, paddingVertical: 12, minHeight: 48, maxHeight: 130, fontSize: 14, color: C.ink },
  send: { width: 48, height: 48, borderRadius: 16, backgroundColor: C.green, alignItems: "center", justifyContent: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", padding: 25 },
  emptyTitle: { fontSize: 18, color: C.ink, fontWeight: "800", marginTop: 14 },
  pageTitle: { fontSize: 28, color: C.ink, fontWeight: "800", marginTop: 8 },
  thread: { flexDirection: "row", alignItems: "center", gap: 12 },
  preview: { color: C.ink, fontSize: 13, lineHeight: 20, marginTop: 9 },
});
