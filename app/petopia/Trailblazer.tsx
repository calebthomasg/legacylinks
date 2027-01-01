"use client";
import {useState} from "react";
import dynamic from "next/dynamic";
import {createClient} from "@/utils/supabase/client";
const DesktopGame=dynamic(()=>import("@/app/admin/dinglehopper/simulator/DesktopGame"),{ssr:false});

export default function Trailblazer({owner,initial}:{owner:string;initial:string|null}){
 const [trail,setTrail]=useState(initial);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState(false);
 async function play(){
   setBusy(true);setError(false);
   try{
     const {data,error}=await createClient().rpc("petopia_desktop",{start_play:true});
     if(error||data?.state!=="active"||!data.trail)throw Error();
     setTrail(data.trail);
   }catch{setError(true)}
   finally{setBusy(false)}
 }
 if(trail)return <DesktopGame owner={owner} trail={trail} onChange={()=>{}}/>;
 return <section className="home-card text-center">
   <h2 className="font-serif text-3xl">Welcome, Trailblazer!</h2>
   <p className="my-4">Adopt a companion and decorate their room. Your pet will be saved to your LegacyLink account.</p>
   <button disabled={busy} className="home-action" onClick={()=>void play()}>{busy?"Opening Petopia…":"Play Petopia"}</button>
   {error&&<p role="alert" className="mt-3">Couldn’t open your save. Check your invitation or try again.</p>}
 </section>;
}
