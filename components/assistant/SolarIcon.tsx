import {useEffect, useRef, useState} from "react";
import {AccessibilityInfo, Animated, Easing, Image, View} from "react-native";

export default function SolarIcon({busy=false,size=64}:{busy?:boolean;size?:number}) {
  const pulse=useRef(new Animated.Value(1)).current;
  const spin=useRef(new Animated.Value(0)).current;
  const [reduce,setReduce]=useState(true);
  useEffect(()=>{
    let active=true;
    const sub=AccessibilityInfo.addEventListener("reduceMotionChanged",setReduce);
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)setReduce(v)}).catch(()=>{});
    return ()=>{active=false;sub.remove()};
  },[]);
  useEffect(()=>{
    if(reduce)return;
    const tween=(toValue:number)=>Animated.timing(pulse,{toValue,duration:1800,useNativeDriver:true,isInteraction:false});
    const loop=Animated.loop(Animated.sequence([tween(.72),tween(1)]));
    loop.start();
    return ()=>{loop.stop();pulse.setValue(1)};
  },[pulse,reduce]);
  useEffect(()=>{
    if(!busy||reduce)return;
    const loop=Animated.loop(Animated.timing(spin,{toValue:1,duration:1250,easing:Easing.linear,useNativeDriver:true,isInteraction:false}));
    loop.start();
    return ()=>{loop.stop();spin.setValue(0)};
  },[spin,reduce,busy]);
  const disc=size*.9;
  return <View pointerEvents="none" style={{width:size,height:size,alignItems:"center",justifyContent:"center"}}>
    <Image source={require("../../assets/images/solar-disc.png")} style={{width:disc,height:disc}}/>
    <Animated.Image source={require("../../assets/images/solar-spark.png")} style={{position:"absolute",left:size*.635,top:size*.185,width:disc*.2,height:disc*.2,opacity:pulse,transform:[{scale:pulse}]}}/>
    {busy&&<Animated.View style={{position:"absolute",width:size,height:size,borderRadius:size/2,borderWidth:2,borderColor:"transparent",borderTopColor:"#ffda16",transform:[{rotate:spin.interpolate({inputRange:[0,1],outputRange:["0deg","360deg"]})}]}}/>}
  </View>;
}
