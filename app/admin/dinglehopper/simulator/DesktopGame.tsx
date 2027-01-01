"use client";
import {useEffect,useEffectEvent,useRef,useState} from "react";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {pairing} from "@/lib/simulatorLink";
import {usePassports} from "@/components/dashboard/PetPassport";
import DeviceGame,{copyPet,mergeDevice,type DeviceSave} from "./DeviceGame";
import {syncPet,samePet} from "./cloud";
import {restore,type Pet} from "./model";

type Session={desktop:true;direct:true;fail:false;save:DeviceSave;run:number};
type Props={owner:string;trail:string;simulator?:string;onChange:()=>void};

export default function DesktopGame({owner,trail,simulator,onChange}:Props){
 const [session,setSession]=useState<Session|null>(null);
 const [pet,setPet]=useState<Pet|null>(null);
 const [status,setStatus]=useState("Opening Petopia…");
 const [closed,close]=useState(false);
 const [saving,busy]=useState(false);
 const [attempt,retry]=useState(0);
 const events=useRef<{save:(state:DeviceSave)=>void}|null>(null);
 const updateHub=useEffectEvent(onChange);
 const records=usePassports(!!pet?.id&&!closed);
 const passport=pet?.id?records[pet.id]:null;
 useEffect(()=>{
   const key="dinglehopper-v1:"+owner+":"+trail;
   const queue=key+":desktop-pending";
   const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("petopia:"+key):null;
   let cancelled=false,running=false,again=false,loaded=false,found=false;
   let current:Pet|null=null;
   let pending:Pet|null=null;
   let run=0;
   function stop(message:string){
     loaded=false;setSession(null);setPet(null);setStatus(message);
   }
   function mount(){
     setSession({desktop:true,direct:true,fail:false,save:copyPet(current,found,""),run:++run});
   }
   async function refresh(){
     if(cancelled||(!pending&&document.hidden))return;
     if(running){again=true;return}
     running=true;
     try{
       const link=simulator?await pairing("status"):(await createClient().rpc("petopia_desktop")).data;
       if(!link){stop("Petopia access unavailable. Check your invitation.");return}
       if(cancelled)return;
       const rule=link.controls;
       if(link.lost||link.state!=="active"||link.trail!==trail){stop("Check your linked simulator in My devices.");return}
       if(rule&&(rule.paused||rule.quiet||rule.archived||!rule.petopia)){stop("Play is paused for this profile.");return}
       const submitted=pending;
       const result=await syncPet(owner,link.ticket,trail,false,submitted);
       if(cancelled||submitted!==pending)return;
       if(result.status!=="saved"&&result.status!=="empty"){
         stop(result.status==="conflict"?"Pet changed. Check ownership before continuing.":"Play unavailable. Check the linked profile.");return;
       }
       if(result.status==="empty"&&(submitted||current)){stop("Couldn’t confirm this pet’s save.");return}
       const next=result.status==="saved"?result.pet:null;
       const stale=result.status==="saved"&&(result.stale||result.homeStale);
       const discovered=result.found&&(!rule||rule.trailhead);
       const changed=!samePet(next,current)||found!==discovered;
       const reload=!loaded||stale||(!submitted&&changed)||found!==discovered;
       if(submitted){
         if(samePet(restore(localStorage.getItem(queue)).pet,submitted))localStorage.removeItem(queue);
         pending=null;busy(false);channel?.postMessage("updated");
       }
       current=next;found=discovered;
       if(changed||!loaded)setPet(next);
       if(reload)mount();
       if(submitted||(loaded&&changed))updateHub();
       loaded=true;
       setStatus(stale?"Loaded the newer cloud save":next?"Synced to LegacyLink":"Ready for adoption");
     }catch{
       if(!cancelled){
         if(!loaded||pending)stop(pending?"Save pending. Reconnecting…":"Unable to connect. Retrying…");
         else stop("Checking your connection…");
       }
     }finally{
       running=false;
       if(again&&!cancelled){again=false;void refresh()}
     }
   }
   function save(state:DeviceSave){
     if(cancelled||!loaded||pending||!state.record)return;
     try{
       const next=mergeDevice(current,state);
       if(localStorage.getItem(queue))throw Error();
       localStorage.setItem(queue,JSON.stringify({pet:next,found:false}));
       pending=next;busy(true);setStatus("Saving…");void refresh();
     }catch{stop("Unable to store changes. Reopen Petopia to reload your save.")}
   }
   try{pending=restore(localStorage.getItem(queue)).pet}
   catch{queueMicrotask(()=>{if(!cancelled)stop("Unable to read pending changes.")});channel?.close();return}
   events.current={save};
   if(channel)channel.onmessage=refresh;
   const timer=setInterval(refresh,10000);
   window.addEventListener("focus",refresh);
   window.addEventListener("online",refresh);
   document.addEventListener("visibilitychange",refresh);
   void refresh();
   return ()=>{
     cancelled=true;events.current=null;channel?.close();clearInterval(timer);
     window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);
     document.removeEventListener("visibilitychange",refresh);
   };
 },[owner,trail,attempt,simulator]);
 return <section className="overflow-hidden rounded-xl bg-night-sky text-white">
   <div className="relative aspect-[854/480] w-full overflow-hidden" style={{background:"radial-gradient(ellipse at center,#29486b,#102951)"}}>
     {session&&!closed?<DeviceGame key={session.run} session={session} paused={saving} fail={false}
       passport={passport?.trail===trail?passport:null}
       onExit={()=>close(true)} onSave={state=>events.current?.save(state)}/>:
       <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-4 text-center">
         <p>{closed?"Come back soon!":status}</p>
         {(closed||status!=="Opening Petopia…")&&<button className="rounded-full bg-sunshine px-5 py-2 font-bold text-night-sky" onClick={()=>{close(false);retry(n=>n+1)}}>{closed?"Play again":"Retry"}</button>}
       </div>}
   </div>
   <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
     <div className="flex flex-wrap items-baseline gap-x-3"><h2 className="font-serif text-3xl !text-white">{pet?.name??"Petopia"}</h2>
       <span role="status" className="text-sm text-white/85">{status}</span></div>
     {simulator&&<Link className="text-sm font-bold !text-sunshine" href={simulator} target="_blank" rel="noopener">Open simulator ↗</Link>}
   </div>
 </section>;
}
