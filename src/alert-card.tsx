import {useRef} from "react";
import {Animated,PanResponder,Pressable,StyleSheet,Text,View} from "react-native";
import {Ionicons} from "@expo/vector-icons";
import {C} from "./theme";
import type {EmergencyAlert} from "./emergency-data";
export type {EmergencyAlert} from "./emergency-data";

export function AlertCard({alert,onDismiss,onOpen}:{alert:EmergencyAlert;onDismiss:()=>void;onOpen?:()=>void}){
 const x=useRef(new Animated.Value(0)).current;
 const pan=useRef(PanResponder.create({onMoveShouldSetPanResponder:(_,g)=>Math.abs(g.dx)>10,onPanResponderMove:(_,g)=>x.setValue(g.dx),onPanResponderRelease:(_,g)=>{if(Math.abs(g.dx)>100)Animated.timing(x,{toValue:g.dx>0?500:-500,duration:180,useNativeDriver:true}).start(onDismiss);else Animated.spring(x,{toValue:0,useNativeDriver:true}).start()}})).current;
 return <View style={styles.under}><Text style={styles.remove}>Remove</Text><Animated.View {...pan.panHandlers} style={[styles.card,{transform:[{translateX:x}]}]}><View style={styles.icon}><Ionicons name="warning-outline" size={23} color="#c83e36"/></View><Pressable accessibilityRole="button" accessibilityLabel="Open emergency driver location" disabled={!onOpen} onPress={onOpen} style={{flex:1}}><Text style={styles.title}>Emergency alert</Text><Text style={styles.message}>{alert.message}</Text><Text style={styles.meta}>{alert.driverName} · {alert.vehicle||alert.driverId} · {new Date(alert.createdAt).toLocaleString()}</Text>{onOpen?<View style={{flexDirection:"row",alignItems:"center",gap:6,marginTop:12}}><Ionicons name="map-outline" size={17} color={C.blue}/><Text style={{color:C.blue,fontSize:12,fontWeight:"800"}}>{alert.location?"View emergency location":"View driver map"}</Text></View>:null}</Pressable></Animated.View></View>;
}
const styles=StyleSheet.create({under:{backgroundColor:"#d9473f",borderRadius:18,marginTop:11,justifyContent:"center"},remove:{position:"absolute",right:18,color:C.white,fontWeight:"900"},card:{backgroundColor:C.white,borderWidth:1,borderColor:"#ffd1cd",borderRadius:18,padding:15,flexDirection:"row",gap:12},icon:{width:42,height:42,borderRadius:21,backgroundColor:"#ffebe9",alignItems:"center",justifyContent:"center"},title:{fontSize:13,fontWeight:"900",color:"#c83e36"},message:{fontSize:13,lineHeight:20,fontWeight:"600",color:C.ink,marginTop:3},meta:{fontSize:11,color:C.muted,marginTop:6}});
