"use client";
import {useEffect,useState} from "react";
import {createClient} from "@/utils/supabase/client";
type Status={state:"ready"|"unavailable"|"pending"|"active";match?:string;assigned?:string;choices?:Array<{id:string;name:string}>};
export default function Pilot({ticket,initial,email}:{ticket:string;initial:Status;email:string}){
 const [step,show]=useState(initial);
 const [busy,lock]=useState(false);
 const [error,report]=useState("");
 const [editing,edit]=useState(false);
 useEffect(()=>{
   if(step.state!=="pending"||editing)return;
   let cancelled=false;
   const timer=setInterval(async()=>{
     const {data,error}=await createClient().rpc("dh_pilot_phone",{op:"check",t:ticket});
     if(cancelled)return;
     if(error){report("Checking connection…");return}
     report(data.state==="ready"?"This pairing expired. Scan a fresh code on your device.":"");show(data);
   },3000);
   return ()=>{cancelled=true;clearInterval(timer)};
 },[step.state,ticket,editing]);
 async function send(form:FormData){
   lock(true);report("");
   try{
     const {data,error}=await createClient().rpc("dh_pilot_phone",{op:"claim",t:ticket,digits:form.get("digits"),member_id:form.get("member"),guardian:form.has("guardian")});
     if(error?.code==="23505"){report("This family member already has a Dinglehopper. Select a different person.");return}
     if(error)throw error;
     show(data);edit(false);
   }catch{report("Unable to request activation. Check your connection and try again.")}
   finally{lock(false)}
 }
 return <main className="min-h-dvh bg-sand px-5 py-12 text-night-sky">
  <section className="home-card mx-auto max-w-md space-y-5">
   <p className="text-sm font-bold text-forest">Dinglehopper · LL-DH-000001</p>
   <h1 className="font-serif text-3xl">{step.state==="active"?"Device linked":step.state==="pending"&&!editing?"Check both screens":"Activate your Dinglehopper"}</h1>
   <p className="break-words">Signed in as <strong>{email}</strong></p>
   {step.state==="unavailable"?<p>This pilot unit is reserved for another account. Sign in with the LegacyLink account used to register it.</p>:step.state==="active"?<><p>You manage this device for {step.assigned}. Open Petopia on the device to play. Your simulator pet stays separate.</p><a href="/profile/devices" className="home-link">My devices →</a></>:step.state==="pending"&&!editing?<><p>Managed by you for <strong>{step.assigned}</strong></p><p>Tap Confirm link on the Dinglehopper only if it shows the same code.</p>
   <strong className="block rounded-xl bg-sand py-4 text-center text-3xl tracking-widest">{step.match}</strong>
   <p role="status">Waiting for device confirmation…</p><p>If the device still shows a QR code, check the PIN and Wi-Fi connection.</p><button className="home-link" onClick={()=>edit(true)}>Change person or PIN</button></>:<form className="space-y-5" onSubmit={e=>{e.preventDefault();void send(new FormData(e.currentTarget))}}>
    <p>You’ll manage this device from your account. Each family member starts with their own pet.</p>
    <fieldset className="space-y-3"><legend className="font-bold">Who will use this device?</legend>
    {step.choices?.map(c=><label key={c.id} className="flex gap-3 items-center"><input type="radio" name="member" value={c.id} required/>{c.name}</label>)}
    <a href="/tree" target="_blank" rel="noreferrer" className="home-link block">Missing a child? Check your family tree ↗</a>
    <p className="text-sm">Choose a living child on your tree who doesn’t have their own login. Refresh this page after any changes.</p>
    </fieldset>
    <label className="flex gap-3"><input type="checkbox" name="guardian" required/>I’m this child’s parent or guardian and will manage this device.</label>
    <label className="block font-bold">8-digit PIN on the device<input name="digits" required autoComplete="off" inputMode="numeric" maxLength={8} pattern="[0-9]{8}" className="mt-2 w-full rounded-lg border p-3 tracking-widest"/></label>
    <button className="home-action w-full" disabled={busy||!step.choices?.length}>{busy?"Connecting…":"Link to my account"}</button>
   </form>}
   <p role="alert">{error}</p>
  </section>
 </main>;
}
