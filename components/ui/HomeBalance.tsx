import { OverdueNotice, type Bill } from "./OverdueNotice";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";

type Props = {
  bills?: Bill[];
  badge?: string;
  title: string;
  value: string;
  details: { label: string; value: string }[];
  progress?: number;
  footer?: { label: string; value: string; action: string; onPress: () => void };
};

export default function HomeBalance({ bills, title, value, details, progress, badge, footer }: Props) {
  const single = details.length===1;
  const [hidden, setHidden] = useState(false);
  return (
    <LinearGradient colors={["#006949", "#002C23"]} start={{x:0,y:0}} end={{x:1,y:1}} style={s.card}>
      {[0,1,2,3,4,5,6,7].map(i => (
        <View key={i} pointerEvents="none" style={[s.arc, {right: -186 + i*4, top: -208 + i*4, width: 320-i*14, height:320-i*14}]} />
      ))}
      <View style={s.row}>
        <Text style={s.title}>{title}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={hidden ? "Mostrar valores do resumo" : "Ocultar valores do resumo"} onPress={() => setHidden(!hidden)} style={s.eye}>
          <Ionicons name={hidden ? "eye-off-outline" : "eye-outline"} size={22} color="white" />
        </TouchableOpacity>
      </View>
      <View style={s.row}><Text adjustsFontSizeToFit numberOfLines={1} style={[s.amount,{flexShrink:1}]}>{hidden ? "•••••" : value}</Text>{!hidden && badge ? <Text style={{backgroundColor:"#D3FF7E",borderRadius:12,paddingHorizontal:12,paddingVertical:5,fontSize:14,fontWeight:"800",color:"#053624"}}>↗ {badge}</Text> : null}</View>
      {progress != null && !hidden && (
        <View style={[s.row,{marginBottom:8}]}><View style={s.track}><View style={[s.fill, {width: `${Math.min(100, Math.max(0, progress * 100))}%`}]} /></View><Text style={s.label}>{Math.round(progress*100)}%</Text></View>
      )}
      <View style={[s.row,{borderTopWidth:0.7,borderColor:"#FFFFFF99",paddingTop:8}]}>
        {details.map(({label,value},i) => (
          <View key={label} style={single?{flex:1,flexDirection:"row",justifyContent:"space-between",alignItems:"center"}:{flex:1,borderLeftWidth:i?0.7:0,borderColor:"#FFFFFF88",paddingLeft:i?18:0}}>
            <Text style={s.label}>{label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={s.detail}>{hidden ? "•••••" : value}</Text>
          </View>
        ))}
      </View>
      {bills && <OverdueNotice bills={bills} hidden={hidden} />}
      {footer ? (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={footer.action} onPress={footer.onPress} style={s.footer}>
          <View style={{flex:1}}><Text style={s.label}>{footer.label}</Text><Text numberOfLines={1} adjustsFontSizeToFit style={s.detail}>{hidden ? "•••••" : footer.value}</Text></View>
          <Text style={s.footerAction}>{footer.action}</Text>
          <Ionicons name="chevron-forward" size={18} color="white" />
        </TouchableOpacity>
      ) : null}
    </LinearGradient>
  );
}
const s = StyleSheet.create({
  card:{paddingHorizontal:16,paddingTop:1,paddingBottom:13,borderRadius:16,overflow:"hidden",marginBottom:10},
  arc:{position:"absolute",width:320,height:320,borderRadius:160,borderWidth:1,borderColor:"rgba(190,255,208,.28)"},
  row:{flexDirection:"row",alignItems:"center",gap:12},
  eye:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  title:{color:"#FFFFFF",fontSize:16,fontWeight:"600"},
  amount:{color:"white",fontWeight:"800",fontSize:30,marginBottom:7},
  track:{height:10,borderRadius:4,backgroundColor:"#ffffff35",flex:1},
  fill:{height:10,borderRadius:4,backgroundColor:"#ABFAC8"},
  label:{color:"#D3F4E7",fontSize:13},
  footer:{flexDirection:"row",alignItems:"center",gap:6,marginTop:10,paddingTop:10,borderTopWidth:0.7,borderColor:"#FFFFFF99"},
  footerAction:{color:"white",fontSize:14,fontWeight:"800"},
  detail:{color:"white",fontSize:16,fontWeight:"700",marginTop:3},
});
