import "@/src/background-location";import {Stack} from "expo-router";import {StatusBar} from "expo-status-bar";import {AuthProvider} from "@/src/auth";
export default function RootLayout(){return <AuthProvider><StatusBar style="dark"/><Stack screenOptions={{headerShown:false,animation:"fade"}}/></AuthProvider>}
