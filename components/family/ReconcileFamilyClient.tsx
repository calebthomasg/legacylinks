"use client";
import {useMemo,useState,useTransition} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {rankMatches,eligible,displayName, type MatchPerson,type AlternateName,type TreeRelation} from "@/lib/family/matching";
import {getRelationshipLabel} from "@/utils/relationshipTypes";
import {recommendRecord,historyLabels,type RecordHistory} from "@/lib/family/reconciliationReview";
import {birthdayLabel} from "@/lib/family/profileSync";

type Connection={account_id:string;first_name:string|null;last_name:string|null;display_name:string;birth_month:number|null;birth_day:number|null;relationship_type:string};
type ReviewPerson=MatchPerson&{created_at:string};
type Props={userId:string;rootId:string;connections:Connection[];people:ReviewPerson[];aliases:AlternateName[];relations:TreeRelation[];history:Record<string,RecordHistory>};
const recordDate=(date:string)=>new Date(date).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",second:"2-digit"});
const relatedLabels=(p:string,root:string,relations:TreeRelation[])=>relations.filter(r=>r.person_id===root&&r.related_person_id===p).map(r=>getRelationshipLabel(r.relationship_type));
const relLabel=(t:string)=>t==="other"?"Family member":getRelationshipLabel(t);
export default function ReconcileFamilyClient({userId,rootId,connections,people,aliases,relations,history}:Props){
 const router=useRouter();
 const [filter,setFilter]=useState<"all"|"review"|"linked">("all");
 const [choices,setChoices]=useState<Record<string,string>>({});
 const [confirm,setConfirm]=useState<Record<string,boolean>>({});
 const [busy,setBusy]=useState<string|null>(null);
 const [message,setMessage]=useState<{account:string;error:boolean;text:string}|null>(null);
 const [pending,startTransition]=useTransition();
 const rows=useMemo(()=>connections.map(c=>{
  const linked=people.filter(p=>p.linked_user_id===c.account_id);
  const candidates=people.filter(p=>p.id!==rootId&&p.linked_user_id!==userId&&eligible(p,c.account_id));
  const ranked=rankMatches({id:c.account_id,first_name:c.first_name,last_name:c.last_name,birth_month:c.birth_month??undefined,birth_day:c.birth_day??undefined},candidates,aliases,relations,rootId,[c.relationship_type]);
  return {c,linked,candidates,ranked,review:linked.length!==1||linked.some(p=>!eligible(p,c.account_id))};
 }).sort((a,b)=>Number(b.review)-Number(a.review)||a.c.display_name.localeCompare(b.c.display_name)),[connections,people,aliases,relations,rootId,userId]);
 const reviewCount=rows.filter(r=>r.review).length;
 const visible=rows.filter(r=>filter==="all"||filter==="review"&&r.review||filter==="linked"&&!r.review);
 async function save(c:Connection,linked:MatchPerson[],personId:string){
  if(!personId||busy||pending)return;
  const moving=linked.some(p=>p.id!==personId);
  if(moving&&!confirm[c.account_id])return;
  setBusy(c.account_id);setMessage(null);
  try{
   const supabase=createClient();
   const {error}=await supabase.rpc("reconcile_family_connection",{target_account:c.account_id,target_person:personId,expected_links:linked.map(p=>p.id)});
   if(error)throw new Error(error.message);
   setMessage({account:c.account_id,error:false,text:"Profile linked. Shared details will now appear in your family tree."});
   setChoices(old=>({...old,[c.account_id]:""}));setConfirm(old=>({...old,[c.account_id]:false}));
   startTransition(()=>router.refresh());
  }catch(error){setMessage({account:c.account_id,error:true,text:error instanceof Error?error.message:"Couldn’t link this family member. Try again."});}
  finally{setBusy(null);}
 }
 if(!rows.length)return <div className="mt-8 rounded-xl bg-white p-6 text-night-sky">You don’t have accepted family connections yet. <Link href="/family/connect" className="font-semibold underline">Find family</Link></div>;
 return <div className="mt-7">
  <div role="group" aria-label="Filter connections" className="mb-5 flex flex-wrap gap-2">
   {([{key:"all",label:"All ("+rows.length+")"},{key:"review",label:"Needs review ("+reviewCount+")"},{key:"linked",label:"Linked ("+(rows.length-reviewCount)+")"}] as const).map(item=><button key={item.key} type="button" aria-pressed={filter===item.key} onClick={()=>setFilter(item.key)} className={"min-h-11 rounded-full border px-4 py-2 text-sm font-semibold transition-colors "+(filter===item.key?"border-night-sky bg-night-sky text-white":"border-night-sky/20 bg-white text-night-sky hover:border-night-sky")}>{item.label}</button>)}
  </div>
  {visible.length===0&&<p className="rounded-xl bg-white p-5 text-night-sky/75">No connections in this category.</p>}
  <div className="grid gap-4 sm:grid-cols-2">
  {visible.map(({c,linked,candidates,ranked,review})=>{
   const selected=choices[c.account_id]||"";const moving=linked.some(p=>p.id!==selected)&&!!selected;
   const suggested=ranked.filter(r=>!r.linked).slice(0,3);
   const birthday=birthdayLabel(c.birth_month,c.birth_day);
   const person=candidates.find(p=>p.id===selected);
   const recommendation=recommendRecord(linked.filter(p=>eligible(p,c.account_id)),history);
   const pick=(id:string)=>{setChoices(old=>({...old,[c.account_id]:id}));setConfirm(old=>({...old,[c.account_id]:false}));};
   return <article key={c.account_id} className="flex flex-col gap-4 rounded-xl bg-white p-5 shadow-sm text-night-sky sm:p-6">
    <div className="flex items-start justify-between gap-3">
     <div className="min-w-0"><h2 className="break-words text-xl font-semibold">{c.display_name}</h2><p className="mt-1 text-sm text-night-sky/70">{relLabel(c.relationship_type)}{birthday?" · "+birthday:""}</p></div>
     <span className={"shrink-0 rounded-md px-2 py-1 text-xs font-semibold "+(review?"bg-sunshine/35 text-night-sky":"bg-teal/15 text-night-sky")}>{linked.length>1?"Multiple links":review?"Needs link":"Linked"}</span>
    </div>
    {linked.length===1&&<div className="rounded-lg bg-night-sky/5 p-3 text-sm"><p className="font-semibold">Currently linked to</p><p className="mt-1">{displayName(linked[0])} <Link href={"/people/"+linked[0].id} className="ml-1 underline">View record</Link></p></div>}
    {linked.length>1&&<div className="space-y-3">
     <div><h3 className="font-semibold">Which record should stay linked?</h3><p className="mt-1 text-sm text-night-sky/75">This account is attached to more than one tree record. Compare the records and keep the link on the one that best represents your family member.</p></div>
     <div role="radiogroup" aria-label={"Select primary record for "+c.display_name} className="space-y-2">
     {linked.slice().sort((a,b)=>Number(b.id===recommendation?.id)-Number(a.id===recommendation?.id)||a.created_at.localeCompare(b.created_at)).map(p=>{
      const h=history[p.id];const recommended=p.id===recommendation?.id;const canSelect=eligible(p,c.account_id);return <div key={p.id} className={"rounded-lg border p-3 "+(selected===p.id?"border-night-sky bg-sunshine/15":"border-night-sky/20")}>
       <label className="flex cursor-pointer items-start gap-3"><input type="radio" name={"primary-"+c.account_id} className="mt-1 h-4 w-4 shrink-0 accent-night-sky" checked={selected===p.id} disabled={!canSelect} onChange={()=>pick(p.id)}/><span className="min-w-0 space-y-1 text-sm">
        <span className="block font-semibold">{displayName(p)}{recommended&&<span className="ml-2 inline-block rounded-md bg-sunshine/40 px-2 py-0.5 text-xs">Recommended</span>}</span>
        <span className="block text-xs text-night-sky/70">Added {recordDate(p.created_at)} · Record {p.id.slice(-6)}</span>
        <span className="block">{h&&h.complete?(historyLabels(h).join(" · ")||"No additional history recorded"):"History could not be fully checked"}</span>
        {recommended&&<span className="block text-xs text-night-sky/75">{recommendation?.reason}</span>}
        {!canSelect&&<span className="block text-xs">Not eligible for a living account link.</span>}
       </span></label>
       <Link href={"/people/"+p.id} className="ml-7 mt-2 inline-block text-sm font-medium underline underline-offset-2">View tree record</Link>
      </div>;
     })}</div>
     <p className="text-xs leading-relaxed text-night-sky/75">Keeping one linked record removes the account link from the others. It does not delete or merge those records or transfer their history.</p>
    </div>}
    {suggested.length>0&&<div><p className="mb-2 text-sm font-semibold">Possible matches in your tree</p><div className="space-y-2">{suggested.map(({person,reasons})=><button key={person.id} type="button" aria-pressed={selected===person.id} onClick={()=>{setChoices(old=>({...old,[c.account_id]:person.id}));setConfirm(old=>({...old,[c.account_id]:false}));}} className={"w-full rounded-lg border p-3 text-left "+(selected===person.id?"border-night-sky bg-sunshine/15":"border-night-sky/15 hover:border-night-sky/60")}><span className="block text-sm font-semibold">{displayName(person)}</span><span className="mt-1 block text-xs text-night-sky/70">{reasons.join(" · ")}</span></button>)}</div></div>}
    <div>
     <label className="mb-1.5 block text-sm font-semibold" htmlFor={"match-"+c.account_id}>{linked.length>0?"Choose a different tree record (optional)":"Choose a person in your tree"}</label>
     <select id={"match-"+c.account_id} className="w-full rounded-lg border border-night-sky/25 bg-white px-3 py-3 text-base" value={linked.length>1&&linked.some(p=>p.id===selected)?"":selected} onChange={e=>{setChoices(old=>({...old,[c.account_id]:e.target.value}));setConfirm(old=>({...old,[c.account_id]:false}));}}>
      <option value="">Select a person</option>
      {candidates.filter(p=>linked.length<=1||p.linked_user_id!==c.account_id).map(p=><option key={p.id} value={p.id}>{displayName(p)}{p.birth_date?" · "+p.birth_date:""}{relatedLabels(p.id,rootId,relations).length?" · "+relatedLabels(p.id,rootId,relations).join(", "):""}{p.linked_user_id===c.account_id?" (currently linked)":""} · Record {p.id.slice(-6)}</option>)}
     </select>
     {!candidates.length&&<p className="mt-2 text-sm">No eligible living records. <Link href="/tree" className="underline">Add a person in your tree</Link>, then return here.</p>}
    </div>
    {moving&&<label className="flex items-start gap-2 rounded-lg border border-sunshine bg-sunshine/10 p-3 text-sm"><input className="mt-1 h-4 w-4 shrink-0 accent-night-sky" type="checkbox" checked={!!confirm[c.account_id]} onChange={e=>setConfirm(old=>({...old,[c.account_id]:e.target.checked}))}/><span>Keep the account linked to {person?displayName(person):"the selected person"} (record {selected.slice(-6)}). Remove the link from the other records, without deleting or merging them.</span></label>}
    {message?.account===c.account_id&&<p role={message.error?"alert":"status"} className={"text-sm "+(message.error?"text-red-800":"text-night-sky")}>{message.text}</p>}
    <button type="button" disabled={!selected||!!busy||pending||moving&&!confirm[c.account_id]||linked.length===1&&linked[0].id===selected} onClick={()=>save(c,linked,selected)} className="mt-auto min-h-11 self-start rounded-full bg-sky px-5 py-2.5 text-sm font-semibold text-night-sky transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">{busy===c.account_id?"Linking…":moving?"Keep selected profile link":"Link profile"}</button>
   </article>
  })}
  </div>
 </div>;
}
