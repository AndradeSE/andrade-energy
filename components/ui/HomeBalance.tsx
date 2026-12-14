import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";

type Props = {
  title: string;
  value: string;
  details: { label: string; value: string }[];
  progress?: number;
};

export default function HomeBalance({ title, value, details, progress }: Props) {
  const [hidden, setHidden] = useState(false);
  return (
    <LinearGradient colors={["#004637", "#007553"]} start={{x:0,y:0}} end={{x:1,y:1}} style={s.card}>
      {[0,1,2,3,4,5,6,7].map(i => (
        <View key={i} pointerEvents="none" style={[s.arc, {right: -205 + i*12, top: -175 + i*9}]} />
      ))}
      <View style={s.row}>
        <Text style={s.title}>{title}</Text>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={hidden ? "Mostrar valores do resumo" : "Ocultar valores do resumo"} onPress={() => setHidden(!hidden)} style={s.eye}>
          <Ionicons name={hidden ? "eye-off-outline" : "eye-outline"} size={22} color="white" />
        </TouchableOpacity>
      </View>
      <Text adjustsFontSizeToFit numberOfLines={1} style={s.amount}>{hidden ? "•••••" : value}</Text>
      {progress != null && !hidden && (
        <View style={s.track}><View style={[s.fill, {width: `${Math.min(100, Math.max(0, progress * 100))}%`}]} /></View>
      )}
      <View style={s.row}>
        {details.map(({label,value}) => (
          <View key={label} style={{flex:1}}>
            <Text style={s.label}>{label}</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit style={s.detail}>{hidden ? "•••••" : value}</Text>
          </View>
        ))}
      </View>
    </LinearGradient>
  );
}
const s = StyleSheet.create({
  card:{paddingHorizontal:20,paddingTop:10,paddingBottom:19,borderRadius:24,overflow:"hidden",marginBottom:16},
  arc:{position:"absolute",width:320,height:320,borderRadius:160,borderWidth:1,borderColor:"rgba(190,255,208,.11)"},
  row:{flexDirection:"row",alignItems:"center",gap:12},
  eye:{width:44,height:44,alignItems:"center",justifyContent:"center"},
  title:{flex:1,color:"#E0FFF2",fontSize:15,fontWeight:"600"},
  amount:{color:"white",fontWeight:"800",fontSize:35,marginBottom:15},
  track:{height:6,borderRadius:4,backgroundColor:"#ffffff35",marginBottom:15},
  fill:{height:6,borderRadius:4,backgroundColor:"#ACF58B"},
  label:{color:"#D3F4E7",fontSize:13},
  detail:{color:"white",fontSize:17,fontWeight:"700",marginTop:3},
});
