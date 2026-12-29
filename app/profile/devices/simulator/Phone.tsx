"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {pairing,type LinkState} from "@/lib/simulatorLink";

export default function Phone({ticket,email}:{ticket:string,email:string}){
  const [link,setLink]=useState<LinkState>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [edit,setEdit]=useState(false);
  const state=link?.state;
  useEffect(()=>{
    if(busy)return;
    let closed=false;
    async function check(){
      try{
        const data=await pairing("check",ticket);
        if(closed)return;
        setLink(data);
        if(data.state==="invalid" && (state==="pending"||state==="active"))setMessage("This link ended. Scan a new code on the simulator.");
      }catch{if(!closed)setMessage("Couldn’t check pairing. Refresh to try again.");}
    }
    void check();
    const timer=setInterval(check,state==="pending"?2500:12000);
    return ()=>{closed=true;clearInterval(timer);};
  },[ticket,state,busy]);

  async function submit(form:FormData){
    setBusy(true);setMessage("");
    try{
      const next=await pairing(edit?"assign":"claim",ticket,String(form.get("pin")??""),String(form.get("name")).trim());
      if(next.state==="invalid"){setMessage("Check your PIN and nickname. If the code expired, scan a fresh QR code.");return;}
      setLink(next);setEdit(false);
    }catch{setMessage("Couldn’t confirm. Check your connection and refresh.");}
    finally{setBusy(false);}
  }

  const field="mt-2 w-full rounded-xl border border-night-sky/30 px-4 py-3 text-lg";
  return <main className="min-h-dvh bg-sand px-5 py-10 text-night-sky">
    <div className="mx-auto max-w-md space-y-5">
      <p className="text-sm font-bold">LegacyLink　/　Profile　/　Devices</p>
      <section className="space-y-5 rounded-3xl bg-white p-6 shadow-sm">
        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">SIMULATOR ONLY</span>
        <h1 className="text-3xl font-bold">{edit?"Change Trailblazer":state==="active"?"You’re linked!":state==="pending"?"Confirm on the simulator":"Add a Dinglehopper"}</h1>
        <p className="break-words">Signed in as <strong>{email}</strong></p>
        {!link?<p>Checking device…</p>:state==="pending"?<>
          <p>Check that {link.serial} shows this same code for {link.player}, then tap <b>Confirm link</b> on the virtual device.</p>
          <p className="rounded-xl bg-sand p-4 text-center text-3xl font-bold tracking-widest">{link.match}</p>
          <p role="status">Waiting for confirmation…</p>
        </>:state==="active"&&!edit?<>
          <p><b>{link.serial}</b> · {link.player}</p>
          <p>The test device is linked to your account. You can return to the simulator.</p>
          {link.trail?<Link href="/profile/devices" className="button-primary">Manage devices</Link>:<button className="button-primary" onClick={()=>setEdit(true)}>Change Trailblazer</button>}
        </>:<form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit(new FormData(e.currentTarget));}}>
          {!edit&&<label className="block">8-digit PIN on the simulator
            <input required name="pin" pattern="[0-9]{8}" inputMode="numeric" autoComplete="off" maxLength={8} className={field+" tracking-widest"}/>
          </label>}
          <label className="block">Test Trailblazer nickname
            <input required name="name" defaultValue={link.player??"Scout"} maxLength={24} pattern="[A-Za-z0-9 ._\-]{1,24}" className={field} title="Use letters, numbers, spaces, periods, underscores or hyphens"/>
          </label>
          <p className="text-sm">Use a fictional nickname. This test leaves your family profiles and physical devices unchanged.</p>
          <button className="button-primary w-full" disabled={busy}>{busy?"Checking…":edit?"Save assignment":"+ Add device"}</button>
        </form>}
        {message&&<p role="alert" className="text-red-800">{message}</p>}
      </section>
    </div>
  </main>;
}
