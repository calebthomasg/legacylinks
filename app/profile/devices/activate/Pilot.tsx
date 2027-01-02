"use client";
import {useEffect,useRef,useState} from "react";
import {createClient} from "@/utils/supabase/client";
import css from "./pilot.module.css";

type Child={id:string;name:string;linked:boolean;assigned:boolean};
export type Status={state:"ready"|"checking"|"wrong"|"choose"|"unavailable"|"pending"|"active";choices?:Child[];assigned?:string;match?:string};
function Device(){
 return <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true" fill="none">
  <path d="M34 11l3-3m-3 21 3 3" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/>
  <circle cx="19" cy="20" r="16" stroke="currentColor" strokeWidth="3"/>
  <path d="m10 25 7-11 5 7 3-4 5 8Z" fill="currentColor"/><circle cx="25" cy="12" r="2.2" fill="#ffbc30"/>
 </svg>
}
export default function Pilot({unit,ticket,initial,email,demo}:{unit:string;ticket:string;initial:Status;email:string;demo?:(name:string)=>void}){
 const [step,show]=useState(initial),[busy,lock]=useState(false),[error,report]=useState("");
 const [selected,select]=useState(""),[name,rename]=useState(""),[guardian,confirm]=useState(false);
 const [slow,delay]=useState(false);
 const version=useRef(0);
 const {state,choices=[]}=step;
 const pick=choices.find(c=>c.id===selected&&!c.assigned);
 const self=unit==="LL-DH-000003"&&selected==="self";
 const other=selected==="other";
 const waiting=state==="checking"||state==="pending";
 const index=state==="choose"?2:state==="active"||state==="pending"?3:1;
 useEffect(()=>{
   if(demo||!waiting||busy)return;
   let stopped=false,inFlight=false;
   const timer=setInterval(async()=>{
    if(inFlight)return;
    inFlight=true;
    const v=version.current;
    try{
      const {data,error}=await createClient().rpc("dh_pilot_phone",{op:"check",unit,t:ticket});
      if(error)throw error;
      if(!stopped&&v===version.current){
        show(data);
        report(data.state==="ready"?"This setup expired. Scan a fresh QR code to try again.":"");
      }
    }catch{if(!stopped&&v===version.current)report("Reconnecting to LegacyLink…")}
    finally{inFlight=false}
   },2000);
   const late=setTimeout(()=>delay(true),15000);
   return ()=>{stopped=true;clearInterval(timer);clearTimeout(late)};
 },[unit,state,ticket,waiting,busy,demo]);
 async function run(op:string,digits?:string){
   if(busy)return;
   if(demo){
     if(op==="verify")show(digits==="48271306"?{state:"choose",choices:initial.choices}:{...initial,state:"wrong"});
     if(op==="assign"){
       const assigned=pick?.name||name.trim();demo(assigned);
       show({state:"pending",match:"A4F209",assigned});
     }
     return;
   }
   version.current++;lock(true);report("");delay(false);
   try{
     const {data,error}=await createClient().rpc("dh_pilot_phone",{op,unit,t:ticket,
       ...(op==="verify"?{digits}:{}),...(op==="assign"?{member_id:pick?.id??null,guardian,other_name:other?name.trim():null}:{})});
     if(error?.code==="23505"){report("This child already has a device or a setup in progress. Choose another person.");return}
     if(error)throw error;
     if(data.state==="ready"&&(op==="assign"||op==="self"))report("This pairing expired. Scan a new code on the Dinglehopper.");
     show(data);select("");rename("");confirm(false);
   }catch{report("Couldn’t complete this step. Refresh to check your connection and try again.")}
   finally{lock(false)}
 }
 function choose(id:string){select(id);confirm(false);report("")}
 return <main className={demo?css.demo:css.page}><section className={css.card}>
   <header><span className={css.badge}><Device/></span><div><b>Dinglehopper</b><small>{demo?"Practice device":unit}</small></div>
    {state!=="active"&&state!=="unavailable"&&<span className={css.count}>Step {index} of 3</span>}
   </header>
   {state!=="unavailable"&&<div className={css.progress} aria-hidden="true">{[1,2,3].map(n=><i key={n} data-on={index>=n}/>)}</div>}
   <div className={css.inner}>
    {state==="unavailable"?<><h1>Check your account</h1><p>Sign in with the LegacyLink account registered for this Dinglehopper.</p></>:
    state==="active"&&demo?<><h1>Practice complete!</h1><p>You finished setup for <b>{step.assigned}</b>. No device was linked.</p></>:state==="active"?<><h1>All linked!</h1><p><b>{step.assigned}</b>’s Dinglehopper is linked to your account. Tap Go to Home on the Dinglehopper, then open Petopia to adopt a pet.</p>{!demo&&<a href="/profile/devices" className={css.primary}>My devices</a>}</>:
    state==="pending"?<><h1>Do the codes match?</h1><p>You’re linking <b>{step.assigned}</b>’s Dinglehopper to your account.</p>
     <div className={css.code}>{step.match}</div><p>Choose <b>Confirm link</b> on the Dinglehopper only if the same code appears there.</p>
     <p role="status">Waiting for confirmation…</p>
     <small>Wrong person? Tap Decline on the Dinglehopper and scan the new QR code.</small></>:
    state==="choose"?<><h1>Who will use this device?</h1>
     <p>You’ll manage it from your account. Choosing a child here won’t change their login.</p>
     <form onSubmit={e=>{e.preventDefault();void run(self?"self":"assign")}}>
      <fieldset disabled={busy} aria-label="Device user">
       {unit==="LL-DH-000003"&&<label className={css.person} data-selected={self}>
         <span className={css.avatar}>Me</span><b>For myself</b>
         <input type="radio" name="person" checked={self} onChange={()=>choose("self")}/>
       </label>}
       {choices.map(c=><label className={css.person} key={c.id} data-selected={selected===c.id} data-used={c.assigned}>
        <span className={css.avatar}>{c.name.split(/\s+/).slice(0,2).map(n=>n[0]).join("")}</span>
        <span><b>{c.name}</b><small>{c.linked?"LegacyLink account":"Family tree"}</small></span>
        {c.assigned?<span className={css.used}><Device/>Has a device</span>:<input type="radio" name="person" checked={selected===c.id} onChange={()=>choose(c.id)}/>}
       </label>)}
       <label className={css.person} data-selected={other}><span className={css.avatar}>+</span><b>I’m setting this up for someone else</b>
        <input type="radio" name="person" checked={other} onChange={()=>choose("other")}/></label>
      </fieldset>
      {other&&<label className={css.entry}>Who is it for?
        <input required maxLength={48} value={name} placeholder="First name or nickname" onChange={e=>rename(e.target.value)}/>
        <small>This name stays with the device under your account. No new login or family tree entry is created.</small>
      </label>}
      {(pick||other)&&<label className={css.consent}><input required type="checkbox" checked={guardian} onChange={e=>confirm(e.target.checked)}/>I’m their parent or guardian and will manage this device.</label>}
      <button className={css.primary} disabled={busy||(!self&&(!guardian||(!pick&&!(other&&name.trim()))))}>Show matching code</button>
     </form></>:
    state==="checking"?<><h1>Checking the PIN</h1><p role="status">Keep the QR code on your Dinglehopper screen while we check the PIN.</p>
     {slow&&<p>Check that your Dinglehopper is on Wi-Fi. If the QR code is gone, tap Get started on the device and scan the new code.</p>}
     <button className={css.link} disabled={busy} onClick={()=>void run("cancel")}>Re-enter PIN</button></>:
    <><h1>Link your Dinglehopper</h1><p>Type the 8-digit PIN shown on your Dinglehopper. Then choose who will use it.</p>
     <form onSubmit={e=>{e.preventDefault();void run("verify",String(new FormData(e.currentTarget).get("pin")))}}>
      <label className={css.entry}>Device PIN<input required name="pin" inputMode="numeric" autoComplete="off" maxLength={8} pattern="[0-9]{8}" placeholder="8 digits"/></label>
      {state==="wrong"&&<p role="alert">That PIN didn’t match. Check the digits and try again.</p>}
      <button className={css.primary} disabled={busy}>Verify PIN</button>
     </form></>}
    {error&&<p role="alert">{error}</p>}
    <footer>Signed in as <b>{email}</b></footer>
   </div>
 </section></main>
}
