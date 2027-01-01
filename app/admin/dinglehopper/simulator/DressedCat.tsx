"use client";
import {useState,type ReactNode,type ComponentProps} from "react";
import RoomCat from "./RoomCat";
import {useFirmware} from "./Firmware";
import {catalog,names,labels,starts} from "./catalog.json";
import css from "./sim.module.css";

function box(x:number,y:number,w:number,h:number){
 return {left:x/4.8+"%",top:y/4.8+"%",width:w/4.8+"%",height:h/4.8+"%"};
}
const itemCount=starts[4];
const rewardId=starts[1];
export function Label({row,x,y,w,color}:{row:number;x:number;y:number;w:number;color:string}){
 return <span role="img" aria-label={labels[row]} style={{position:"absolute",pointerEvents:"none",...box(x,y,w,100),backgroundColor:color,maskImage:"url(/dinglehopper/type.webp)",maskSize:32000/w+"% "+labels.length*100+"%",maskPosition:"0 "+row/(labels.length-1)*100+"%"}}/>;
}
export function Dialogue({name,kind}:{name?:string;kind:number}){
 const index=names.indexOf(name??"");
 const [x,y,w]=[[126,52,232],[116,59,206],[95,82,290]][kind];
 if(index<0)return <p className={[css.name,css.gift,css.food][kind]}>{labels[catalog.length+kind].replaceAll(names[0],()=>name??"")}</p>;
 return <Label row={catalog.length+index*3+kind} x={x} y={y} w={w} color={kind===2?"#0f1d3a":"#0b2b52"}/>;
}
function Icon({i}:{i:number}){
 const {layout:{catalog,starts,tileHeight,sheetHeight},sheets}=useFirmware();
 const itemCount=starts[4];
 const {w,h}=catalog[i];
 return <svg aria-hidden width={w/(i<itemCount+4?56:88)*100+"%"} height={h/(i<itemCount+4?56:88)*100+"%"} overflow="hidden" viewBox={[i%5*200,Math.floor(i/5)*tileHeight,w,h].join(" ")}>
  <image href={sheets["closet.webp"].src} width="1000" height={sheetHeight}/>
 </svg>;
}
const tabs=["Hats","Glasses and beards","Outfits","Toys"];
type Props=Omit<ComponentProps<typeof RoomCat>,"look"|"dressing">&{
 children:ReactNode;storage:string;found:boolean;practice?:number[];remember:(look:number[])=>void;fail:boolean;done:()=>void;
};
export default function DressedCat({children,storage,found,practice,remember,fail,done,...pose}:Props){
 const {layout:{catalog,starts},sheets}=useFirmware();
 const total=starts[4];
 // Only rehearsal bypasses the first treasure requirement.
 const locked=(slot:number,id:number)=>slot===0&&id===rewardId&&!found&&!practice;
 const [saved]=useState<number[]>(()=>{
   try{
     const value=practice?practice:storage&&JSON.parse(localStorage.getItem(storage)??"null");
     if(Array.isArray(value)&&value.length===4&&value.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=starts[i+1]-starts[i]))
       return value.map((n,i)=>locked(i,n)?0:n);
   }catch{}
   return [0,0,0,0];
 });
 const [look,setLook]=useState(saved);
 const [active,select]=useState(-1);
 const [failed,error]=useState(false);
 const [visit,restart]=useState(0);
 function cycle(dir:number){
   const size=starts[active+1]-starts[active]+1;
   error(false);setLook(old=>old.map((v,i)=>{
     if(i!==active)return v;
     const id=(v+dir+size)%size;
     return locked(i,id)?(id+dir+size)%size:id;
   }));
 }
 function save(){
   if(fail||(!practice&&!storage))return error(true);
   try{
     if(practice)remember(look);
     else localStorage.setItem(storage,JSON.stringify(look));
   }catch{return error(true)}
   done();
 }
 const index=active>=0&&look[active]?starts[active]+look[active]-1:-1;
 return <>
   <RoomCat key={visit} {...pose} look={look} dressing={active>=0}/>
   {active<0&&children}
   {pose.close&&!pose.leaving&&(practice||storage)&&<>
    {active>=0&&<>
     {!failed&&index>=0&&sheets["titles.png"]?
       <span role="img" aria-label={catalog[index].name} style={{position:"absolute",pointerEvents:"none",...box(143,42,194,80),backgroundColor:"#102951",maskImage:"url("+sheets["titles.png"].src+")",maskSize:"100% "+total*100+"%",maskPosition:"0 "+index/(total-1)*100+"%"}}/>:
       <Label row={failed?itemCount+4:index>=0?index:itemCount+active} x={143} y={42} w={194} color="#102951"/>}
     {[-1,1].map(dir=><button key={dir} className={css.hit} aria-label={dir<0?"Previous item":"Next item"} onClick={()=>cycle(dir)} style={box(dir<0?84:313,22,83,68)}>
       <span style={{width:"24.548%",height:"46.817%",transform:"translate(-2.45%,-3.14%)",backgroundImage:"url("+sheets["nav.png"].src+")",backgroundSize:"100% 200%",backgroundPosition:dir<0?"0 0":"0 100%"}}/>
     </button>)}
     <button className={css.hit} aria-label="Cancel outfit" style={box(132,374,88,88)} onClick={()=>{setLook(saved);select(-1);error(false);restart(v=>v+1)}}><Icon i={total+4}/></button>
     <button className={css.hit} aria-label="Save outfit" style={box(260,374,88,88)} onClick={save}><Icon i={total+5}/></button>
    </>}
    {tabs.map((name,i)=><button key={name} className={css.hit} aria-label={name} aria-pressed={active===i}
     onClick={()=>{select(i);error(false)}} style={{...box(i===0||i===3?363:387,110+i*68,56,56),borderRadius:"50%",background:active===i?"#ffda5a":"#fff9e9"}}><Icon i={total+i}/></button>)}
   </>}
 </>;
}
