"use client";
import {useState} from "react";
import {createClient} from "@/utils/supabase/client";
import type {RegisteredUnit} from "@/app/admin/dinglehopper/registration";

type Choice={id:string;name:string};
export function Assignment({choices,editing=false}:{choices:Choice[];editing?:boolean}){
 const [selected,setSelected]=useState(editing?"unselected":"");
 return <fieldset className="space-y-3">
   <legend className="font-bold">Who will use this Dinglehopper?</legend>
   <label className="flex items-center gap-3"><input type="radio" name="person" value="" required checked={!selected} onChange={()=>setSelected("")}/>Myself</label>
   {choices.map(c=><label key={c.id} className="flex items-center gap-3"><input type="radio" name="person" value={c.id} checked={selected===c.id} onChange={()=>setSelected(c.id)}/>{c.name}</label>)}
   {selected&&selected!=="unselected"&&<label key={selected} className="flex gap-3 text-sm"><input type="checkbox" required name="guardian"/>I’m this child’s parent or guardian and will manage this device.</label>}
 </fieldset>;
}

export default function Registered({initial}:{initial:RegisteredUnit[]}){
 const [units,setUnits]=useState(initial);
 const [choices,setChoices]=useState<Choice[]>([]);
 const [editing,setEditing]=useState("");
 const [busy,lock]=useState(false);
 const [message,notify]=useState("");
 async function update(unit:string,form?:FormData){
   lock(true);notify("");
   try{
     const db=createClient();
     if(!form){
       const {data,error}=await db.rpc("sim_registration",{op:"choices"});
       if(error)throw error;
       setChoices(data);setEditing(unit);return;
     }
     const {error}=await db.rpc("sim_registration",{op:"assign",unit,person:form.get("person")||null,guardian:form.has("guardian")});
     if(error)throw error;
     const next=await db.rpc("sim_registration",{op:"mine"});
     if(next.error)throw next.error;
     setUnits(next.data);setEditing("");notify("Simulator assignment saved.");
   }catch{notify("Couldn’t confirm the assignment. Refresh and check your family tree.")}
   finally{lock(false)}
 }
 return <section className="my-6 space-y-4">
   <h2 className="text-2xl font-bold">Activation tests</h2>
   <p className="text-sm">These virtual registrations are separate from gameplay and physical devices.</p>
   {units.map(u=><article key={u.id} className="home-card space-y-3">
     <p className="font-bold">{u.serial} · Activated</p>
     <p>Assigned to {u.assigned}</p>
     {editing===u.id?<form className="space-y-4" onSubmit={e=>{e.preventDefault();void update(u.id,new FormData(e.currentTarget))}}>
       <Assignment choices={choices} editing/>
       <button className="home-action" disabled={busy}>Save assignment</button>
       <button className="ml-4 home-link" type="button" disabled={busy} onClick={()=>setEditing("")}>Cancel</button>
     </form>:<button className="home-link" disabled={busy} onClick={()=>void update(u.id)}>Change assignment</button>}
   </article>)}
   <p role="status">{message}</p>
 </section>;
}
