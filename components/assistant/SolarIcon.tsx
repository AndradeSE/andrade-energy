import {useEffect, useRef, useState} from "react";
import {AccessibilityInfo, Animated, Easing, Image, View} from "react-native";
import {useMobileTheme} from "../../theme/MobileTheme";

type Props = {
  /** Pensando ou conectando: rastro dourado girando em volta da esfera. */
  busy?: boolean;
  /** Ouvindo: ondas douradas saindo da esfera. */
  listening?: boolean;
  size?: number;
};

// Esfera 3D sóbria escolhida em 19/12: a estrela fica dentro do círculo, sem ponta de balão
// nem anel extra. O brilho suave continua, um pouco mais forte no tema escuro.
export default function SolarIcon({busy=false,listening=false,size=64}:Props) {
  const glow=useRef(new Animated.Value(0)).current;
  const spin=useRef(new Animated.Value(0)).current;
  const ripple=useRef(new Animated.Value(0)).current;
  const [reduce,setReduce]=useState(true);
  const {dark}=useMobileTheme();
  useEffect(()=>{
    let active=true;
    const sub=AccessibilityInfo.addEventListener("reduceMotionChanged",setReduce);
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduce(v)}).catch(()=>{});
    return ()=>{active=false;sub.remove()};
  },[]);
  useEffect(()=>{
    if(reduce)return;
    const tween=(toValue:number)=>Animated.timing(glow,{toValue,duration:busy||listening?650:1300,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false});
    const loop=Animated.loop(Animated.sequence([tween(1),tween(0)]));
    loop.start();
    return ()=>{loop.stop();glow.setValue(0)};
  },[glow,reduce,busy,listening]);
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

  // A imagem tem margem para a sombra: o círculo ocupa 87,5% dela.
  const sphere=size*.875;
  const glowSize=size*1.1;
  const ringSize=size*.98;
  const rippleStyle=(offset:number)=>{
    const t=offset?ripple.interpolate({inputRange:[0,.5,.501,1],outputRange:[.5,1,0,.5]}):ripple;
    return {opacity:t.interpolate({inputRange:[0,1],outputRange:[.85,0]}),transform:[{scale:t.interpolate({inputRange:[0,1],outputRange:[1,1.35]})}]};
  };
  return <View pointerEvents="none" style={{width:size,height:size,alignItems:"center",justifyContent:"center"}}>
    <Animated.Image source={require("../../assets/images/solar-glow.png")} style={{position:"absolute",width:glowSize,height:glowSize,opacity:reduce?(dark?.9:.5):glow.interpolate({inputRange:[0,1],outputRange:dark?[.6,1]:[.25,.7]})}}/>
    {listening&&!reduce?[0,.5].map(offset=><Animated.View key={offset} style={[{position:"absolute",width:sphere,height:sphere,borderRadius:sphere/2,borderWidth:2,borderColor:"#ffda16"},rippleStyle(offset)]}/>):null}
    {busy?<Animated.Image source={require("../../assets/images/solar-ring.png")} style={{position:"absolute",width:ringSize,height:ringSize,transform:[{rotate:spin.interpolate({inputRange:[0,1],outputRange:["0deg","360deg"]})}]}}/>:null}
    <Image source={require("../../assets/images/solar-3d.png")} style={{width:size,height:size}}/>
    {/* Estrela animada como na web: pulsa entre 80% e 108% (mais rápida pensando ou ouvindo). */}
    <Animated.Image source={require("../../assets/images/solar-3d-star.png")} style={{position:"absolute",left:size*.657,top:size*.175,width:size*.186,height:size*.186,opacity:reduce?1:glow.interpolate({inputRange:[0,1],outputRange:[.68,1]}),transform:reduce?[]:[{scale:glow.interpolate({inputRange:[0,1],outputRange:[.8,1.08]})}]}}/>
  </View>;
}
