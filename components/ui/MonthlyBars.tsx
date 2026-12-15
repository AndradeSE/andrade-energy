import {Text, View} from "react-native";
import {LinearGradient as BarGradient} from "expo-linear-gradient";

type Props = {
  title: string;
  total: string;
  barras: {label:string; value:number|null}[];
  teto:number;
  format:(n:number)=>string;
};

export default function MonthlyBars({title,total,barras,teto,format}:Props) {
  return (
        <View style={{borderWidth:1,borderColor:"#DDE7E1",borderRadius:16,overflow:"hidden",elevation:2,backgroundColor:"white",padding:10,marginBottom:13}}>
          <View style={{flexDirection:"row",justifyContent:"space-between",flexWrap:"wrap",marginBottom:10}}>
            <Text style={{fontWeight:"800",fontSize:16,color:"#002F24"}}>{title}</Text>
            <Text style={{color:"#00653F",fontSize:15,fontWeight:"800"}}>{total}</Text>
          </View>
          {barras.length ? <View style={{height:108,marginTop:4,overflow:"hidden"}}>
            {[0,1,2,3,4,5].map(i=><View key={i} style={{position:"absolute",top:i*16,left:0,right:0,flexDirection:"row",alignItems:"center"}}>
              <Text style={{width:40,fontSize:9,color:"#35534A"}}>{(teto*(5-i)/5).toLocaleString("pt-BR",{maximumFractionDigits:2})}</Text>
              <View style={{flex:1,height:0.6,backgroundColor:"#DDE5E1"}}/>
            </View>)}
            <View style={{flexDirection:"row",gap:8,alignItems:"flex-end",height:102,marginLeft:40,paddingHorizontal:10}}>
            {barras.map((it,i)=><View key={i} accessible accessibilityLabel={it.label+" "+(it.value==null?"sem leitura":format(it.value))} style={{flex:1,alignItems:"center",gap:4}}>
              {it.value==null ? <Text accessibilityLabel="Sem leitura" style={{color:"#70877E"}}>—</Text> : <BarGradient colors={i===barras.length-1?["#128D50","#28AA73"]:["#A7E7B2","#59C98B"]} style={{width:"98%",borderTopLeftRadius:5,borderTopRightRadius:5,height:Math.max(1,80*Math.max(0,it.value)/teto)}}/>}
              <Text numberOfLines={1} style={{fontSize:10,height:13}}>{it.label.slice(0,3)}</Text>
            </View>)}
            </View>
          </View>:<Text>Sem histórico disponível</Text>}
        </View>
  );
}
