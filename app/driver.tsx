import {Ionicons} from "@expo/vector-icons";
import * as Location from "expo-location";
import {router} from "expo-router";
import {equalTo,onValue,orderByChild,push,query,ref,set,update} from "firebase/database";
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View} from "react-native";
import MapView,{Callout,Marker,Polyline} from "react-native-maps";
import {SafeAreaView} from "react-native-safe-area-context";
import {useAuth} from "@/src/auth";
import {backgroundSupported,LOCATION_TASK,publishForeground,startBackgroundTrip,stopBackgroundTrip} from "@/src/background-location";
import {db} from "@/src/firebase";
import {C,s} from "@/src/theme";
import {destinationLabel} from "@/src/brand";
import {AppHeader,BottomNav} from "@/src/app-chrome";
import {activeStudents,assignedStudents,type AssignedStudent} from "@/src/boarding-match";
import {DriverChildren} from "@/src/driver-children";
import {StudentScanner} from "@/src/student-scanner";
import {beginRouteAutoSave,endRouteAutoSave} from "@/src/route-auto-save";
import {useCurrentTime} from "@/src/use-current-time";
import {isStudentAbsent} from "@/src/attendance";
import {DriverChats} from "@/src/student-chat";
import {DriverEmergency} from "@/src/driver-emergency";
import {DriverNursery} from "@/src/driver-nursery";
import {isSavedLocation} from "@/src/location-data";
import type {Driver,LiveLocation,NurseryLocation,Route} from "@/src/types";

type Pickup={lat:number;lng:number;updatedAt:number;parentName?:string;studentIds?:string[]};
type Point={lat:number;lng:number;updatedAt:number};type Tab="home"|"map"|"route"|"children"|"chat";
const list=<T,>(v:Record<string,T>|null):T[]=>v?Object.values(v):[];
const initial={latitude:6.9271,longitude:79.8612,latitudeDelta:.08,longitudeDelta:.08};


export default function DriverScreen(){
 const {driverId,logout}=useAuth();
 const [tab,setTab]=useState<Tab>("home"),[full,setFull]=useState(false),[driver,setDriver]=useState<Driver>(),[routeData,setRoute]=useState<Route>(),[students,setStudents]=useState<AssignedStudent[]>([]),[pickups,setPickups]=useState<Pickup[]>([]),[routePoints,setRoutePoints]=useState<Point[]>([]),[live,setLive]=useState<LiveLocation>(),[sharing,setSharing]=useState(false),[background,setBackground]=useState(false),[message,setMessage]=useState(""),[loading,setLoading]=useState(true);
 const [scanner,setScanner]=useState(false),[childrenLoading,setChildrenLoading]=useState(true),[childrenError,setChildrenError]=useState("");
 const [nursery,setNursery]=useState<NurseryLocation>();
 const now=useCurrentTime();
 const [tripBusy,setTripBusy]=useState(false),[autoSavedAt,setAutoSavedAt]=useState<number>(),[autoSaveError,setAutoSaveError]=useState("");
 const tripLock=useRef(false);
 const activeChildren=activeStudents(students,driverId||"",now),boardedCount=activeChildren.filter(child=>child.status==="boarded").length;
 const absentCount=students.filter(child=>child.driverId===driverId&&child.accessStatus==="active"&&isStudentAbsent(child,now)).length;
 const availablePickups=useMemo(()=>{const availableIds=new Set(activeStudents(students,driverId||"",now).map(child=>child.id));return pickups.filter(pickup=>!pickup.studentIds||pickup.studentIds.some(id=>availableIds.has(id))).map(pickup=>({...pickup,studentIds:pickup.studentIds?.filter(id=>availableIds.has(id))}))},[students,driverId,now,pickups]);
 const foreground=useRef<Location.LocationSubscription>();
 useEffect(()=>{if(!driverId){setLoading(false);setChildrenLoading(false);setStudents([]);return}setChildrenLoading(true);setChildrenError("");const off=[onValue(query(ref(db,"drivers"),orderByChild("id"),equalTo(driverId)),v=>{setDriver(list<Driver>(v.val())[0]);setLoading(false)}),onValue(query(ref(db,"students"),orderByChild("driverId"),equalTo(driverId)),v=>{setStudents(assignedStudents(v.val()));setChildrenLoading(false);setChildrenError("")},()=>{setStudents([]);setChildrenLoading(false);setChildrenError("Could not load assigned children. Check your connection and access.")}),onValue(ref(db,`liveLocations/${driverId}`),v=>setLive(v.val()||undefined))];Location.hasStartedLocationUpdatesAsync(LOCATION_TASK).then(a=>{setSharing(a);setBackground(a)}).catch(()=>{});return()=>off.forEach(f=>f())},[driverId]);
 useEffect(()=>{if(!driver?.routeId){setRoute(undefined);setPickups([]);setRoutePoints([]);return}const off=[onValue(query(ref(db,"routes"),orderByChild("id"),equalTo(driver.routeId)),v=>setRoute(list<Route>(v.val())[0])),onValue(ref(db,`routePickupLocations/${driver.routeId}`),v=>setPickups(list<Pickup>(v.val()))),onValue(ref(db,`routeLocations/${driver.routeId}`),v=>setRoutePoints(list<Point>(v.val()).sort((a,b)=>a.updatedAt-b.updatedAt)))];return()=>off.forEach(f=>f())},[driver?.routeId]);
 useEffect(()=>{setNursery(undefined);if(!driverId)return;return onValue(ref(db,`nurseryLocations/${driverId}`),snapshot=>setNursery(isSavedLocation(snapshot.val())?snapshot.val():undefined))},[driverId]);
 useEffect(()=>{setAutoSavedAt(undefined);setAutoSaveError("");if(!driverId)return;return onValue(ref(db,`tripStatus/${driverId}`),snapshot=>{const status=snapshot.val();setAutoSavedAt(status?.lastAutoRoutePointAt);setAutoSaveError(status?.routeAutoSaveError||"")})},[driverId]);
 async function start(){
  if(tripLock.current)return;
  if(!driverId)return setMessage("No driver ID linked to this account.");
  tripLock.current=true;setTripBusy(true);setMessage("Starting GPS...");
  try{
   if(await backgroundSupported()){
    await startBackgroundTrip(driverId);setBackground(true);setMessage("GPS is live. Route points auto-save every 10 minutes.");
   }else{
    const permission=await Location.requestForegroundPermissionsAsync();
    if(permission.status!=="granted")throw new Error("Location permission denied.");
    const startedAt=Date.now();
    await set(ref(db,`tripTracks/${driverId}`),null);
    await beginRouteAutoSave(driverId,startedAt);
    await set(ref(db,`tripStatus/${driverId}`),{active:true,startedAt});
    foreground.current=await Location.watchPositionAsync({accuracy:Location.Accuracy.BestForNavigation,timeInterval:3000,distanceInterval:0},point=>publishForeground(driverId,point).then(()=>setMessage(`GPS sent at ${new Date().toLocaleTimeString()}`)).catch(()=>setMessage("GPS could not be shared. Check your connection.")));
    setMessage("GPS is live. Keep the app open; route points auto-save every 10 minutes.");
   }
   setSharing(true);
  }catch(error){
   foreground.current?.remove();foreground.current=undefined;
   await endRouteAutoSave().catch(()=>{});
   await set(ref(db,`tripStatus/${driverId}/active`),false).catch(()=>{});
   setSharing(false);setBackground(false);setMessage(error instanceof Error?error.message:"Could not start GPS");
  }finally{tripLock.current=false;setTripBusy(false)}
 }
 async function stop(){
  if(!driverId||tripLock.current)return;
  tripLock.current=true;setTripBusy(true);
  try{
   foreground.current?.remove();foreground.current=undefined;
   if(background)await stopBackgroundTrip(driverId);
   else{
    await update(ref(db),{[`tripStatus/${driverId}/active`]:false,[`tripStatus/${driverId}/stoppedAt`]:Date.now(),[`liveLocations/${driverId}/sharing`]:false});
    await endRouteAutoSave();
   }
   setSharing(false);setBackground(false);setMessage("Trip stopped. Automatic route saving is paused.");
  }catch(error){setMessage(error instanceof Error?error.message:"Could not stop GPS")}
  finally{tripLock.current=false;setTripBusy(false)}
 }
 async function saveRoutePoint(){if(!driver?.routeId)return setMessage("No route assigned.");setMessage("Getting current location...");try{const permission=await Location.requestForegroundPermissionsAsync();if(permission.status!=="granted")throw new Error("Location permission is required.");const point=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});await set(push(ref(db,`routeLocations/${driver.routeId}`)),{lat:point.coords.latitude,lng:point.coords.longitude,updatedAt:Date.now(),driverId,label:`Route point ${routePoints.length+1}`});setMessage("Route location saved and shared with parents.")}catch(e){setMessage(e instanceof Error?e.message:"Could not save route point.")}}
 if(loading)return <View style={[s.safe,s.empty]}><ActivityIndicator color={C.green}/></View>;
 return <SafeAreaView style={s.safe} edges={["top","left","right"]}><View style={{flex:1}}><AppHeader portal="Driver console" online={sharing}/><ScrollView contentContainerStyle={x.screen} showsVerticalScrollIndicator={false}>
  {tab==="home"?<><View style={x.greeting}><Text style={s.eyebrow}>A GOOD DAY FOR A SAFE JOURNEY</Text><Text style={x.welcome}>Let&apos;s get them there.</Text><Text style={s.subtitle}>Your route, your riders. All in one place.</Text></View><View style={x.vehicle}><View style={s.between}><View style={[s.row,{gap:8}]}><Ionicons name="bus-outline" size={20} color={C.yellow}/><Text style={x.vehicleLabel}>YOUR VEHICLE</Text></View>{sharing?<Text style={x.livePill}>GPS LIVE</Text>:null}</View><Text style={x.vehicleName}>{driver?.vehicle||"No vehicle assigned"}</Text><Text style={x.vehicleSub}>{driver?.name} · {driver?.id}</Text><Pressable style={[s.button,{backgroundColor:sharing?C.orange:C.green}]} disabled={tripBusy} onPress={sharing?stop:start}>{tripBusy?<ActivityIndicator color={C.white}/>:<Text style={s.buttonText}>{sharing?"Stop trip & GPS":"Start trip & share GPS"}</Text>}</Pressable></View><DriverEmergency driverId={driverId||""} live={live}/>{message?<Text style={s.error}>{message}</Text>:null}<View style={x.grid}><View style={x.stat}><View style={x.statIcon}><Ionicons name="location-outline" size={21} color={C.green}/></View><Text style={x.statValue}>{availablePickups.length}</Text><Text style={x.statLabel}>PARENT PICKUPS</Text></View><View style={x.stat}><View style={x.statIcon}><Ionicons name="people-outline" size={21} color={C.green}/></View><Text style={x.statValue}>{activeChildren.length}</Text><Text style={x.statLabel}>AVAILABLE CHILDREN</Text></View></View><Pressable accessibilityRole="button" onPress={()=>setScanner(true)} disabled={!driverId||childrenLoading||Boolean(childrenError)||!activeChildren.length} style={[s.card,{flexDirection:"row",alignItems:"center",gap:12},(!driverId||childrenLoading||Boolean(childrenError)||!activeChildren.length)&&{opacity:.5}]}><View style={s.itemIcon}><Ionicons name="qr-code-outline" size={25} color={C.green}/></View><View style={{flex:1}}><Text style={s.itemTitle}>Scan & board a child</Text><Text style={s.small}>{boardedCount} of {activeChildren.length} available children boarded</Text></View><Ionicons name="chevron-forward" size={20} color={C.green}/></Pressable><Pressable disabled={tripBusy} style={x.logoutButton} onPress={async()=>{if(sharing)await stop();await logout();router.replace("/")}}><Text style={x.logoutText}>Log out</Text></Pressable></>:null}
  {tab==="map"?<><View style={x.mapTitle}><View><Text style={s.eyebrow}>Route pickup map</Text><Text style={x.heading}>{availablePickups.length} parent locations</Text></View><Pressable style={x.fullButton} onPress={()=>setFull(true)}><Ionicons name="expand" size={16} color={C.blue}/><Text style={x.fullText}>Full View</Text></Pressable></View><View style={x.mapWrap}><DriverMap live={live} pickups={availablePickups} routePoints={routePoints} nursery={nursery}/></View><Text style={x.hint}>Orange: parent pickup · Green: route point · Blue: bus · Nursery: destination</Text></>:null}
  {tab==="route"?<><View style={x.routeHero}><Ionicons name="navigate-circle" size={48} color={C.green}/><Text style={x.heading}>{routeData?.name||"No route assigned"}</Text><Text style={s.subtitle}>{routeData?`${routeData.start} → ${destinationLabel(routeData.destination || "")}`:"Ask admin to assign a route."}</Text><View style={[s.card,{width:"100%",backgroundColor:C.mint,alignItems:"center"}]}><Ionicons name="timer-outline" size={24} color={C.green}/><Text style={[s.itemTitle,{marginTop:8}]}>{sharing&&driver?.routeId?"Auto-save is on":"Auto-save is paused"}</Text><Text style={[s.small,{textAlign:"center"}]}>A current GPS route point is saved every 10 minutes during your active trip.</Text>{autoSavedAt?<Text style={s.small}>Last auto-save: {new Date(autoSavedAt).toLocaleTimeString()}</Text>:null}{!sharing?<Text style={s.small}>Start a trip from Home to enable it.</Text>:null}</View>{autoSaveError?<Text style={s.error}>{autoSaveError}</Text>:null}<Pressable style={[s.button,{width:"100%",backgroundColor:C.green}]} onPress={saveRoutePoint}><Text style={s.buttonText}>Save a route point now</Text></Pressable></View>{message?<Text style={message.includes("saved")?x.success:s.error}>{message}</Text>:null}<DriverNursery driverId={driverId||""} nursery={nursery}/><View style={s.card}><View style={s.between}><Text style={s.eyebrow}>Saved route points</Text><Text style={s.pill}>{routePoints.length} POINTS</Text></View>{routePoints.map((point,i)=><View style={s.item} key={`${point.updatedAt}-${i}`}><View style={s.itemIcon}><Text>{i+1}</Text></View><View><Text style={s.itemTitle}>Route point {i+1}</Text><Text style={s.itemSub}>{point.lat.toFixed(5)}, {point.lng.toFixed(5)}</Text></View></View>)}</View></>:null}
  {tab==="children"?<DriverChildren students={activeChildren} driverId={driverId||""} loading={childrenLoading} error={childrenError} absentCount={absentCount} onScan={()=>setScanner(true)}/>:null}
  {tab==="chat"?<DriverChats driverId={driverId||""} students={students}/>:null}
 </ScrollView><BottomNav<Tab> active={tab} onChange={setTab} items={[{key:"home",icon:"home-outline",label:"Home"},{key:"map",icon:"map-outline",label:"Map"},{key:"route",icon:"navigate-outline",label:"Route"},{key:"children",icon:"people-outline",label:"Children"},{key:"chat",icon:"chatbubbles-outline",label:"Chat"}]}/></View>

 <Modal visible={scanner} animationType="slide" onRequestClose={()=>setScanner(false)}>{scanner?<StudentScanner driverId={driverId||""} onClose={()=>setScanner(false)}/>:null}</Modal>
 <Modal visible={full} animationType="slide" onRequestClose={()=>setFull(false)}><SafeAreaView style={{flex:1}}><DriverMap live={live} pickups={availablePickups} routePoints={routePoints} nursery={nursery}/><Pressable style={x.close} onPress={()=>setFull(false)}><Ionicons name="close" size={23}/><Text style={{fontWeight:"900"}}>Close map</Text></Pressable></SafeAreaView></Modal></SafeAreaView>;
}
function DriverMap({live,pickups,routePoints,nursery}:{live?:LiveLocation;pickups:Pickup[];routePoints:Point[];nursery?:NurseryLocation}){
 const map=useRef<MapView>(null);
 const fit=useCallback(()=>{const coordinates=[...routePoints.map(p=>({latitude:p.lat,longitude:p.lng})),...(live?[{latitude:live.lat,longitude:live.lng}]:[]),...pickups.map(p=>({latitude:p.lat,longitude:p.lng})),...(nursery?[{latitude:nursery.lat,longitude:nursery.lng}]:[])];if(coordinates.length)map.current?.fitToCoordinates(coordinates,{edgePadding:{top:50,right:45,bottom:50,left:45},animated:true})},[live,pickups,routePoints,nursery]);
 useEffect(fit,[fit]);
 return <MapView ref={map} style={StyleSheet.absoluteFill} initialRegion={initial} onMapReady={fit}>{nursery?<Marker coordinate={{latitude:nursery.lat,longitude:nursery.lng}} title="Nursery destination"><View style={[x.bus,{backgroundColor:C.mint}]}><Ionicons name="school" size={23} color={C.green}/></View></Marker>:null}{routePoints.length>1?<Polyline coordinates={routePoints.map(p=>({latitude:p.lat,longitude:p.lng}))} strokeColor={C.green} strokeWidth={4}/>:null}{routePoints.map((p,i)=><Marker key={`r-${p.updatedAt}-${i}`} coordinate={{latitude:p.lat,longitude:p.lng}} title={`Route point ${i+1}`} pinColor={C.green}/>) }{live?<Marker coordinate={{latitude:live.lat,longitude:live.lng}} title="Your bus"><View style={x.bus}><Ionicons name="bus" size={23} color={C.blue}/></View></Marker>:null}{pickups.map((p,i)=><Marker key={`${p.lat}-${p.lng}-${i}`} coordinate={{latitude:p.lat,longitude:p.lng}} pinColor={C.orange}><Callout><View style={x.callout}><Text style={x.calloutTitle}>{p.parentName||"Parent pickup"}</Text><Text style={x.calloutText}>{p.studentIds?.length||0} linked children</Text></View></Callout></Marker>)}</MapView>}
const x=StyleSheet.create({greeting:{paddingTop:4,paddingBottom:22},welcome:{fontSize:28,fontWeight:"800",color:C.ink,letterSpacing:-.8,marginTop:8},statIcon:{width:38,height:38,borderRadius:13,backgroundColor:C.mint,alignItems:"center",justifyContent:"center",marginBottom:14},header:{height:70,paddingHorizontal:20,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},dot:{width:12,height:12,borderRadius:6},screen:{paddingHorizontal:20,paddingBottom:28},vehicle:{backgroundColor:C.navy,borderRadius:28,padding:24},vehicleLabel:{color:"#9ec0ca",fontSize:11,fontWeight:"800"},livePill:{fontSize:10,fontWeight:"900",color:"#69e0a6",backgroundColor:"#184d3e",padding:7,borderRadius:15,overflow:"hidden"},vehicleName:{color:C.white,fontSize:27,fontWeight:"900",marginTop:7},vehicleSub:{color:"#9ec0ca",marginTop:5},mapTitle:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingVertical:12},heading:{fontSize:21,fontWeight:"900",color:C.ink,marginTop:4},mapWrap:{height:340,borderRadius:25,overflow:"hidden",borderWidth:1,borderColor:C.line},bus:{width:44,height:44,borderRadius:22,backgroundColor:"#d8ecff",borderWidth:4,borderColor:C.white,alignItems:"center",justifyContent:"center"},hint:{fontSize:10,color:C.muted,textAlign:"center",marginTop:10},callout:{minWidth:150,padding:5},calloutTitle:{fontSize:13,fontWeight:"900",color:C.ink},calloutText:{fontSize:10,color:C.muted,marginTop:3},grid:{flexDirection:"row",gap:12,marginTop:16},stat:{flex:1,backgroundColor:C.white,borderRadius:23,padding:18,borderWidth:1,borderColor:C.line},statValue:{fontSize:30,fontWeight:"800",color:C.green},statLabel:{fontSize:10,fontWeight:"800",color:C.muted,marginTop:6},routeHero:{alignItems:"center",backgroundColor:C.white,borderRadius:26,padding:24,marginTop:10,borderWidth:1,borderColor:C.line},success:{color:"#207c57",fontSize:12,backgroundColor:"#e8f7ef",padding:12,borderRadius:12,marginTop:10},fullButton:{flexDirection:"row",alignItems:"center",gap:5,padding:10,backgroundColor:"#eaf4fe",borderRadius:12},fullText:{fontSize:11,fontWeight:"900",color:C.blue},logoutButton:{marginTop:18,alignItems:"center",padding:13},logoutText:{fontWeight:"800",color:C.muted},nav:{height:76,backgroundColor:C.white,borderTopWidth:1,borderTopColor:C.line,flexDirection:"row",paddingVertical:7},navItem:{flex:1,alignItems:"center"},navIcon:{width:38,height:33,borderRadius:13,alignItems:"center",justifyContent:"center"},navOn:{backgroundColor:C.green},navLabel:{fontSize:9,fontWeight:"800",color:C.muted,marginTop:2},close:{position:"absolute",top:55,left:18,flexDirection:"row",gap:5,alignItems:"center",backgroundColor:C.white,padding:12,borderRadius:18,elevation:5}});
