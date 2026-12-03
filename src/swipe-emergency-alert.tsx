import { Ionicons } from "@expo/vector-icons";
import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Animated, PanResponder, StyleSheet, Text, View } from "react-native";
import { C } from "./theme";

const THUMB_SIZE = 60;
const PADDING = 6;

export function SwipeEmergencyAlert({ disabled = false, onConfirm }: { disabled?: boolean; onConfirm: () => Promise<void> }) {
  const [position] = useState(() => new Animated.Value(0));
  const [sending, setSending] = useState(false);
  const travel = useRef(0);
  const locked = useRef(false);
  const latest = useRef({ disabled, onConfirm });
  latest.current = { disabled, onConfirm };

  const reset = useCallback(() => {
    Animated.spring(position, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
  }, [position]);

  const confirm = useCallback(async () => {
    if (locked.current || latest.current.disabled || travel.current <= 0) return;
    locked.current = true; setSending(true); position.setValue(travel.current);
    try { await latest.current.onConfirm(); }
    finally { locked.current = false; setSending(false); reset(); }
  }, [position, reset]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => !locked.current && !latest.current.disabled && travel.current > 0,
    onPanResponderGrant: () => { position.stopAnimation(); position.setValue(0); },
    onPanResponderMove: (_, gesture) => {
      if (!locked.current && !latest.current.disabled) position.setValue(Math.max(0, Math.min(gesture.dx, travel.current)));
    },
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx >= travel.current * 0.9 && gesture.dx > Math.abs(gesture.dy)) {
        // The parent displays delivery failures; always return the handle for a retry.
        void confirm().catch(() => {});
      } else reset();
    },
    onPanResponderTerminate: reset,
    onPanResponderTerminationRequest: () => false,
  }), [confirm, position, reset]);

  return <View>
    <View accessible accessibilityRole="adjustable" accessibilityLabel="Swipe right to send emergency alert"
      accessibilityHint="Drag the warning handle to the right edge and release. Use the increase action to confirm with a screen reader."
      accessibilityState={{ disabled: disabled || sending, busy: sending }} accessibilityValue={{ text: sending ? "Sending alert" : "Ready to swipe" }}
      accessibilityActions={[{ name: "increment", label: "Confirm emergency alert" }]}
      onAccessibilityAction={event => {
        if (event.nativeEvent.actionName !== "increment" || disabled || locked.current) return;
        Alert.alert("Send emergency alert?", "Notify parents on your route and share your location?", [
          { text: "Cancel", style: "cancel" }, { text: "Send alert", onPress: () => { void confirm().catch(() => {}); } },
        ]);
      }}
      onLayout={event => {
        const distance = Math.max(0, event.nativeEvent.layout.width - THUMB_SIZE - PADDING * 2);
        if (travel.current !== distance) { travel.current = distance; if (!locked.current) reset(); }
      }} style={[styles.track, (disabled || sending) && { opacity: 0.65 }]}>
      <Text style={styles.label}>{sending ? "Sending alert & location…" : "Swipe right to alert"}</Text>
      <Ionicons name="chevron-forward" size={24} color="#B4493D" style={styles.arrow} />
      <Animated.View accessible={false} {...pan.panHandlers} style={[styles.thumb, { transform: [{ translateX: position }] }]}>
        {sending ? <ActivityIndicator color={C.white} /> : <Ionicons name="warning" size={25} color={C.white} />}
      </Animated.View>
    </View>
    <Text style={styles.hint}>Slide the handle to the right edge to send.</Text>
  </View>;
}

const styles = StyleSheet.create({
  track: { height: THUMB_SIZE + PADDING * 2, marginTop: 16, borderRadius: 36, backgroundColor: "#FCE7E2", borderWidth: 1, borderColor: "#F1C8BE", justifyContent: "center", overflow: "hidden" },
  label: { color: "#A83E34", fontSize: 13, fontWeight: "800", textAlign: "center", marginLeft: THUMB_SIZE + 12, marginRight: 30 },
  arrow: { position: "absolute", right: 12 },
  thumb: { position: "absolute", left: PADDING, top: PADDING - 1, width: THUMB_SIZE, height: THUMB_SIZE, borderRadius: THUMB_SIZE / 2, backgroundColor: "#D94D43", justifyContent: "center", alignItems: "center", elevation: 3 },
  hint: { color: C.muted, fontSize: 11, lineHeight: 17, marginTop: 8, textAlign: "center" },
});
