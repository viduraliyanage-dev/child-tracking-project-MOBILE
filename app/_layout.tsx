import "@/src/background-location";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { AuthProvider, useAuth } from "@/src/auth";
import { AppGuideProvider } from "@/src/app-guide";

export default function RootLayout() {
  return <AuthProvider><AppGuideProvider><StatusBar style="dark" /><RoleStack /></AppGuideProvider></AuthProvider>;
}

function RoleStack() {
  const { user, role, loading } = useAuth();
  return <Stack screenOptions={{ headerShown: false, animation: "fade" }}>
    <Stack.Screen name="index" />
    <Stack.Protected guard={!loading && Boolean(user) && role === "parent"}>
      <Stack.Screen name="parent" />
    </Stack.Protected>
    <Stack.Protected guard={!loading && Boolean(user) && role === "driver"}>
      <Stack.Screen name="driver" />
    </Stack.Protected>
  </Stack>;
}
