"use client";
import {useState,type ReactNode,type ComponentProps} from "react";
import RoomCat from "./RoomCat";
import {catalog,names,labels} from "./catalog.json";
import css from "./sim.module.css";

function box(x:number,y:number,w:number,h:number){
 return {left:x/4.8+"%",top:y/4.8+"%",width:w/4.8+"%",height:h/4.8+"%"};
}
export function Label({row,x,y,w,color}:{row:number;x:number;y:number;w:number;color:string}){
 return <span role="img" aria-label={labels[row]} style={{position:"absolute",pointerEvents:"none",...box(x,y,w,100),backgroundColor:color,maskImage:"url(/dinglehopper/type.webp)",maskSize:32000/w+"% "+labels.length*100+"%",maskPosition:"0 "+row/(labels.length-1)*100+"%"}}/>;
}
export function Dialogue({name,kind}:{name?:string;kind:number}){
 const index=names.indexOf(name??"");
 const [x,y,w]=[[126,52,232],[116,59,206],[95,82,290]][kind];
 if(index<0)return <p className={[css.name,css.gift,css.food][kind]}>{labels[46+kind].replaceAll(names[0],()=>name??"")}</p>;
 return <Label row={46+index*3+kind} x={x} y={y} w={w} color={kind===2?"#0f1d3a":"#0b2b52"}/>;
}
function icon(i:number){
 const {w,h}=catalog[i];
 return <svg aria-hidden width={w/(i<44?56:88)*100+"%"} height={h/(i<44?56:88)*100+"%"} overflow="hidden" viewBox={[i%5*200,Math.floor(i/5)*128,w,h].join(" ")}>
  <image href="/dinglehopper/closet.webp" width="1000" height="1280"/>
 </svg>;
}
const tabs=["Hats","Glasses","Outfits","Toys"];
type Props=Omit<ComponentProps<typeof RoomCat>,"look"|"dressing">&{
 children:ReactNode;storage:string;practice?:number[];remember:(look:number[])=>void;fail:boolean;done:()=>void;
};
export default function DressedCat({children,storage,practice,remember,fail,done,...pose}:Props){
 const [saved]=useState<number[]>(()=>{
   try{
     const value=practice?practice:storage&&JSON.parse(localStorage.getItem(storage)??"null");
     if(Array.isArray(value)&&value.length===4&&value.every(n=>Number.isInteger(n)&&n>=0&&n<=10))return value;
   }catch{}
   return [0,0,0,0];
 });
 const [look,setLook]=useState(saved);
 const [active,select]=useState(-1);
 const [failed,error]=useState(false);
 const [visit,restart]=useState(0);
 function cycle(dir:number){
   error(false);setLook(old=>old.map((v,i)=>i===active?(v+dir+11)%11:v));
 }
 function save(){
   if(fail||(!practice&&!storage))return error(true);
   try{
     if(practice)remember(look);
     else localStorage.setItem(storage,JSON.stringify(look));
   }catch{return error(true)}
   done();
 }
 return <>
   <RoomCat key={visit} {...pose} look={look} dressing={active>=0}/>
   {active<0&&children}
   {pose.close&&!pose.leaving&&(practice||storage)&&<>
    {active>=0&&<>
     <Label row={failed?44:look[active]?10*active+look[active]-1:40+active} x={143} y={42} w={194} color="#102951"/>
     {[-1,1].map(dir=><button key={dir} className={css.hit} aria-label={dir<0?"Previous item":"Next item"} onClick={()=>cycle(dir)} style={box(dir<0?84:313,22,83,68)}>
       <span style={{width:"24.548%",height:"46.817%",transform:"translate(-2.45%,-3.14%)",backgroundImage:"url(/dinglehopper/nav.png)",backgroundSize:"100% 200%",backgroundPosition:dir<0?"0 0":"0 100%"}}/>
     </button>)}
     <button className={css.hit} aria-label="Cancel outfit" style={box(132,374,88,88)} onClick={()=>{setLook(saved);select(-1);error(false);restart(v=>v+1)}}>{icon(44)}</button>
     <button className={css.hit} aria-label="Save outfit" style={box(260,374,88,88)} onClick={save}>{icon(45)}</button>
    </>}
    {tabs.map((name,i)=><button key={name} className={css.hit} aria-label={name} aria-pressed={active===i}
     onClick={()=>{select(i);error(false)}} style={{...box(i===0||i===3?363:387,110+i*68,56,56),borderRadius:"50%",background:active===i?"#ffda5a":"#fff9e9"}}>{icon(40+i)}</button>)}
   </>}
 </>;
}
