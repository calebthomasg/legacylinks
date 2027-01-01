"use client";
import {useState} from "react";
import {createClient} from "@/utils/supabase/client";

export default function Invitations(){
 const [address,setAddress]=useState("");
 const [busy,setBusy]=useState(false);
 const [status,setStatus]=useState("");
 async function change(allow:boolean){
   if(!address.trim()||busy)return;
   setBusy(true);setStatus("");
   try{
     const {data,error}=await createClient().rpc("petopia_invite",{address:address.trim(),allow_play:allow});
     if(error)throw error;
     setStatus(data==="allowed"?"Desktop access granted. Petopia is on their dashboard.":data==="removed"?"Desktop invitation removed. Saved pets are preserved.":data==="admin"?"Admins already have access.":"No matching verified account. Check the email address.");
   }catch{setStatus("Unable to update access. Please try again.")}
   finally{setBusy(false)}
 }
 return <details className="home-card mt-8">
   <summary className="cursor-pointer font-bold">Manage Trailblazer access</summary>
   <p className="my-3 text-sm">Use a verified LegacyLink account email. Granting access adds Petopia to their dashboard without sending an email or granting admin access.</p>
   <form onSubmit={e=>{e.preventDefault();void change(true)}} className="flex flex-wrap items-center gap-4">
     <input type="email" required aria-label="LegacyLink account email" disabled={busy} placeholder="Account email" value={address}
       onChange={e=>{setAddress(e.target.value);setStatus("")}} className="min-w-0 flex-auto rounded-lg border p-3"/>
     <button disabled={busy} className="home-action">Grant access</button>
     <button disabled={busy||!address.trim()} type="button" className="home-link" onClick={()=>void change(false)}>Remove access</button>
   </form>
   <p role="status" className="mt-2 text-sm">{status}</p>
 </details>;
}
