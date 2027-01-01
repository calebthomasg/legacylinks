"use client";
import {useEffect,useState} from "react";
import {usePassports} from "@/components/dashboard/PetPassport";
import ParentalControls from "./ParentalControls";
import type {ChildRules} from "@/lib/simulatorLink";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";

export type Player={family?:boolean;unavailable?:boolean;id:string;name:string;pet:string|null;petId:string|null;cat:number|null;fed:boolean|null;found:boolean};
type Unit={id:string;serial:string;label:string;state:"active"|"lost"|"replaced";trail:string;activated:string|null;synced:string|null;replaced:string|null;finds:number};
type Data={admin:boolean;players:Player[];devices:Unit[]};
export type Family={dashboard:Data;controls:Record<string,ChildRules>};
const field="mt-1 block w-full rounded-xl border border-night-sky/20 bg-white px-3 py-2.5 text-base font-medium";
const secondary="rounded-full border border-forest/30 bg-white px-4 py-2 text-sm font-bold text-forest hover:bg-sand disabled:opacity-50";
const date=(value:string|null)=>value?new Date(value).toISOString().slice(0,16).replace("T"," ")+" UTC":"Not recorded";
const simulator="/admin/dinglehopper/simulator";
function portrait(index:number){
  return {backgroundImage:"url(/dinglehopper/pet-layers.png)",backgroundSize:"500% 400%",backgroundPosition:index*25+"% 0%"};
}
function Pet({player}:{player:Player}){
  return <div className="flex items-center gap-3">
    <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-sand" aria-hidden>
      {player.cat!==null?<div className="size-14" style={portrait(player.cat)}/>:<span className="text-xl font-bold">{player.name[0]}</span>}
    </div>
    <div className="min-w-0 break-words"><b className="text-lg">{player.name}</b>
      <p className="text-sm">{player.pet?player.pet+" · "+(player.fed?"Charged":"Snack available"):"No pet adopted"}</p>
    </div>
  </div>;
}
export default function Dashboard({initial}:{initial:Family}){
  const [family,setFamily]=useState(initial);
  const {dashboard:data,controls}=family;
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [mode,setMode]=useState("");
  const [choices,setChoices]=useState<{id:string;name:string}[]>([]);
  const [choice,setChoice]=useState("");
  const [choiceError,setChoiceError]=useState(false);
  const selectedChild=choices.some(p=>p.id===choice)||data.players.some(p=>p.id===choice&&p.family);
  const records=usePassports(data.admin);
  const current=data.devices.find(d=>d.state!=="replaced");
  const player=data.players.find(p=>p.id===current?.trail);
  const retired=data.devices.filter(d=>d.state==="replaced");
  useEffect(()=>{
    if(busy)return;
    let stop=false;
    const refresh=async()=>{
      const result=await createClient().rpc("sim_parent");
      if(!stop&&!result.error)setFamily(result.data);
    };
    window.addEventListener("focus",refresh);
    const timer=setInterval(refresh,30000);
    return ()=>{stop=true;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[busy]);
  async function parent(op:string,trail:string|null,settings:Partial<ChildRules>&{nickname?:string}){
    if(busy)return false;
    setBusy(true);setMessage("");
    try{
      const {data:updated,error}=await createClient().rpc("sim_parent",{op,trail,settings});
      if(error){
        setMessage(error.code==="23505"?"That nickname is already in use.":error.code==="40001"?"Settings changed in another window. Cancel, refresh and reopen the profile.":"Couldn’t update this profile.");
        return false;
      }
      setFamily(updated);setMode("");
      setMessage(({save:"Controls saved. The online simulator will update shortly.",archive:"Profile archived. Progress kept.",restore:"Profile restored.",unmanage:"Controls removed. Progress kept."} as Record<string,string>)[op]);
      return true;
    }catch{setMessage("Connection interrupted. Refresh to check the profile.");return false;}
    finally{setBusy(false);}
  }
  async function change(op:string,value?:string,guardian=false){
    if(busy)return;
    setBusy(true);setMessage("");
    try{
      const {data:next,error}=await createClient().rpc("sim_dashboard",{
        op,device:current?.id??null,trail:op==="assign"?value:null,val:op==="assign"?(guardian?"guardian":null):value??null
      });
      if(error){setMessage(op==="assign"?"Assignment unavailable. Refresh and check your family tree.":error.code==="23505"?"That nickname is already in use.":"Couldn’t save. Check the device and try again.");return;}
      setFamily(previous=>({...previous,dashboard:next}));setMode("");
      const refreshed=await createClient().rpc("sim_parent");
      if(!refreshed.error)setFamily(refreshed.data);
      setMessage(({assign:"Assignment saved. The simulator will refresh shortly.",rename:"Device renamed.",lost:"Cloud sync paused for this simulator.",recover:"Simulator recovered. Sync can resume.",replace:"Replacement linked. The previous serial is in device history.",list:"Device information refreshed."} as Record<string,string>)[op]);
    }catch{setMessage("Connection interrupted. Refresh to check the latest state.");}
    finally{setBusy(false);}
  }
  async function toggle(op:string){
    if(mode===op){setMode("");return}
    if(op==="assign"){
      setBusy(true);setChoices([]);setChoice("");setMessage("");setChoiceError(false);
      try{
        const res=await createClient().rpc("sim_family_choices");
        if(res.error||!Array.isArray(res.data))throw Error();
        setChoices(res.data);
      }catch{setChoiceError(true)}
      finally{setBusy(false)}
    }
    setMode(op);
  }
  const lost=current?.state==="lost";
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h1 className="text-3xl tracking-tight sm:text-4xl">Your Dinglehoppers</h1>
        <p className="mt-2 text-sm font-medium">Simulator preview · Only test devices appear here.</p></div>
      <button className={secondary} disabled={busy} onClick={()=>change("list")}>Refresh</button>
    </div>
    {message&&<p role="status" className="rounded-xl bg-white px-4 py-3 font-semibold">{message}</p>}
    {data.admin&&<a className="inline-block font-bold text-forest underline" href="#parental-controls">Parental controls ↓</a>}
    {current&&player?<article className="overflow-hidden rounded-3xl bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-forest p-6 text-white">
        <div className="flex items-center gap-4">
          <div aria-hidden className="size-16 shrink-0 rounded-full border-4 border-night-sky bg-night-sky shadow-lg sm:size-24" style={portrait(24)}/>
          <div><p className="text-xs font-bold uppercase tracking-widest text-white/85">{current.serial}</p>
            <h2 className="break-all text-2xl">{current.label}</h2>
            <p className="text-sm font-semibold">{lost?"Reported lost · Sync paused":"Linked to "+player.name}</p></div>
        </div>
        {data.admin&&!lost&&<Link href={simulator} className="rounded-full bg-sunshine px-5 py-3 text-sm font-extrabold text-night-sky">Open simulator →</Link>}
      </div>
      <div className="space-y-5 p-5 sm:p-7">
        <div className="grid items-center gap-5 sm:grid-cols-2">
          <div><Pet player={player}/>{controls[player.id]&&<p className="mt-2 text-sm font-bold text-forest">{controls[player.id].paused?"Play paused":controls[player.id].quiet?"Quiet hours":"Parent-managed profile"}</p>}</div>
          <div className="rounded-2xl bg-sand p-4"><strong>{player.found?"★ The Lost Scout":"No discoveries yet"}</strong>
            <p className="mt-1 text-sm">{player.found?"1 discovery by "+player.name:"Find The Lost Scout in Trailhead to record a discovery."}</p></div>
        </div>
        {controls[player.id]&&!lost&&<div className="rounded-xl bg-sky/10 p-4 text-sm">
          <Link className="font-bold text-forest underline" target="_blank" rel="noreferrer" href={simulator+"?child="+player.id}>Open child preview →</Link>
          <p className="mt-1">Test the assigned profile in another tab. Play saves progress. This tab uses your adult account, so supervise the test.</p>
        </div>}
        <dl className="grid gap-4 border-y border-night-sky/10 py-5 text-sm sm:grid-cols-2">
          {Object.entries({"Last sync":date(current.synced),"Activated":date(current.activated),"Device discoveries":String(current.finds),"Software":"Browser simulator","Distance":"Location tracking off"}).map(([key,value])=><div key={key}><dt className="font-medium text-night-sky/65">{key}</dt><dd className="font-bold">{value}</dd></div>)}
        </dl>
        <div className="flex flex-wrap gap-2">
          {!lost&&<>{[["rename","Rename"],["assign","Assign"]].map(([op,label])=><button key={op} className={secondary} disabled={busy} onClick={()=>toggle(op)}>{label}</button>)}</>}
          <button className={secondary} disabled={busy} onClick={()=>toggle(lost?"recover":"lost")}>{lost?"Recover device":"Report lost"}</button>
          <button className={secondary} disabled={busy} onClick={()=>toggle("replace")}>Replace simulator</button>
        </div>
        {mode&&<form key={mode+current.id+current.trail} className="space-y-4 rounded-xl bg-sand p-5 text-sm font-semibold" onSubmit={e=>{e.preventDefault();const form=new FormData(e.currentTarget);void change(mode,String(form.get("value")??"").trim(),form.has("guardian"));}}>
          {mode==="assign"?<>
            <fieldset className="space-y-3">
              <legend className="mb-2 text-lg font-bold">Who will use this simulator?</legend>
              {data.players.filter(p=>!p.unavailable&&!controls[p.id]?.archived).map(p=>
                <label key={p.id} className="flex items-center gap-3">
                  <input type="radio" name="value" required value={p.id} checked={choice===p.id} onChange={()=>setChoice(p.id)} disabled={p.id===current.trail}/>
                  <span>{p.name} · {p.family?"Family member":"My account"} · {p.pet??"No pet"}{p.id===current.trail?" (current)":""}</span>
                </label>)}
              {choices.map(p=><label key={p.id} className="flex items-center gap-3">
                <input type="radio" name="value" required value={p.id} checked={choice===p.id} onChange={()=>setChoice(p.id)}/>
                <span>{p.name} · Family tree · New save</span>
              </label>)}
            </fieldset>
            {choiceError&&<p role="alert">Couldn’t load family members. Close and reopen Assign to try again.</p>}
            <p className="font-normal">Only children on your family tree without their own linked account can be added here. Each keeps a separate pet and discoveries. Sync any offline changes first.</p>
            {selectedChild&&<div className="space-y-2 rounded-xl bg-white p-4" key={choice}>
              {choices.some(p=>p.id===choice)&&<p>Petopia starts enabled. Trailhead discoveries start off. You can adjust both in Parental controls.</p>}
              <label className="flex items-start gap-2"><input className="mt-1" type="checkbox" name="guardian" required/>I’m this child’s parent or guardian and will supervise play on my account.</label>
            </div>}
          </>:mode==="rename"?<label>Device name
            <input required name="value" className={field} maxLength={32} defaultValue={current.label} pattern="[A-Za-z0-9 ._\-]+" title="Use letters, numbers, spaces, periods, underscores or hyphens"/></label>:
          <p>{mode==="replace"?"Retire "+current.serial+" and issue a new virtual serial? "+player.name+" keeps their cloud pet and discoveries. The old link expires. Sync this device first.":mode==="lost"?"Pause cloud sync for this virtual unit? Locally saved data stays in the browser.":"Resume syncing this virtual unit?"}</p>}
          <div className="flex gap-3"><button disabled={busy||(mode==="assign"&&(!choice||choice===current.trail))} className="button-primary">{mode==="replace"?"Confirm replacement":mode==="lost"?"Report lost":mode==="recover"?"Resume sync":"Save"}</button>
          <button type="button" disabled={busy} onClick={()=>setMode("")}>Cancel</button></div>
        </form>}
        <details className="text-sm"><summary className="cursor-pointer font-bold">Device ID</summary><p className="mt-2 break-all">{current.id}</p></details>
      </div>
    </article>:<section className="rounded-3xl bg-white p-7"><h2 className="text-xl">No linked simulator</h2>
      <p className="my-3">Scan the QR code on the simulator and enter the eight-digit PIN. Sign in with the LegacyLink account that owns the simulator.</p>
      {data.admin&&<Link href={simulator} className="button-primary">Open simulator</Link>}</section>}
    {data.admin&&<ParentalControls players={data.players.filter(p=>!p.unavailable)} assigned={current?.trail} controls={controls} busy={busy} save={parent}/>}
    {!!data.players.length&&<section><h2 className="mb-2 text-2xl">Saved progress</h2>
      <p className="mb-4 text-sm">Your LegacyLink account keeps your pets and discoveries when you reconnect or replace a simulator.</p>
      <div className="grid gap-3 sm:grid-cols-2">{data.players.map(p=><details key={p.id} className="rounded-2xl bg-white p-5">
        <summary className="cursor-pointer font-semibold">{p.name} · {p.pet??"No pet"} {p.id===current?.trail?" · Assigned":""}</summary>
        <div className="mt-4 space-y-2 break-all text-sm"><Pet player={p}/>{p.petId&&records[p.petId]&&<p>Pet ID · {records[p.petId].number}</p>}<p>Discoveries · {p.found?1:0}</p></div>
      </details>)}</div></section>}
    {!!retired.length&&<section><h2 className="mb-3 text-xl">Device history</h2>{retired.map(d=><p className="rounded-xl bg-white p-4" key={d.id}>{d.label} · {d.serial} · Replaced {date(d.replaced)}</p>)}</section>}
  </div>;
}
