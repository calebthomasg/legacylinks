"use client";
import {useEffect,useEffectEvent,useRef,useState,type PointerEvent} from "react";
import {rooms,beds,names,validSlots,type Pet} from "./model";
import {milesText,shortDate,type Passport} from "@/components/dashboard/PetPassport";
import base from "./firmware/baseline.json";
import VectorScene,{type Art} from "./VectorScene";
import css from "./sim.module.css";

export type DeviceSave={record:Uint8Array|null;look:Uint8Array;home:Uint8Array;found:boolean};
export function copyPet(pet:Pet|null,found:boolean,storage:string):DeviceSave{
 const look=new Uint8Array(4);
 const home=new Uint8Array(pet?.home?[rooms.indexOf(pet.home.room),beds.indexOf(pet.home.bed)]:[0,0]);
 if(!pet)return {record:null,look,home,found:false};
 // Map existing LegacyLink presets to the firmware's coat, pattern, nose and eye indices.
 const traits=[[0,4,3,5],[1,4,1,0],[2,4,0,4],[3,4,5,3],[1,0,2,9]];
 const record=new Uint8Array(38);
 record[0]=1;record[1]=1; // Local session identity only. Never send account IDs to the worker.
 record.set(pet.traits??traits[pet.cat],9);record[13]=Number(!pet.fed);
 record.set(new TextEncoder().encode(pet.name).slice(0,23),14);
 try{
   const saved=pet.look??(storage&&pet.id&&JSON.parse(localStorage.getItem(storage+":wardrobe:"+pet.id)??"null"));
   if(validSlots(saved,[14,11,11,12]))look.set(saved);
 }catch{}
 return {record,look,home,found};
}

export function mergeDevice(previous:Pet|null,state:DeviceSave):Pet{
 const {record,look,home}=state;
 if(!home||home.length!==2||!rooms[home[0]]||!beds[home[1]])throw Error("Invalid home");
 if(!record||record.length!==38||record[0]!==1||record[13]>1||!validSlots(Array.from(look),[14,11,11,12]))throw Error("Invalid device save");
 const name=new TextDecoder().decode(record.slice(14)).split("\0")[0];
 const traits=Array.from(record.slice(9,13));
 if(!names.includes(name)||!validSlots(traits,[3,4,5,9]))throw Error("Invalid starter");
 if(previous){
   const expected=copyPet(previous,false,"").record!;
   if(previous.name!==name||expected.slice(9,13).join()!==traits.join())throw Error("Different pet");
 }
 const pet=previous??{name,cat:traits[0],traits,fed:false};
 return {...pet,home:{room:rooms[home[0]],bed:beds[home[1]]},homeRevision:previous?.homeRevision??0,fed:pet.fed||!record[13],look:Array.from(look),revision:previous?.revision??0};
}

type Session={desktop?:boolean;save:DeviceSave;direct:boolean;fail:boolean};
type Props={session:Session;passport?:Passport|null;startPassport?:boolean;paused:boolean;fail:boolean;onSave:(s:DeviceSave)=>void;onExit:()=>void};
export default function DeviceGame({session,passport,startPassport,paused,fail,onSave,onExit}:Props){
 const [art,setArt]=useState<Art|null>(null);
 const [view,setView]=useState<{scene:Int32Array;name:string}|null>(null);
 const [page,setPage]=useState(0);
 const open=useRef(startPassport);
 const canvas=useRef<HTMLCanvasElement>(null);
 const live=useRef(session.save);
 const thread=useRef<Worker|null>(null);
 const [phase,setPhase]=useState("Loading Petopia…");
 const save=useEffectEvent(onSave);
 const exit=useEffectEvent(onExit);
 useEffect(()=>{
   const ctx=canvas.current?.getContext("2d",{alpha:false});
   if(!ctx)return;
   const worker=new Worker("/dinglehopper/core/worker.mjs",{type:"module"});
   thread.current=worker;
   let first=true;
   const timeout=window.setTimeout(failure,30000);
   function failure(){
     clearTimeout(timeout);worker.terminate();thread.current=null;setPhase("Firmware unavailable. Reopen Petopia and try again.");
   }
   worker.onerror=failure;
   worker.onmessage=({data})=>{
     if("page" in data){setPage(data.page);return}
     if(data.exit===1){exit();return}
     if(data.exit){failure();return}
     if(data.record){
       live.current={record:data.record[0]?data.record:null,look:data.look,home:data.home,found:session.save.found};
       save(live.current);
       return;
     }
     if(data.art){setArt(data.art);return}
     if(data.scene){
       setView(data);
       if(first){clearTimeout(timeout);first=false;setPhase("")}
       return;
     }
     if(data.frame){
       if(session.desktop)setView(null);
       const width=data.frame.length/(480*4);
       if(ctx.canvas.width!==width)ctx.canvas.width=width;
       if(session.desktop){
         ctx.canvas.style.width=width===480?"56.2061%":"100%";
         ctx.canvas.style.borderRadius=width===480?"50%":"0";
       }
       ctx.putImageData(new ImageData(data.frame,width,480),0,0);
       if(first){clearTimeout(timeout);first=false;setPhase("")}
     }
   };
   worker.postMessage({...live.current,desktop:session.desktop,direct:session.direct,fail:session.fail,sha:base.sha});
   return ()=>{clearTimeout(timeout);worker.terminate();thread.current=null};
 },[session]);
 useEffect(()=>{
   const visibility=()=>thread.current?.postMessage({pause:paused||document.hidden});
   visibility();document.addEventListener("visibilitychange",visibility);
   return ()=>document.removeEventListener("visibilitychange",visibility);
 },[paused,session]);
 useEffect(()=>{thread.current?.postMessage({fail})},[fail,session,phase]);
 const meters=passport?.meters??0,number=passport?.number,adopted=passport?.adopted,days=passport?.days,discovery=passport?.discovery;
 useEffect(()=>{
   if(phase)return;
   const info=number&&adopted?{number,days,meters,adopted:shortDate(adopted),discovery:discovery?shortDate(discovery):null}:null;
   thread.current?.postMessage({passport:info,open:!!open.current});
   open.current=false;
 },[phase,meters,number,adopted,days,discovery]);
 const move=(delta:number)=>thread.current?.postMessage({move:delta});
 function send(event:PointerEvent<HTMLCanvasElement|SVGSVGElement>,count:number){
   if(!event.isPrimary||phase)return;
   const el=event.currentTarget;
   if(event.type==="pointerdown")el.setPointerCapture(event.pointerId);
   if(event.type==="pointermove"&&!el.hasPointerCapture(event.pointerId))return;
   const b=el.getBoundingClientRect();
   thread.current?.postMessage({count,x:Math.floor((event.clientX-b.left)*(el instanceof HTMLCanvasElement?el.width:el.viewBox.baseVal.width)/b.width),y:Math.floor((event.clientY-b.top)*480/b.height)});
 }
 const round=(view?.scene[0]??0)>=7;
 return <>
   {page>0&&passport&&<section className="sr-only" aria-label="Pet passport">
     <span aria-live="polite">{["","Pet passport","Travel log","My badges"][page]}, {page} of 3. {page===1?new TextDecoder().decode(session.save.record?.slice(14)).split("\0")[0]+" · "+passport.number+" · Adopted "+shortDate(passport.adopted):page===2?discovery?"The Lost Scout · North Shore Trail · "+shortDate(discovery):"No finds yet":discovery?"Adopted and First find":"Adopted"}{page===2?" · "+milesText(meters)+" mi traveled":page===3?(meters>=16094?" · 10 miles earned":" · "+milesText(meters)+" / 10 miles"):""}</span>
     <button onClick={()=>move(-1)}>Previous passport page</button>
     <button onClick={()=>move(1)}>Next passport page</button>
     <button onClick={()=>move(0)}>Back to room</button>
   </section>}
   <canvas style={{display:session.desktop&&art&&view?"none":undefined}} aria-label={session.desktop?"Play Petopia":"Petopia firmware touchscreen"} tabIndex={0} onKeyDown={e=>{
     if(!page||!["ArrowLeft","ArrowRight","Escape"].includes(e.key))return;
     e.preventDefault();move(e.key==="Escape"?0:e.key==="ArrowLeft"?-1:1);
   }} width="480" height="480" ref={canvas} className={session.desktop?"absolute inset-0 m-auto h-full w-full touch-none select-none":"absolute inset-0 size-full touch-none"}
     onPointerDown={e=>send(e,1)} onPointerMove={e=>send(e,1)}
     onPointerUp={e=>send(e,0)} onPointerCancel={e=>send(e,0)} onLostPointerCapture={e=>send(e,0)}/>
   {session.desktop&&art&&view&&   <svg aria-label="Play Petopia" role="img" tabIndex={0} onKeyDown={e=>{
     if(!page||!["ArrowLeft","ArrowRight","Escape"].includes(e.key))return;
     e.preventDefault();move(e.key==="Escape"?0:e.key==="ArrowLeft"?-1:1);
   }} viewBox={round?"0 0 480 480":"0 0 854 480"} className="absolute inset-0 m-auto h-full touch-none select-none" style={{width:round?"56.2061%":"100%",borderRadius:round?"50%":0}}
     onPointerDown={e=>send(e,1)} onPointerMove={e=>send(e,1)}
     onPointerUp={e=>send(e,0)} onPointerCancel={e=>send(e,0)} onLostPointerCapture={e=>send(e,0)}>
     <VectorScene art={art} s={view.scene} name={view.name} passport={passport}/>
   </svg>}
   {phase&&<section className={session.desktop?"absolute inset-0 grid place-items-center bg-night-sky text-white":css.panel}><small>{phase}</small></section>}
 </>;
}
