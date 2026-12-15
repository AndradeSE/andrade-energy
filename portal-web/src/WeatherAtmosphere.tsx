import "./weather-scene.css";
import {memo,useEffect,useRef,useState,type CSSProperties} from "react";
import dense from "./assets/weather/nuvens-densas.png";
import sparse from "./assets/weather/nuvens-esparsas.png";
import far from "./assets/weather/chuva-fundo.png";
import near from "./assets/weather/chuva-frente.png";
import glow from "./assets/weather/brilho.png";
import rays from "./assets/weather/raios.png";

// Web equivalent of components/usinas/WeatherScene.tsx (6664e496).
type Props={rain:boolean;night:boolean;sun:boolean;description:string};
function tint(url:string,color:string):CSSProperties{
 const mask="url("+url+") 0 0 / 100% 100% no-repeat";
 return {backgroundColor:color,mask,WebkitMask:mask};
}
function WeatherAtmosphere({rain,night,sun,description}:Props){
 const ref=useRef<HTMLSpanElement>(null);
 const [{w,h},resize]=useState({w:0,h:0});
 useEffect(()=>{
  const el=ref.current!;
  const ro=new ResizeObserver(([e])=>resize({w:e.contentRect.width,h:e.contentRect.height}));
  let visible=false;
  const sync=()=>el.classList.toggle("wx-paused",!visible||document.hidden);
  const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;sync()});
  io.observe(el);ro.observe(el);document.addEventListener("visibilitychange",sync);
  return ()=>{ro.disconnect();io.disconnect();document.removeEventListener("visibilitychange",sync)};
 },[]);
 const storm=/trovoada/i.test(description),overcast=/nublad/i.test(description),partial=/parcial/i.test(description);
 const scale=Math.max(w/1536,h/1024);
 const x=Math.max(w*.12,w/2-.38*1536*scale),y=h/2-.31*1024*scale;
 const color=night?"#1B2436":storm?"#39424F":"#67727F";
 function cloud(url:string,factor:number,ratio:number,top:number,opacity:number,seconds:number,start:number,ink?:string){
  const width=w*factor;
  const image=ink?tint(url,ink):{background:"url("+url+") 0 0 / 100% 100% no-repeat"};
  return <span className="wx-cloud" style={{width:2*width,height:width*ratio,top:h*top,opacity,animationDuration:seconds+"s",animationDelay:-seconds*start+"s"}}><span style={image}/><span style={image}/></span>;
 }
 function rainLayer(url:string,factor:number,speed:number,opacity:number,start:number){
  const height=680*factor,duration=height/speed;
  // Wider banners need extra coverage at the corners after the 9 degree rotation.
  const pad=w*.085+h*.1;
  return <span className="wx-rain" style={{inset:(-height-pad)+"px "+(-h*.25)+"px "+(-pad)+"px",opacity,backgroundImage:"url("+url+")",backgroundSize:425*factor+"px "+height+"px",animationDuration:duration+"s",animationDelay:-duration*start+"s","--dy":height+"px"} as CSSProperties}/>;
 }
 function halo(cx:number,cy:number,size:number,ink:string,seconds:number,a:number,b:number){
  return <span className="wx-glow" style={{...tint(glow,ink),left:cx-size/2,top:cy-size/2,width:size,height:size,animationDuration:seconds+"s","--lo":a,"--hi":b} as CSSProperties}/>;
 }
 const sunLight=<>{halo(x,y,h*1.7,"#FFD98A",7,.7,.95)}
 {[150,210].map((s,i)=><span key={s} className="wx-rays" style={{...tint(rays,"#FFE9AE"),width:h*2.3,height:h*2.3,left:x-h*1.15,top:y-h*1.15,opacity:i?.6:.8,animationDuration:s+"s",animationDirection:i?"reverse":"normal",rotate:i?"140deg":"0deg"}}/>)}
 {halo(x,y,h*.42,"#FFFDF2",4.3,.8,1)}<span className="wx-reflection"/></>;
 const bolt="M38 0 L33 22 L41 38 L28 62 L36 78 L22 104 L27 116 L16 140 M28 62 L14 80 L10 96 M41 38 L54 56 L52 70";
 return <span ref={ref} aria-hidden="true" className="weather-atmosphere">
 {w>0&&h>0&&<>
 {night&&(rain||overcast)&&<span className="wx-closed"/>}
 {rain?<>{cloud(dense,2.1,.3,-.12,.6,62,.15,color)}{cloud(dense,1.5,.36,-.2,.75,34,.6,color)}
 {storm&&[.8,.24,.8].map((p,i)=><span key={i} className="wx-flash" style={{animationDelay:[2.6,8.66,16.92][i]+"s"}}>
 <span style={{...tint(glow,"#DCE6FF"),width:420,height:320,left:w*p-210,top:-150}}/>
 <svg width="70" height="42%" viewBox="0 0 70 140" preserveAspectRatio="none" style={{position:"absolute",left:w*p-35,top:0,transform:i===1?"scaleX(-1)":""}} fill="none" strokeLinejoin="round"><path d={bolt} stroke="#BFD0FF" strokeOpacity=".35" strokeWidth="5"/><path d={bolt} stroke="white" strokeWidth="1.3"/></svg></span>)}
 <span className="wx-haze" style={{background:"linear-gradient(transparent,"+(night?"rgba(120,140,170,.14)":"rgba(206,218,228,.26)")+",transparent)"}}/>
 <span className="wx-wind">{rainLayer(far,.72,620,night?.5:.75,.4)}{rainLayer(far,1.15,930,night?.55:.85,.1)}{rainLayer(near,1.3,1380,night?.55:.8,0)}</span>
 {Array.from({length:14},(_,i)=>{const top=.6+(i*.377%1)*.36;return <span key={i} className="wx-splash" style={{left:(i*.618+.07)%1*w,top:top*h,scale:.6+(top-.6)*1.8,animationDelay:(i*.29%.72)*1.15+"s"}}/>})}</>
 :night?<>{overcast?cloud(dense,2,.32,-.1,.8,58,.3,"#2A3856"):<>
 {[3.1,4.7,6.1,2.3].map((s,g)=><span key={g} className="wx-stars" style={{animationDuration:s+"s",animationDelay:-s*[0,.3,.6,.8][g]+"s"}}>{Array.from({length:34},(_,i)=>{const r=.9+(i*.43%1)**3*1.9;return i%4===g?<span key={i} style={{left:(i*.618+.03)%1*w,top:((i*.755+.11)%1)**1.3*.5*h,width:r,height:r,borderRadius:r,background:r>1.8?"#FFF4D6":"#DCE8FF"}}/>:null})}</span>)}
 <span className="wx-meteor"/>{halo(w/2+.325*1536*scale,h/2-.365*1024*scale,h*.75,"#BFD3FF",8.2,.32,.5)}</>}
 {cloud(sparse,1.7,.3,.04,overcast?.7:.4,72,.55,"#4A5A7C")}</>
 :sun?<>{sunLight}{cloud(sparse,1.9,.3,.06,.8,64,.45)}</>
 :<>{partial&&sunLight}{cloud(partial?sparse:dense,2.2,.28,.06,partial?.9:.5,70,.2)}{cloud(dense,1.8,.36,-.1,.85,42,.65)}{!partial&&cloud(dense,1.4,.34,-.2,.55,26,.4,"#7D8894")}</>}
 </>}
 </span>
}
export default memo(WeatherAtmosphere);
