import {Ionicons} from "@expo/vector-icons";
import * as Location from "expo-location";
import * as Notifications from "expo-notifications";
import {router} from "expo-router";
import {equalTo,onValue,orderByChild,query,ref,remove,set} from "firebase/database";
import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import MapView,{Marker,Polyline} from "react-native-maps";
import {SafeAreaView} from "react-native-safe-area-context";
import {useAuth} from "@/src/auth";
import {db} from "@/src/firebase";
import {C,s} from "@/src/theme";
import {AppHeader,BottomNav} from "@/src/app-chrome";
import {StudentPass} from "@/src/student-pass";
import {ParentHome} from "@/src/parent-home";
import {StudentChat} from "@/src/student-chat";
import {EmergencyMap} from "@/src/emergency-map";
import {useParentEmergencyAlerts} from "@/src/parent-emergency-alerts";
import {isCoordinate,isSavedLocation} from "@/src/location-data";
import {assignedStudents,type AssignedStudent} from "@/src/boarding-match";
import type {Coordinate,Driver,LiveLocation,NurseryLocation,Route} from "@/src/types";
import {AlertCard,type EmergencyAlert} from "@/src/alert-card";
import {prepareNotifications,showEmergencyNotification} from "@/src/emergency-notifications";

type Tab="home"|"map"|"pickup"|"notifications"|"profile";
type Pickup={lat:number;lng:number;updatedAt:number;parentName?:string};
type Point={latitude:number;longitude:number};
const list=<T,>(v:Record<string,T>|null):T[]=>v?Object.values(v):[];
const initial={latitude:6.9271,longitude:79.8612,latitudeDelta:.08,longitudeDelta:.08};
const n=StyleSheet.create({banner:{marginHorizontal:14,marginBottom:5,backgroundColor:"#d9473f",borderRadius:15,padding:13,flexDirection:"row",alignItems:"center",gap:10},bannerText:{flex:1,color:C.white,fontSize:11,fontWeight:"800"},undo:{position:"absolute",left:16,right:16,bottom:86,backgroundColor:C.navy,borderRadius:15,padding:14,flexDirection:"row",alignItems:"center",justifyContent:"space-between",elevation:8},undoText:{color:C.white,fontSize:11,fontWeight:"700"},undoButton:{color:C.yellow,fontWeight:"900"},empty:{alignItems:"center",padding:40},badge:{position:"absolute",right:2,top:0,minWidth:16,height:16,borderRadius:8,backgroundColor:"#e3463e",alignItems:"center",justifyContent:"center"},badgeText:{color:C.white,fontSize:8,fontWeight:"900"}});

function LiveMap({live,trail,routePoints,pickup,nursery,full=false}:{live?:LiveLocation&{sharing?:boolean};trail:Point[];routePoints:Point[];pickup?:Pickup;nursery?:Coordinate;full?:boolean}){
 const map=useRef<MapView>(null);
 const fit=useCallback(()=>{const coordinates=[...routePoints,...trail,...(nursery?[{latitude:nursery.lat,longitude:nursery.lng}]:[]),...(live?[{latitude:live.lat,longitude:live.lng}]:[]),...(pickup?[{latitude:pickup.lat,longitude:pickup.lng}]:[])];if(coordinates.length)map.current?.fitToCoordinates(coordinates,{edgePadding:{top:50,right:50,bottom:50,left:50},animated:true})},[live,pickup,routePoints,trail,nursery]);
 useEffect(fit,[fit]);
 return <MapView ref={map} style={full?StyleSheet.absoluteFill:s.map} initialRegion={initial} onMapReady={fit}>
  {trail.length>1?<Polyline coordinates={trail} strokeColor={C.blue} strokeWidth={5}/>:null}
  {routePoints.length>1?<Polyline coordinates={routePoints} strokeColor={C.green} strokeWidth={4} lineDashPattern={[8,6]}/>:null}
  {routePoints.map((point,index)=><Marker key={`route-${index}`} coordinate={point} title={`Route point ${index+1}`} pinColor={C.green}/>) }
  {nursery?<Marker coordinate={{latitude:nursery.lat,longitude:nursery.lng}} title="Nursery destination"><View style={[x.bus,{backgroundColor:C.mint}]}><Ionicons name="school" size={22} color={C.green}/></View></Marker>:null}
  {pickup?<Marker coordinate={{latitude:pickup.lat,longitude:pickup.lng}} title="Your pickup point" pinColor={C.orange}/>:null}
  {live?<Marker coordinate={{latitude:live.lat,longitude:live.lng}} title="School bus" description={`${live.speed||0} km/h`}><View style={x.bus}><Ionicons name="bus" size={23} color={C.blue}/></View></Marker>:null}
 </MapView>;
}

export default function Parent(){
 const {user,logout}=useAuth();
 const [tab,setTab]=useState<Tab>("home"),[students,setStudents]=useState<AssignedStudent[]>([]),[selectedId,setSelectedId]=useState(""),[driver,setDriver]=useState<Driver>(),[routeData,setRoute]=useState<Route>(),[live,setLive]=useState<(LiveLocation&{sharing?:boolean})>(),[trail,setTrail]=useState<Point[]>([]),[routePoints,setRoutePoints]=useState<Point[]>([]),[dismissed,setDismissed]=useState<Record<string,boolean>>({}),[undo,setUndo]=useState<EmergencyAlert>(),[topAlert,setTopAlert]=useState<EmergencyAlert>(),[active,setActive]=useState(false),[pickup,setPickup]=useState<Pickup>(),[full,setFull]=useState(false),[saving,setSaving]=useState(false),[message,setMessage]=useState(""),[loading,setLoading]=useState(true);
 const undoTimer=useRef<ReturnType<typeof setTimeout>>();
 const [chatId,setChatId]=useState(""),[nursery,setNursery]=useState<NurseryLocation>(),[emergencyView,setEmergencyView]=useState<EmergencyAlert>(),[pendingEmergency,setPendingEmergency]=useState<{id:string;routeId:string}>();
 const alertTimer=useRef<ReturnType<typeof setTimeout>>();
 const chatStudent=students.find(child=>child.id===chatId);
 const student=students.find(child=>child.id===selectedId)||students[0],routeId=student?.routeId||driver?.routeId,driverId=student?.driverId||routeData?.driverId||driver?.id;
 useEffect(()=>{if(!user)return;return onValue(query(ref(db,"students"),orderByChild("parentUid"),equalTo(user.uid)),v=>{setStudents(assignedStudents(v.val()));setLoading(false)})},[user]);
 useEffect(()=>{setDriver(undefined);setRoute(undefined);if(!student)return;const off:(()=>void)[]=[];if(student.driverId)off.push(onValue(query(ref(db,"drivers"),orderByChild("id"),equalTo(student.driverId)),v=>setDriver(list<Driver>(v.val())[0])));if(student.routeId)off.push(onValue(query(ref(db,"routes"),orderByChild("id"),equalTo(student.routeId)),v=>setRoute(list<Route>(v.val())[0])));return()=>off.forEach(f=>f())},[student]);
 useEffect(()=>{if(!routeData?.driverId||driver)return;return onValue(query(ref(db,"drivers"),orderByChild("id"),equalTo(routeData.driverId)),v=>setDriver(list<Driver>(v.val())[0]))},[routeData,driver]);
 useEffect(()=>{if(!driverId){setLive(undefined);setTrail([]);setActive(false);return}const off=[onValue(ref(db,`liveLocations/${driverId}`),v=>setLive(v.val()||undefined)),onValue(ref(db,`tripStatus/${driverId}/active`),v=>setActive(v.val()===true)),onValue(ref(db,`tripTracks/${driverId}`),v=>setTrail(list<{lat:number;lng:number}>(v.val()).map(p=>({latitude:p.lat,longitude:p.lng}))))];return()=>off.forEach(f=>f())},[driverId]);
 useEffect(()=>{if(!user||!routeId){setPickup(undefined);return}return onValue(ref(db,`routePickupLocations/${routeId}/${user.uid}`),v=>setPickup(v.val()||undefined))},[routeId,user]);
 useEffect(()=>{if(!routeId){setRoutePoints([]);return}return onValue(ref(db,`routeLocations/${routeId}`),v=>setRoutePoints(list<{lat:number;lng:number;updatedAt?:number}>(v.val()).sort((a,b)=>(a.updatedAt||0)-(b.updatedAt||0)).map(p=>({latitude:p.lat,longitude:p.lng}))))},[routeId]);
 useEffect(()=>{prepareNotifications().catch(()=>{})},[]);
 const {alerts,error:alertsError}=useParentEmergencyAlerts(students,alert=>{setTopAlert(alert);showEmergencyNotification("Nursery bus emergency",alert.message,{alertId:alert.id,routeId:alert.routeId}).catch(()=>{});if(alertTimer.current)clearTimeout(alertTimer.current);alertTimer.current=setTimeout(()=>setTopAlert(current=>current?.id===alert.id?undefined:current),7000)});
 useEffect(()=>{setNursery(undefined);if(!driverId)return;return onValue(ref(db,`nurseryLocations/${driverId}`),snapshot=>setNursery(isSavedLocation(snapshot.val())?snapshot.val():undefined))},[driverId]);
 useEffect(()=>{
  function handle(response:Notifications.NotificationResponse){const data=response.notification.request.content.data;if(data.kind==="emergency"&&typeof data.alertId==="string"&&typeof data.routeId==="string")setPendingEmergency({id:data.alertId,routeId:data.routeId})}
  const subscription=Notifications.addNotificationResponseReceivedListener(handle);
  Notifications.getLastNotificationResponseAsync().then(response=>{if(response)handle(response)}).catch(()=>{});
  return()=>subscription.remove();
 },[]);
 useEffect(()=>{if(!pendingEmergency)return;const alert=alerts.find(item=>item.id===pendingEmergency.id&&item.routeId===pendingEmergency.routeId);if(alert){setEmergencyView(alert);setPendingEmergency(undefined);Notifications.clearLastNotificationResponseAsync().catch(()=>{})}},[alerts,pendingEmergency]);
 useEffect(()=>()=>{if(alertTimer.current)clearTimeout(alertTimer.current);if(undoTimer.current)clearTimeout(undoTimer.current)},[]);
 useEffect(()=>{if(!user)return;return onValue(ref(db,`notificationDismissals/${user.uid}`),snapshot=>setDismissed(snapshot.val()||{}))},[user]);
 async function dismissAlert(alert:EmergencyAlert){if(!user)return;await set(ref(db,`notificationDismissals/${user.uid}/${alert.id}`),true);setUndo(alert);if(undoTimer.current)clearTimeout(undoTimer.current);undoTimer.current=setTimeout(()=>setUndo(undefined),5000)}
 async function undoDismiss(){if(!user||!undo)return;await remove(ref(db,`notificationDismissals/${user.uid}/${undo.id}`));setUndo(undefined)}
 async function savePickup(){if(!user||!routeId)return setMessage("No route is assigned to this child.");setSaving(true);setMessage("");try{const permission=await Location.requestForegroundPermissionsAsync();if(permission.status!=="granted")throw new Error("Location permission is required.");const point=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});await set(ref(db,`routePickupLocations/${routeId}/${user.uid}`),{lat:point.coords.latitude,lng:point.coords.longitude,updatedAt:Date.now(),parentName:student?.parentName||user.email||"Parent",routeId,studentIds:students.filter(c=>c.routeId===routeId).map(c=>c.id)});setMessage("Pickup location saved. The driver can see it now.")}catch(e){setMessage(e instanceof Error?e.message:"Could not save location.")}finally{setSaving(false)}}
 if(loading)return <View style={[s.safe,s.empty]}><ActivityIndicator color={C.green}/></View>;
 const online=Boolean(active&&live?.sharing&&live.updatedAt>Date.now()-120000);
 return <SafeAreaView style={s.safe} edges={["top","left","right"]}><View style={{flex:1}}><AppHeader portal="Parent portal" online={tab==="map"||tab==="pickup"?online:undefined}/>{topAlert?<Pressable style={n.banner} onPress={()=>{setEmergencyView(topAlert);setTopAlert(undefined)}}><Ionicons name="warning" size={22} color={C.white}/><Text style={n.bannerText}>{topAlert.message}</Text><Ionicons name="chevron-forward" size={18} color={C.white}/></Pressable>:null}<ScrollView contentContainerStyle={x.content} showsVerticalScrollIndicator={false}>
  {!students.length?<View style={[s.card,s.empty]}><Text style={s.name}>No children linked</Text><Text style={s.subtitle}>Ask the admin to grant access to this email.</Text></View>:null}
  {(tab==="map"||tab==="pickup"||tab==="notifications")&&students.length>1?<ScrollView horizontal contentContainerStyle={x.children} showsHorizontalScrollIndicator={false}>{students.map(child=><Pressable key={child.id} onPress={()=>setSelectedId(child.id)} style={[x.chip,child.id===student?.id&&x.chipOn]}><Text style={[x.chipText,child.id===student?.id&&{color:C.white}]}>{child.name}</Text></Pressable>)}</ScrollView>:null}
  {students.length>0&&tab==="home"?<ParentHome students={students} onTrack={id=>{setSelectedId(id);setTab("map")}} onPasses={()=>setTab("profile")} onMessage={setChatId}/>:null}
  {student&&tab==="map"?<><View style={x.section}><View><Text style={s.eyebrow}>Live journey</Text><Text style={x.title}>{routeData?.name||"Bus tracking"}</Text></View><Pressable style={x.fullButton} onPress={()=>setFull(true)}><Ionicons name="expand" size={16} color={C.blue}/><Text style={x.fullText}>Full View</Text></Pressable></View><View style={x.mapFrame}><LiveMap live={live} trail={trail} routePoints={routePoints} pickup={pickup} nursery={nursery||(isCoordinate(routeData?.destinationLocation)?routeData.destinationLocation:undefined)}/></View><View style={x.legend}><View style={s.row}><Ionicons name="bus-outline" size={15} color={C.blue}/><Text style={x.legendText}> Bus</Text></View><View style={s.row}><Ionicons name="location-outline" size={15} color={C.orange}/><Text style={x.legendText}> Pickup</Text></View><View style={s.row}><Ionicons name="school-outline" size={15} color={C.green}/><Text style={x.legendText}> Nursery</Text></View></View><View style={s.card}><Text style={s.eyebrow}>BUS & DESTINATION</Text><Text style={s.small}>{live?`Bus: ${live.lat.toFixed(5)}, ${live.lng.toFixed(5)} · ${online?"Live":"Last shared position"}`:"Waiting for the driver to share GPS."}</Text><Text style={s.small}>{nursery?`Nursery: ${nursery.lat.toFixed(5)}, ${nursery.lng.toFixed(5)}`:routeData?.destinationLocation?"Nursery destination is marked on the map.":"Your driver has not saved the nursery GPS location yet."}</Text></View></>:null}
  {student&&tab==="pickup"?<><View style={x.pickup}><Ionicons name="location" size={42} color={C.orange}/><Text style={x.title}>Set pickup location</Text><Text style={[s.subtitle,{textAlign:"center"}]}>Stand at the pickup point and save this phone&apos;s current GPS location. Your driver will see it as a map marker.</Text><Pressable disabled={saving} style={[s.button,{width:"100%",backgroundColor:C.green}]} onPress={savePickup}>{saving?<ActivityIndicator color={C.white}/>:<Text style={s.buttonText}>{pickup?"Update current location":"Use my current location"}</Text>}</Pressable></View>{pickup?<View style={s.card}><Text style={s.eyebrow}>Saved pickup point</Text><Text style={x.coordinate}>{pickup.lat.toFixed(6)}, {pickup.lng.toFixed(6)}</Text><Text style={s.small}>Updated {new Date(pickup.updatedAt).toLocaleString()}</Text></View>:null}{message?<Text style={message.includes("saved")?x.success:s.error}>{message}</Text>:null}</>:null}
  {tab==="profile"?<>
    <View style={x.profile}><View style={x.avatar}><Text style={x.avatarText}>{(student?.parentName||user?.email||"P")[0].toUpperCase()}</Text><View style={x.verified}><Ionicons name="checkmark" size={14} color={C.white}/></View></View><Text style={x.profileName}>{student?.parentName||"Parent"}</Text><Text style={[s.subtitle,{textAlign:"center"}]}>{user?.email}</Text><Text style={[s.pill,{marginTop:12}]}>PARENT ACCOUNT</Text></View>
    <View style={x.section}><View><Text style={s.eyebrow}>READY WHEN YOU NEED IT</Text><Text style={x.title}>Student passes</Text></View><Text style={s.pill}>{students.length} LINKED</Text></View>
    <Text style={s.subtitle}>Each child&apos;s own QR code, with their student ID below.</Text>
    {students.map(child=><StudentPass key={child.id} student={child}/>)}
    {!students.length?<View style={s.card}><Text style={s.itemTitle}>No student passes yet</Text><Text style={s.subtitle}>A pass appears when the nursery links your child to this account.</Text></View>:null}
    <Pressable style={x.logoutButton} onPress={async()=>{await logout();router.replace("/")}}><Ionicons name="log-out-outline" size={20} color={C.ink}/><Text style={x.logoutText}>Log out</Text></Pressable>
  </>:null}
  {tab==="notifications"?<><View style={x.section}><View><Text style={s.eyebrow}>Safety updates</Text><Text style={x.title}>Notifications</Text></View><Text style={s.pill}>{alerts.filter(alert=>!dismissed[alert.id]).length} ALERTS</Text></View>{alertsError?<Text style={s.error}>{alertsError}</Text>:null}{alerts.filter(alert=>!dismissed[alert.id]).map(alert=><AlertCard key={alert.id} alert={alert} onDismiss={()=>dismissAlert(alert)} onOpen={()=>setEmergencyView(alert)}/>)}{!alerts.some(alert=>!dismissed[alert.id])?<View style={n.empty}><Ionicons name="notifications-off-outline" size={42} color={C.muted}/><Text style={[x.title,{fontSize:18}]}>No notifications</Text><Text style={s.subtitle}>Emergency messages from your driver will be saved here.</Text></View>:null}</>:null}
 </ScrollView><BottomNav<Tab> active={tab} onChange={setTab} items={[{key:"home",icon:"home-outline",label:"Home"},{key:"map",icon:"map-outline",label:"Track"},{key:"pickup",icon:"location-outline",label:"Pickup"},{key:"notifications",icon:"notifications-outline",label:"Alerts",badge:alerts.filter(alert=>!dismissed[alert.id]).length},{key:"profile",icon:"person-outline",label:"Profile"}]}/>{undo?<View style={n.undo}><Text style={n.undoText}>Notification removed</Text><Pressable onPress={undoDismiss}><Text style={n.undoButton}>UNDO</Text></Pressable></View>:null}</View>
 <Modal visible={Boolean(chatStudent?.driverId)} animationType="slide" onRequestClose={()=>setChatId("")}>{chatStudent?.driverId?<StudentChat key={`${chatStudent.firebaseKey}_${chatStudent.driverId}`} student={chatStudent} driverId={chatStudent.driverId} role="parent" onClose={()=>setChatId("")}/>:null}</Modal>
 <Modal visible={Boolean(emergencyView)} animationType="slide" onRequestClose={()=>setEmergencyView(undefined)}>{emergencyView?<EmergencyMap key={`${emergencyView.routeId}_${emergencyView.id}`} alert={emergencyView} onClose={()=>setEmergencyView(undefined)}/>:null}</Modal>
 <Modal visible={full} animationType="slide" onRequestClose={()=>setFull(false)}><SafeAreaView style={{flex:1}}><LiveMap live={live} trail={trail} routePoints={routePoints} pickup={pickup} nursery={nursery||(isCoordinate(routeData?.destinationLocation)?routeData.destinationLocation:undefined)} full/><Pressable style={x.close} onPress={()=>setFull(false)}><Ionicons name="close" size={23}/><Text style={{fontWeight:"900"}}>Close map</Text></Pressable></SafeAreaView></Modal></SafeAreaView>;
}
const x=StyleSheet.create({
 content:{paddingHorizontal:20,paddingBottom:28},children:{gap:8,paddingBottom:12},chip:{paddingHorizontal:16,paddingVertical:11,borderRadius:16,backgroundColor:C.white,borderWidth:1,borderColor:C.line},chipOn:{backgroundColor:C.green,borderColor:C.green},chipText:{fontSize:12,fontWeight:"700",color:C.ink},
 
 
 title:{fontSize:22,fontWeight:"800",letterSpacing:-.5,color:C.ink,marginTop:7},
 section:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",marginTop:12,gap:8},fullButton:{flexDirection:"row",alignItems:"center",gap:5,padding:12,backgroundColor:"#E7F1F9",borderRadius:14},fullText:{fontSize:11,fontWeight:"800",color:C.blue},mapFrame:{height:340,borderRadius:25,overflow:"hidden",marginTop:18,borderWidth:1,borderColor:C.line},bus:{width:44,height:44,borderRadius:22,backgroundColor:"#D8ECFF",borderWidth:4,borderColor:C.white,alignItems:"center",justifyContent:"center"},legend:{flexDirection:"row",justifyContent:"space-around",padding:16,backgroundColor:C.white,borderRadius:18,marginTop:12},legendText:{fontSize:12,color:C.muted,fontWeight:"600"},
 pickup:{alignItems:"center",backgroundColor:C.white,borderRadius:26,padding:26,marginTop:12,borderWidth:1,borderColor:C.line},coordinate:{fontSize:16,fontWeight:"800",color:C.ink,marginTop:8},success:{color:C.green,fontSize:12,lineHeight:18,backgroundColor:C.mint,padding:14,borderRadius:14,marginTop:12},
 profile:{alignItems:"center",paddingTop:12,paddingBottom:28},profileName:{fontSize:26,fontWeight:"800",letterSpacing:-.7,color:C.ink,marginTop:16},avatar:{width:88,height:88,borderRadius:30,backgroundColor:C.mint,alignItems:"center",justifyContent:"center",borderWidth:4,borderColor:C.white},avatarText:{fontSize:32,fontWeight:"800",color:C.green},verified:{position:"absolute",bottom:-3,right:-3,width:26,height:26,borderRadius:13,backgroundColor:C.green,borderWidth:3,borderColor:C.cream,alignItems:"center",justifyContent:"center"},
 logoutButton:{minHeight:54,marginTop:24,backgroundColor:C.white,borderWidth:1,borderColor:C.line,borderRadius:18,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8},logoutText:{color:C.ink,fontSize:14,fontWeight:"700"},close:{position:"absolute",top:55,left:18,flexDirection:"row",gap:5,alignItems:"center",backgroundColor:C.white,padding:12,borderRadius:18,elevation:5}
});
