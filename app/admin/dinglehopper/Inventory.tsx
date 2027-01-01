"use client";
import Link from "next/link";
import {useState} from "react";
import {createClient} from "@/utils/supabase/client";
import {type RegisteredUnit,states} from "./registration";

export default function Inventory({initial}:{initial:RegisteredUnit[]|null}){
 const [units,setUnits]=useState(initial);
 const [busy,setBusy]=useState(false);
 const [note,setNote]=useState(initial?"":"Couldn’t load inventory. Refresh to try again.");
 const [label,setLabel]=useState("");
 async function run(op:string,unit?:string){
   if(busy)return;
   setBusy(true);setNote("");
   try{
     const db=createClient();
     let notice="";
     if(op!=="inventory"){
       const {data,error}=await db.rpc("sim_registration",{op,unit,entry:op==="register"?label.trim():null});
       if(error?.code==="23505"){setNote("That inventory label is already in use.");return}
       if(error||!data?.serial)throw Error();
       if(op==="register")setLabel("");
       notice=data.serial+(op==="register"?" registered. Prepare it when ready for handoff.":" is ready for activation.");
     }
     const {data,error}=await db.rpc("sim_registration",{op:"inventory"});
     if(error)throw error;
     setUnits(data);setNote(notice);
   }catch{setNote("Couldn’t confirm the change. Refresh inventory before retrying.")}
   finally{setBusy(false)}
 }
 return <main className="mx-auto max-w-5xl px-5 py-9 text-night-sky">
   <Link className="home-link" href="/admin">← Operations</Link>
   <p className="mt-7 text-xs font-bold uppercase tracking-widest text-forest">Simulator only</p>
   <h1 className="home-section-title my-2">Dinglehopper inventory</h1>
   <p>Register a virtual unit, prepare it for handoff, then test activation on the round display. Physical units and existing pets stay unchanged.</p>
   <Link className="home-link mt-4 inline-block" href="/admin/dinglehopper/welcome">Try the new welcome experience →</Link>
   <form className="home-card my-7 flex flex-wrap items-end gap-4" onSubmit={e=>{e.preventDefault();void run("register")}}>
     <label className="min-w-0 flex-auto text-sm font-bold">Inventory label
       <input className="mt-2 block w-full rounded-lg border p-3" placeholder="Example · Bench 01" required maxLength={40} pattern="[A-Za-z0-9 ._\-]+" value={label} onChange={e=>setLabel(e.target.value)}/>
     </label>
     <button className="home-action" disabled={busy||!label.trim()}>Register Dinglehopper</button>
     <p className="w-full text-sm">Use an internal label without customer information. The system assigns a permanent simulator serial.</p>
   </form>
   <div className="flex items-center justify-between"><h2 className="font-serif text-2xl">Virtual units ({units?.length??0})</h2><button disabled={busy} onClick={()=>void run("inventory")} className="home-link">Refresh</button></div>
   <p role="status" className="my-3 text-sm font-semibold">{note}</p>
   {units?.length===0&&<p>No virtual units registered yet.</p>}
   {units?.map(u=><article key={u.id} className="home-card mb-3 flex flex-wrap items-center justify-between gap-4">
     <div><h3 className="font-bold">{u.label}</h3><p className="text-sm">{u.serial}</p></div>
     <div><strong>{states[u.state]}</strong><p className="text-sm">{u.activated?"Activated":"Registered"} {new Date(u.activated||u.registered).toLocaleDateString("en-US")}</p></div>
     {!u.operator?<span className="text-sm">Managed by another operator</span>:u.state==="registered"?
      <button className="home-action" disabled={busy} onClick={()=>void run("prepare",u.id)}>Prepare for activation</button>:
      <Link className="home-link" href={"/admin/dinglehopper/simulator?registration="+u.id}>Open simulator →</Link>}
   </article>)}
 </main>;
}
