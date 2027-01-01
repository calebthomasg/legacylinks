"use client";
import Link from "next/link";
import {useState,useEffect} from "react";
import {createClient} from "@/utils/supabase/client";
import type {Step} from "@/app/admin/dinglehopper/registration";
import {Assignment} from "../Registered";

export default function Claim({token,initial,email}:{token:string;initial:Step;email:string}){
 const [step,show]=useState(initial);
 const [busy,lock]=useState(false);
 const [message,notify]=useState("");
 useEffect(()=>{
   if(step.state!=="pending")return;
   let stop=false,running=false;
   const timer=setInterval(async()=>{
     if(running)return;
     running=true;
     try{
       const {data,error}=await createClient().rpc("sim_registration",{op:"check",token});
       if(error)throw error;
       if(!stop){show(data);notify("")}
     }catch{if(!stop)notify("Reconnecting…")}
     finally{running=false}
   },2200);
   return ()=>{stop=true;clearInterval(timer)};
 },[step.state,token]);
 async function claim(form:FormData){
   if(busy)return;
   lock(true);notify("");
   try{
     const {data,error}=await createClient().rpc("sim_registration",{op:"claim",token,entry:String(form.get("pin")),person:form.get("person")||null,guardian:form.has("guardian")});
     if(error)throw error;
     if(data.state==="invalid"){
       const check=await createClient().rpc("sim_registration",{op:"check",token});
       if(check.error)throw check.error;
       if(check.data.state==="pair")notify("Incorrect PIN. Check your simulator. Five incorrect attempts expire the code.");
       else show(check.data);
     }else show(data);
   }catch{notify("Couldn’t confirm activation. Refresh to check the latest status.")}
   finally{lock(false)}
 }
 return <main className="min-h-dvh bg-sand px-5 py-10 text-night-sky">
  <section className="home-card mx-auto max-w-md space-y-5">
   <p className="text-xs font-bold uppercase tracking-widest text-forest">LegacyLink · Simulator only</p>
   <h1 className="font-serif text-3xl">{step.state==="active"?"Dinglehopper linked":step.state==="pending"?"Confirm on the simulator":"Activate Dinglehopper"}</h1>
   <p className="break-words">Signed in as <strong>{email}</strong></p>
   {step.serial&&<p>{step.serial}</p>}
   {step.state==="pair"?<form className="space-y-5" onSubmit={e=>{e.preventDefault();void claim(new FormData(e.currentTarget))}}>
     <label className="block font-bold">8-digit PIN on the simulator
       <input name="pin" required inputMode="numeric" maxLength={8} pattern="[0-9]{8}" autoComplete="off" className="mt-2 w-full rounded-lg border p-3 text-lg tracking-widest"/>
     </label>
     <Assignment choices={step.choices??[]}/>
     <button disabled={busy} className="home-action w-full">{busy?"Checking…":"Link to my account"}</button>
   </form>:step.state==="pending"?<>
     <p>Only confirm if the code on the device matches.</p>
     <strong className="block rounded-xl bg-sand p-4 text-center text-3xl tracking-widest">{step.match}</strong>
     <p role="status">Waiting for confirmation…</p>
   </>:step.state==="active"?<p>This virtual unit is now registered to your account.</p>:<p>This code is no longer available. Start again on the simulator.</p>}
   <p role="alert">{message}</p>
   <Link className="home-link" href="/profile/devices">My devices →</Link>
  </section>
 </main>;
}
