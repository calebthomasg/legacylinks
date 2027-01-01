"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {createClient} from "@/utils/supabase/client";
import type {ChildRules} from "@/lib/simulatorLink";
import type {Family,Player} from "@/app/profile/devices/Dashboard";

const simulator="/admin/dinglehopper/simulator";
function portrait(cat:number){
 const tile=27+cat;
 return {backgroundImage:"url(/dinglehopper/device.webp)",backgroundSize:"600% 600%",backgroundPosition:(tile%6)*20+"% "+Math.floor(tile/6)*20+"%"};
}
function limit(rule?:ChildRules){
 if(rule?.archived)return "Profile archived";
 if(rule?.paused)return "Play paused";
 if(rule?.quiet)return "Quiet hours";
 if(rule&&!rule.petopia)return "Petopia is off";
 return "";
}
function snack(p:Player){
 return p.fed?"Ability charged":"Snack available";
}
export default function PetHub({compact=false}:{compact?:boolean}){
 const [family,setFamily]=useState<Family|null>();
 const [retry,refresh]=useState(0);
 useEffect(()=>{
   let seq=0;
   const sb=createClient();
   async function load(){
     if(document.hidden)return;
     const n=++seq;
     try{
       const {data,error}=await sb.rpc("sim_parent");
       if(n===seq)setFamily(!error&&data?.dashboard?.admin?data:null);
     }catch{if(n===seq)setFamily(null);}
   }
   void load();
   document.addEventListener("visibilitychange",load);
   window.addEventListener("focus",load);
   const timer=setInterval(load,60000);
   return ()=>{seq++;clearInterval(timer);document.removeEventListener("visibilitychange",load);window.removeEventListener("focus",load);};
 },[retry]);
 if(!family)return <div className="home-card text-sm" role="status">{family===null?<>Petopia couldn’t sync. <button className="home-link" onClick={()=>refresh(x=>x+1)}>Retry</button></>:"Checking Petopia…"}</div>;
 const {dashboard:{players,devices},controls}=family;
 const device=devices.find(d=>d.state!=="replaced");
 const current=players.find(p=>p.id===device?.trail);
 const lost=device?.state==="lost";
 const rule=current&&controls[current.id];
 const restricted=lost?"Device marked lost":limit(rule);
 const play=simulator+"?app=petopia"+(rule&&current?"&child="+current.id:"");
 const title=current?.pet|| (current?"Meet your pet":players.some(p=>p.pet)?"Your pets":"Every trail needs a tail.");
 const caption=restricted||(current?.pet?current.name+" · "+snack(current):current?"Adopt a cat with "+current.name:"Link a simulator to play");
 const destination=compact?"/petopia":lost?"/profile/devices":restricted?"/profile/devices#parental-controls":current?play:simulator;
 const action=compact?"View Petopia":lost?"Manage device":restricted?"Review controls":current?.pet?"Visit "+current.pet:current?"Start adoption":"Open simulator";
 return <>
   <section className={"relative isolate overflow-hidden rounded-xl bg-night-sky text-white "+(compact?"p-5":"p-6 sm:p-9")}>
     <div aria-hidden className="absolute right-0 top-0 -z-10 h-full w-full bg-cover bg-center" style={{backgroundImage:"linear-gradient(90deg,#101c34 3%,rgba(16,28,52,.92) 40%,rgba(16,28,52,.35)),url(/images/dashboard/petopia-ad.webp)"}}/>
     <div className="flex items-center justify-between gap-2">
       <div className="min-w-0">
         <p className="text-xs font-bold uppercase tracking-widest text-sunshine">{compact?"Petopia":"Dinglehopper"} · Simulator</p>
         <h2 className={"my-2 break-words font-serif !text-white "+(compact?"text-3xl":"text-5xl")}>{title}</h2>
         <p className="break-words text-sm">{caption}</p>
       </div>
       {current&&current.cat!==null&&<div aria-hidden className={"shrink-0 rounded-full bg-sand "+(compact?"size-20":"size-24 sm:size-36")} style={portrait(current.cat)}/>}
     </div>
     <Link prefetch={false} href={destination} className="mt-5 inline-block rounded-full bg-sunshine px-5 py-2 text-sm font-bold !text-night-sky">{action} →</Link>
   </section>
   {!compact&&<div className="mt-7">
     <h2 className="home-section-title mb-3 text-2xl">Trailblazers & companions</h2>
     {!players.length&&<p>Activate the simulator with your LegacyLink account to get started.</p>}
     <div className="grid gap-4 sm:grid-cols-2">{players.map(p=>{
       const assigned=p.id===current?.id;
       const status=limit(controls[p.id]);
       return <article key={p.id} className="home-card break-words">
         <p className="text-xs font-bold uppercase tracking-wide">{p.name} · {assigned?device?.label:status||"Unassigned"}</p>
         <h3 className="my-2 font-serif text-2xl">{p.pet||"No pet adopted"}</h3>
         {p.pet&&<p>{snack(p)}</p>}
         <p className="my-2 text-sm">{p.found?"Discovered The Lost Scout":"No discoveries yet"}</p>
         {assigned&&<p className="mb-3 text-sm">{device?.serial} · {restricted||"Linked"}</p>}
         <Link className="home-link" href={controls[p.id]?"/profile/devices#parental-controls":"/profile/devices"}>{controls[p.id]?"Parental controls":assigned?"Manage device":"Assign a device"} →</Link>
       </article>;
     })}</div>
   </div>}
 </>;
}
