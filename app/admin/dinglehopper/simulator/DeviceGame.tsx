"use client";
import {useEffect,useEffectEvent,useRef,useState,type PointerEvent} from "react";
import type {Pet} from "./model";
import base from "./firmware/baseline.json";
import css from "./sim.module.css";

export type DeviceSave={record:Uint8Array|null;look:Uint8Array;found:boolean};
export function copyPet(pet:Pet|null,found:boolean,storage:string):DeviceSave{
 const look=new Uint8Array(4);
 if(!pet)return {record:null,look,found:false};
 // Map existing LegacyLink presets to the firmware's coat, pattern, nose and eye indices.
 const traits=[[0,4,3,5],[1,4,1,0],[2,4,0,4],[3,4,5,3],[1,0,2,9]];
 const record=new Uint8Array(38);
 record[0]=1;record[1]=1; // Local session identity only. Never send account IDs to the worker.
 record.set(traits[pet.cat],9);record[13]=Number(!pet.fed);
 record.set(new TextEncoder().encode(pet.name).slice(0,23),14);
 try{
   const saved=pet.id&&JSON.parse(localStorage.getItem(storage+":wardrobe:"+pet.id)??"null");
   if(Array.isArray(saved)&&saved.length===4&&saved.every(n=>Number.isInteger(n)&&n>=0&&n<256))look.set(saved);
 }catch{}
 return {record,look,found};
}

type Session={save:DeviceSave;direct:boolean;fail:boolean};
type Props={session:Session;paused:boolean;onSave:(s:DeviceSave)=>void;onExit:()=>void};
export default function DeviceGame({session,paused,onSave,onExit}:Props){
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
     clearTimeout(timeout);worker.terminate();thread.current=null;setPhase("Firmware unavailable. Exit the test and try again.");
   }
   worker.onerror=failure;
   worker.onmessage=({data})=>{
     if(data.exit===1){exit();return}
     if(data.exit){failure();return}
     if(data.record){
       save({record:data.record[0]?data.record:null,look:data.look,found:session.save.found});
       return;
     }
     if(data.frame){
       ctx.putImageData(new ImageData(data.frame,480,480),0,0);
       if(first){clearTimeout(timeout);first=false;setPhase("")}
     }
   };
   worker.postMessage({...session.save,direct:session.direct,fail:session.fail,sha:base.sha});
   return ()=>{clearTimeout(timeout);worker.terminate();thread.current=null};
 },[session]);
 useEffect(()=>{
   const visibility=()=>thread.current?.postMessage({pause:paused||document.hidden});
   visibility();document.addEventListener("visibilitychange",visibility);
   return ()=>document.removeEventListener("visibilitychange",visibility);
 },[paused,session]);
 function send(event:PointerEvent<HTMLCanvasElement>,count:number){
   if(!event.isPrimary||phase)return;
   const el=event.currentTarget;
   if(event.type==="pointerdown")el.setPointerCapture(event.pointerId);
   if(event.type==="pointermove"&&!el.hasPointerCapture(event.pointerId))return;
   const b=el.getBoundingClientRect();
   thread.current?.postMessage({count,x:Math.floor((event.clientX-b.left)*480/b.width),y:Math.floor((event.clientY-b.top)*480/b.height)});
 }
 return <>
   <canvas aria-label="Petopia firmware touchscreen" width="480" height="480" ref={canvas} className="absolute inset-0 size-full touch-none"
     onPointerDown={e=>send(e,1)} onPointerMove={e=>send(e,1)}
     onPointerUp={e=>send(e,0)} onPointerCancel={e=>send(e,0)} onLostPointerCapture={e=>send(e,0)}/>
   {phase&&<section className={css.panel}><small>{phase}</small></section>}
 </>;
}
