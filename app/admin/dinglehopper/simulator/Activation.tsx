"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {Scan} from "./Pairing";
import {type Step,states} from "../registration";
import css from "./sim.module.css";

export default function Activation({unit}:{unit:string}){
 const [step,show]=useState<Step>();
 const [error,report]=useState("");
 const [busy,setBusy]=useState(false);
 const generation=useRef(0);
 const state=step?.state;
 useEffect(()=>{
   if(busy||state==="active")return;
   let stop=false;
   async function refresh(){
     const n=++generation.current;
     try{
       const {data,error}=await createClient().rpc("sim_registration",{op:"status",unit});
       if(stop||generation.current!==n)return;
       if(error||!data?.serial)throw Error();
       show(prev=>({...data,pin:data.state==="pair"&&prev?.ticket===data.ticket?prev?.pin:null}));
       report("");
     }catch{if(!stop&&n===generation.current)report("Unable to verify this unit. Check your connection and operator account.")}
   }
   void refresh();
   const timer=setInterval(refresh,3000);
   return ()=>{stop=true;clearInterval(timer)};
 },[unit,busy,state]);
 async function run(op:string){
   if(busy)return;
   generation.current++;setBusy(true);
   try{
     const {data,error}=await createClient().rpc("sim_registration",{op,unit,token:step?.ticket,entry:op==="approve"?step?.match:null});
     if(error||!data?.serial)throw Error();
     show(data);report("");
   }catch{report("This activation changed or expired. Check the current screen.")}
   finally{setBusy(false)}
 }
 const action=(op:string,text:string,onDisplay=true)=><button className={onDisplay?css.action:undefined} disabled={busy} onClick={()=>void run(op)}>{text}</button>;
 const url=step?.ticket?window.location.origin+"/profile/devices/simulator?t="+step.ticket+"&test=1":"";
 return <main className={css.shell}>
  <header><Link href="/admin/dinglehopper">‹ Inventory</Link><h1>Dinglehopper <span>Activation test</span></h1></header>
  <div className={css.layout}>
   <section className={css.stage}>
    <div className={css.device}><div className={css.face}>
     <section className={css.panel} aria-live="polite">
      {error?<small>{error}</small>:!step?<small>Checking registration…</small>:state==="registered"?<small>Prepare this unit in inventory first.</small>:
       state==="ready"?<><h2>Hello, Trailblazer!</h2><small>{step.serial}</small>{action("start","Activate")}</>:
       state==="pair"&&step.pin?<><small>Scan to link your account</small><Scan url={url}/><strong className="tracking-widest">PIN {step.pin}</strong></>:
       state==="pair"?<><small>Generate a new code to resume.</small>{action("start","New QR + PIN")}</>:
       state==="pending"?<><h2>Same code?</h2><strong className="tracking-widest">{step.match}</strong><small>Compare with your phone</small>{action("approve","Confirm link")}{action("cancel","Decline")}</>:
       state==="active"?<><h2>All linked!</h2><small>{step.serial}</small><small>Open My devices on your phone.</small></>:<small>Check registration</small>}
     </section>
    </div></div>
   </section>
   <aside>
    <section><h2>Simulator only</h2><p>{step?.serial}</p><strong>{state&&state in states?states[state as keyof typeof states]:"Checking…"}</strong></section>
    <section><h2>Test the handoff</h2>
     <p>Scan the QR code on your phone, sign in to LegacyLink and enter the eight digits on the display. Confirm only if both screens match.</p>
     {state==="pair"&&step?.pin&&<><p>Expires at {new Date(step.expires!).toLocaleTimeString()}</p>
       <a href={url} target="_blank" rel="noreferrer" className="underline">Open phone setup ↗</a>
       <div className={css.grid} style={{gridTemplateColumns:"1fr 1fr",margin:"12px 0"}}>{action("start","New QR + PIN",false)}{action("cancel","Cancel",false)}</div></>}
     <p>Registration tests don’t replace your play simulator or move pets.</p>
    </section>
    <Link href="/admin/dinglehopper" className="home-link">Back to inventory</Link>
   </aside>
  </div>
 </main>;
}
