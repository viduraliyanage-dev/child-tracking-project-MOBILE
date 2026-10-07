import {Platform} from "react-native";
import * as Notifications from "expo-notifications";

Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:true})});

export async function prepareNotifications(){
 if(Platform.OS==="android")await Notifications.setNotificationChannelAsync("emergency",{name:"Emergency alerts",importance:Notifications.AndroidImportance.MAX,vibrationPattern:[0,300,180,300],lightColor:"#EF4444",sound:"default"});
 const current=await Notifications.getPermissionsAsync();
 if(current.status!=="granted")await Notifications.requestPermissionsAsync();
}

export async function showEmergencyNotification(title:string,body:string,data:Record<string,unknown>={}){
 await Notifications.scheduleNotificationAsync({content:{title,body,sound:"default",color:"#EF4444",data:{kind:"emergency",...data}},trigger:null});
}
