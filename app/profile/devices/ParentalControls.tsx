"use client";
import {useState} from "react";
import type {ChildRules} from "@/lib/simulatorLink";

type Player={id:string;name:string};
type Props={
  players:Player[]; assigned?:string; controls:Record<string,ChildRules>;
  busy:boolean;
  save:(op:string,id:string|null,settings:Partial<ChildRules>&{nickname?:string})=>Promise<boolean>;
};
const button="rounded-full border border-forest/30 bg-white px-4 py-2 text-sm font-bold text-forest hover:bg-sand disabled:opacity-50";
const input="mt-1 block w-full rounded-xl border border-night-sky/25 bg-white px-3 py-2.5 text-base font-medium";
function status(c:ChildRules){
  if(c.archived)return "Archived";
  if(c.paused)return "Play paused";
  if(c.quiet)return "Quiet hours now";
  return [c.petopia&&"Petopia",c.trailhead&&"Trailhead"].filter(Boolean).join(" + ") || "Both apps off";
}
export default function ParentalControls({players,assigned,controls,busy,save}:Props){
  const [editor,edit]=useState<{id:string|null;name:string;rules?:ChildRules}|null>(null);
  const [quiet,setQuiet]=useState(false);
  const [error,setError]=useState("");
  const [zone,timeZone]=useState("UTC");
  const [confirm,setConfirm]=useState("");
  function open(player?:Player){
    const rules=player?controls[player.id]:undefined;
    edit({id:player?.id??null,name:player?.name??"",rules});
    setQuiet(!!rules?.start);
    timeZone(rules?.zone||Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC");
    setConfirm("");setError("");
  }
  async function submit(op:string,form?:FormData){
    if(!editor)return;
    const settings:Partial<ChildRules>&{nickname?:string}={revision:editor.rules?.revision??0};
    if(form){
      const nickname=String(form.get("nickname")??"").trim();
      const start=quiet?String(form.get("start")):null;
      const end=quiet?String(form.get("end")):null;
      if(!nickname){setError("Enter a test nickname.");return;}
      if(quiet&&start===end){setError("Choose different start and end times. Use Pause play to block the whole day.");return;}
      Object.assign(settings,{nickname,start,end,zone,paused:form.has("paused"),petopia:form.has("petopia"),trailhead:form.has("trailhead")});
    }
    setError("");
    if(await save(op,editor.id,settings))edit(null);
    else setError("Couldn’t save. Check the nickname, current assignment and latest settings before retrying.");
  }
  const rules=editor?.rules;
  const managed=players.filter(p=>controls[p.id]);
  const regular=players.filter(p=>!controls[p.id]);
  return <section id="parental-controls" className="space-y-4 rounded-3xl border border-night-sky/10 bg-white p-5 sm:p-7">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-xs font-extrabold uppercase tracking-widest text-forest">Family · Simulator</p>
      <h2 className="text-2xl">Parental controls</h2></div>
      <button className="button-primary" disabled={busy} onClick={()=>open()}>+ Child profile</button>
    </div>
    <p className="max-w-2xl text-sm">Use a fictional nickname for this preview. You manage play from your account. A child profile has no email, password or independent access to LegacyLink.</p>
    {managed.map(p=>{
      const c=controls[p.id];
      return <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-sand p-4" key={p.id}>
        <div><b>{p.name}</b>{p.id===assigned&&<span className="ml-2 text-xs font-bold text-forest">Assigned</span>}
          <p className="text-sm">{status(c)}</p>
          {c.start&&<small>Quiet from {c.start} to {c.end} · {c.zone}</small>}</div>
        <button disabled={busy} className={button} onClick={()=>open(p)}>{c.archived?"Restore profile":"Manage "+p.name}</button>
      </div>;
    })}
    {!!regular.length&&<div className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold">Keep an existing Trailblazer’s progress</span>
      {regular.map(p=><button key={p.id} disabled={busy} className={button} onClick={()=>open(p)}>Set controls for {p.name}</button>)}
    </div>}
    {editor&&<div key={editor.id??"create"} className="space-y-4 rounded-2xl bg-sand p-5">
      <h3 className="text-xl">{rules?.archived?"Restore "+editor.name+"?":editor.id?"Manage "+editor.name:"Add a child profile"}</h3>
      {rules?.archived||confirm?<div className="space-y-3">
        <p>{rules?.archived?"This profile will be available for assignment with its saved settings and progress.":confirm==="archive"?"Hide this profile from assignment. Its pet, discoveries and controls will stay saved.":"This Trailblazer will regain unrestricted simulator access. Their pet and discoveries stay with them."}</p>
        <button className={button} disabled={busy} onClick={()=>submit(rules?.archived?"restore":confirm)}>{rules?.archived?"Restore":confirm==="archive"?"Confirm archive":"Remove controls"}</button>
        <button className="ml-4 font-bold" disabled={busy} onClick={()=>rules?.archived?edit(null):setConfirm("")}>Cancel</button>
      </div>:<form className="space-y-4" onSubmit={e=>{e.preventDefault();void submit(editor.id?"save":"create",new FormData(e.currentTarget));}}>
        <label className="block text-sm font-bold">Test nickname<input required name="nickname" autoComplete="off" maxLength={24} pattern="[A-Za-z0-9 ._\-]+" title="Use letters, numbers, spaces, periods, underscores or hyphens" className={input} defaultValue={editor.name} placeholder="Example · River"/></label>
        <fieldset className="divide-y divide-night-sky/10 rounded-xl bg-white px-4">
          {([["paused","Pause play",rules?.paused??false],["petopia","Allow Petopia",rules?.petopia??true],["trailhead","Allow Trailhead discoveries",rules?.trailhead??false]] as const).map(([key,label,on])=>
            <label key={key} className="flex cursor-pointer items-center justify-between gap-4 py-3 font-bold">{label}<input type="checkbox" name={key} className="size-5 accent-forest" defaultChecked={on}/></label>)}
          <label className="flex cursor-pointer items-center justify-between gap-4 py-3 font-bold">Daily quiet hours<input type="checkbox" className="size-5 accent-forest" checked={quiet} onChange={e=>setQuiet(e.target.checked)}/></label>
        </fieldset>
        {quiet&&<div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>Start<input className={input} type="time" name="start" required defaultValue={rules?.start??"20:00"}/></label>
            <label>End<input className={input} type="time" name="end" required defaultValue={rules?.end??"07:00"}/></label>
          </div>
          <label className="block">Time zone<select className={input} value={zone} onChange={e=>timeZone(e.target.value)}>
            {[...new Set([zone,"UTC",...(Intl.supportedValuesOf?.("timeZone")??["America/Chicago"])])].map(z=><option key={z}>{z}</option>)}
          </select></label>
          <p className="text-sm">Both apps pause during this window, including overnight.</p>
        </div>}
        <p className="text-sm">Managed play needs a connection to check limits. Location tracking is off. Use Assign above to switch the device to a saved profile.</p>
        <div className="flex flex-wrap items-center gap-3"><button className="button-primary" disabled={busy}>{editor.id?"Save controls":"Create child profile"}</button>
          <button type="button" className={button} disabled={busy} onClick={()=>edit(null)}>Cancel</button>
        </div>
        {rules&&<div className="flex flex-wrap gap-4 border-t border-night-sky/15 pt-3 text-sm">
          {editor.id!==assigned?<button type="button" disabled={busy} className="font-bold underline" onClick={()=>setConfirm("archive")}>Archive profile</button>:<span>Reassign the device before archiving.</span>}
          <button type="button" disabled={busy} className="font-bold underline" onClick={()=>setConfirm("unmanage")}>Remove controls</button>
        </div>}
      </form>}
      {error&&<p role="alert" className="text-sm font-bold text-red-800">{error}</p>}
    </div>}
  </section>;
}
