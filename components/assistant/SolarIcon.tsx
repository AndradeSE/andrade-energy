import {useEffect, useRef, useState} from "react";
import {AccessibilityInfo, Animated, Easing, Image, View} from "react-native";
import {useMobileTheme} from "../../theme/MobileTheme";

type Props = {
  /** Pensando ou conectando: rastro dourado girando em volta do disco. */
  busy?: boolean;
  /** Ouvindo: ondas douradas saindo do disco. */
  listening?: boolean;
  size?: number;
};

// Disco da marca + sinais de assistente: brilho visível maior que o disco,
// estrela fora da borda, ponta de balão de fala e estados animados.
export default function SolarIcon({busy=false,listening=false,size=64}:Props) {
  const glow=useRef(new Animated.Value(0)).current;
  const spark=useRef(new Animated.Value(0)).current;
  const spin=useRef(new Animated.Value(0)).current;
  const ripple=useRef(new Animated.Value(0)).current;
  const [reduce,setReduce]=useState(true);
  // No tema escuro o disco verde some no fundo: anel claro e brilho mais forte.
  const {dark}=useMobileTheme();
  useEffect(()=>{
    let active=true;
    const sub=AccessibilityInfo.addEventListener("reduceMotionChanged",setReduce);
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduce(v)}).catch(()=>{});
    return ()=>{active=false;sub.remove()};
  },[]);
  useEffect(()=>{
    if(reduce)return;
    const tween=(value:Animated.Value,toValue:number,duration:number)=>Animated.timing(value,{toValue,duration,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false});
    const glowLoop=Animated.loop(Animated.sequence([tween(glow,1,1400),tween(glow,0,1400)]));
    const fast=busy||listening;
    const sparkLoop=Animated.loop(Animated.timing(spark,{toValue:1,duration:fast?1400:3200,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}));
    glowLoop.start();sparkLoop.start();
    return ()=>{glowLoop.stop();sparkLoop.stop();glow.setValue(0);spark.setValue(0)};
  },[glow,spark,reduce,busy,listening]);
  useEffect(()=>{
    if(!busy||reduce)return;
    const loop=Animated.loop(Animated.timing(spin,{toValue:1,duration:1100,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
    loop.start();
    return ()=>{loop.stop();spin.setValue(0)};
  },[spin,reduce,busy]);
  useEffect(()=>{
    if(!listening||reduce)return;
    const loop=Animated.loop(Animated.timing(ripple,{toValue:1,duration:1400,easing:Easing.out(Easing.quad),useNativeDriver:true,isInteraction:false}));
    loop.start();
    return ()=>{loop.stop();ripple.setValue(0)};
  },[ripple,reduce,listening]);

  const disc=size*.86;
  const glowSize=size*1.28;
  const ringSize=size*1.06;
  const sparkSize=size*.34;
  const tail=size*.27;
  const rippleStyle=(offset:number)=>{
    const t=offset?ripple.interpolate({inputRange:[0,.5,.501,1],outputRange:[.5,1,0,.5]}):ripple;
    return {opacity:t.interpolate({inputRange:[0,1],outputRange:[.85,0]}),transform:[{scale:t.interpolate({inputRange:[0,1],outputRange:[1,1.45]})}]};
  };
  return <View pointerEvents="none" style={{width:size,height:size,alignItems:"center",justifyContent:"center"}}>
    <Animated.Image source={require("../../assets/images/solar-glow.png")} style={{position:"absolute",width:glowSize,height:glowSize,opacity:reduce?(dark?1:.7):glow.interpolate({inputRange:[0,1],outputRange:dark?[.8,1]:[.45,1]}),transform:[{scale:reduce?1:glow.interpolate({inputRange:[0,1],outputRange:[.92,1.06]})}]}}/>
    {listening&&!reduce?[0,.5].map(offset=><Animated.View key={offset} style={[{position:"absolute",width:disc,height:disc,borderRadius:disc/2,borderWidth:2,borderColor:"#ffda16"},rippleStyle(offset)]}/>):null}
    {busy?<Animated.Image source={require("../../assets/images/solar-ring.png")} style={{position:"absolute",width:ringSize,height:ringSize,transform:[{rotate:spin.interpolate({inputRange:[0,1],outputRange:["0deg","360deg"]})}]}}/>:null}
    <View style={{position:"absolute",left:size*.1,bottom:size*.08,width:tail,height:tail,backgroundColor:"#00413E",borderTopLeftRadius:2,borderTopRightRadius:2,borderBottomRightRadius:2,borderBottomLeftRadius:tail*.4,transform:[{rotate:"12deg"}]}}/>
    <View style={{position:"absolute",width:disc+5,height:disc+5,borderRadius:(disc+5)/2,borderWidth:2.5,borderColor:dark?"rgba(241,245,249,0.95)":"rgba(255,227,106,1)"}}/>
    <Image source={require("../../assets/images/solar-disc.png")} style={{width:disc,height:disc}}/>
    <Animated.Image source={require("../../assets/images/solar-spark.png")} style={{position:"absolute",right:-size*.02,top:-size*.02,width:sparkSize,height:sparkSize,transform:reduce?[]:[{scale:spark.interpolate({inputRange:[0,.5,1],outputRange:[.78,1.05,.78]})},{rotate:spark.interpolate({inputRange:[0,1],outputRange:["0deg","90deg"]})}]}}/>
  </View>;
}
