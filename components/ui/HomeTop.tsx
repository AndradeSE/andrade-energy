import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import PortalAnimatedLogo from "../brand/PortalAnimatedLogo";
import { Image,Text,View,TouchableOpacity,StatusBar } from "react-native";
import {Ionicons} from "@expo/vector-icons";
const ink="#042F26";
export default function HomeTop({greeting,photo,menu,bell,count,search,profile,unit,select,details,expanded}:{
 details?:()=>void;expanded?:boolean;greeting:string;photo?:string|null;menu:()=>void;bell:()=>void;count:number;search?:()=>void;profile:()=>void;unit?:string;select?:()=>void;
}){
 useFocusEffect(useCallback(()=>{const t=setTimeout(()=>StatusBar.setBarStyle("dark-content"),200);return ()=>clearTimeout(t)},[]));
 return <View style={{backgroundColor:"#F7F9F7",paddingHorizontal:16,paddingBottom:6}}>
 <StatusBar barStyle="dark-content" backgroundColor="#F7F9F7"/>
 <View style={{flexDirection:"row",alignItems:"center",height:54,gap:8}}>
 <TouchableOpacity accessibilityLabel="Menu Andrade Energy" style={{flex:1}} onPress={menu}><View renderToHardwareTextureAndroid pointerEvents="none" style={{width:170,height:50,justifyContent:"center",alignItems:"center",overflow:"hidden"}}><View style={{transform:[{scale:0.61}]}}><PortalAnimatedLogo animate={false}/></View></View></TouchableOpacity>
 {search&&<TouchableOpacity accessibilityLabel="Pesquisar" onPress={search} hitSlop={7}><Ionicons name="search-outline" size={21} color={ink}/></TouchableOpacity>}
 <TouchableOpacity accessibilityLabel="Notificações" onPress={bell} style={{padding:7}}><Ionicons name="notifications-outline" size={23} color={ink}/>{count>0&&<View style={{position:"absolute",top:4,right:6,width:9,height:9,borderRadius:6,backgroundColor:"#EA5549"}}/>}</TouchableOpacity>
 <TouchableOpacity accessibilityLabel="Perfil" onPress={profile} style={{backgroundColor:"#DBF4E3",width:36,height:36,alignItems:"center",justifyContent:"center",borderRadius:18,overflow:"hidden"}}>{photo?<Image source={{uri:photo}} style={{width:36,height:36}}/>:<Ionicons name="person-outline" color={ink} size={21}/>}</TouchableOpacity>
 </View>
 <View style={{flexDirection:"row",alignItems:"center"}}><Text style={{flex:1,fontSize:24,fontWeight:"900",color:ink,letterSpacing:-0.6}} numberOfLines={1}>{greeting}</Text>{details&&<TouchableOpacity accessibilityRole="button" accessibilityState={{expanded}} hitSlop={6} onPress={details} style={{flexDirection:"row",alignItems:"center",gap:4,padding:6}}><Text style={{fontWeight:"700",fontSize:13,color:"#00583D"}}>{expanded?"Ocultar":"Detalhes"}</Text><Ionicons name={expanded?"chevron-up":"chevron-down"} size={15} color={ink}/></TouchableOpacity>}</View>
 {unit&&<TouchableOpacity onPress={select} style={{flexDirection:"row",alignItems:"center",gap:8,paddingVertical:7}}><Ionicons name="home-outline" size={19} color={ink}/><Text numberOfLines={1} style={{flexShrink:1,fontSize:15,color:ink}}>{unit}</Text><Ionicons name="chevron-down" size={16} color={ink}/></TouchableOpacity>}
 </View>
}