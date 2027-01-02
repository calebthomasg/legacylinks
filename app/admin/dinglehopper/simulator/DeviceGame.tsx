"use client";
import {useEffect,useEffectEvent,useRef,useState,type PointerEvent} from "react";
import {rooms,beds,names,validSlots,type Pet} from "./model";

import base from "./firmware/baseline.json";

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

export type Session={save:DeviceSave;practice:boolean;mode:number;fail:boolean};
type Props={session:Session;paused:boolean;fail:boolean;onSave:(s:DeviceSave)=>void;onExit:()=>void};
export default function DeviceGame({session,paused,fail,onSave,onExit}:Props){
 const canvas=useRef<HTMLCanvasElement>(null);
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
     if(thread.current!==worker)return;
     if(data.exit===1){exit();return}
     if(data.exit){failure();return}
     if(data.record&&!session.practice){
       save({record:data.record[0]?data.record:null,look:data.look,home:data.home,found:session.save.found});
     }
     if(data.frame){
       ctx.putImageData(new ImageData(data.frame,480,480),0,0);
       if(first){clearTimeout(timeout);first=false;setPhase("")}
     }
   };
   worker.postMessage({...session.save,direct:session.mode,fail:session.fail,sha:base.sha});
   return ()=>{clearTimeout(timeout);worker.terminate();thread.current=null};
 },[session]);
 useEffect(()=>{
   const visibility=()=>thread.current?.postMessage({pause:paused||document.hidden});
   visibility();document.addEventListener("visibilitychange",visibility);
   return ()=>document.removeEventListener("visibilitychange",visibility);
 },[paused,session,phase]);
 useEffect(()=>{thread.current?.postMessage({fail})},[fail,session,phase]);
 function send(event:PointerEvent<HTMLCanvasElement>,count:number){
   if(!event.isPrimary||phase)return;
   const el=event.currentTarget;
   if(event.type==="pointerdown")el.setPointerCapture(event.pointerId);
   if(event.type==="pointermove"&&!el.hasPointerCapture(event.pointerId))return;
   const b=el.getBoundingClientRect();
   thread.current?.postMessage({count,x:Math.floor((event.clientX-b.left)*480/b.width),y:Math.floor((event.clientY-b.top)*480/b.height)});
 }
 return <>
   <canvas aria-label="Petopia firmware touchscreen" width="480" height="480" ref={canvas} className="absolute inset-0 size-full touch-none select-none"
     onPointerDown={e=>send(e,1)} onPointerMove={e=>send(e,1)}
     onPointerUp={e=>send(e,0)} onPointerCancel={e=>send(e,0)} onLostPointerCapture={e=>send(e,0)}/>
   {phase&&<section className={css.panel}><small>{phase}</small></section>}
 </>;
}
