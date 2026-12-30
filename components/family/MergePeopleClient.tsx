"use client";
import {useState} from "react";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {recommendRecord,historyLabels,type RecordHistory} from "@/lib/family/reconciliationReview";
type Item={id:string;name:string;linked:boolean;birthDate:string|null;created_at:string;updated_at:string|null;photo:string|null;history:RecordHistory};
export default function MergePeopleClient({records}:{records:Item[]}){
 const history=Object.fromEntries(records.map(r=>[r.id,r.history]));
 const recommendation=recommendRecord(records,history);
 const [keep,setKeep]=useState(recommendation?.id??records[0].id);
 const [confirmed,setConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [done,setDone]=useState(false);
 const primary=records.find(r=>r.id===keep)!;
 const duplicate=records.find(r=>r.id!==keep)!;
 async function merge(){
  if(!confirmed||busy||!records.every(r=>r.history.complete))return;
  setBusy(true);setError("");
  try{
   const supabase=createClient();
   const {error}=await supabase.rpc("merge_my_tree_people",{keep_id:primary.id,remove_id:duplicate.id,keep_version:primary.updated_at,remove_version:duplicate.updated_at});
   if(error)throw new Error(error.message);
   setDone(true);
  }catch(e){setError(e instanceof Error?e.message:"The merge could not be completed. No changes were saved.");}finally{setBusy(false);}
 }
 if(done)return <div className="mt-6 rounded-xl bg-white p-6"><h2 className="text-2xl font-semibold text-night-sky">Profiles merged</h2><p className="mt-2 text-night-sky/75">Your family tree now uses one record. The duplicate is archived, and the combined history is available on the primary profile.</p><Link href="/tree" className="mt-5 inline-flex rounded-full bg-sky px-5 py-3 font-semibold text-night-sky">Return to family tree</Link></div>;
 return <div className="mt-6">
  <h2 className="text-xl font-semibold text-night-sky">Choose the primary record</h2><p className="mt-1 text-sm text-night-sky/70">The account link and history from both records will be preserved, regardless of which one you keep.</p>
  <div role="radiogroup" aria-label="Primary profile" className="mt-4 grid gap-4 sm:grid-cols-2">{records.map(p=><div key={p.id} className={"rounded-xl border bg-white p-5 "+(keep===p.id?"border-night-sky ring-1 ring-night-sky":"border-night-sky/10")}>
   <label className="flex cursor-pointer items-start gap-3">
    <input type="radio" name="primary" className="mt-2 h-5 w-5 shrink-0 accent-night-sky" checked={keep===p.id} onChange={()=>{setKeep(p.id);setConfirmed(false);}}/>
    <span className="min-w-0"><span className="flex flex-wrap items-center gap-2"><span className="font-semibold text-night-sky">{p.name}</span>{p.id===recommendation?.id&&<span className="rounded-md bg-sunshine/40 px-2 py-1 text-xs font-semibold">Recommended</span>}</span><span className="block text-xs text-night-sky/60">Record {p.id.slice(-6)}</span><span className="block mt-1 text-sm">{p.linked?"Connected account":"Manual tree record"}</span></span>
   </label>
   <div className="mt-4 flex items-center gap-3">{p.photo?<img src={p.photo} alt={p.name} width={72} height={72} className="h-[72px] w-[72px] rounded-full object-cover"/>:<div className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-sand text-xl font-semibold text-night-sky">{p.name.split(" ").map(s=>s[0]).slice(0,2).join("")}</div>}<div className="text-sm text-night-sky/75">{p.birthDate&&<p>Birthday recorded: {p.birthDate}</p>}<p>Added {new Date(p.created_at).toLocaleDateString()}</p></div></div>
   <ul className="mt-4 space-y-1 text-sm text-night-sky/80">{historyLabels(p.history).map(label=><li key={label}>• {label}</li>)}</ul>
   {!p.history.complete&&<p className="mt-2 text-sm text-coral">History could not be fully checked. Refresh before merging.</p>}
   {p.id===recommendation?.id&&<p className="mt-3 text-sm font-medium text-night-sky">{recommendation.reason}</p>}
   <Link href={"/people/"+p.id} className="mt-3 inline-block text-sm underline">Inspect record</Link>
  </div>)}</div>
  <div className="mt-5 rounded-xl bg-white p-5"><h3 className="font-semibold text-night-sky">What will happen</h3><ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-night-sky/80"><li>Keep record {primary.id.slice(-6)} as the one person in your tree.</li><li>Move the connected account and all distinct relationships, memories, photos, milestones, documents and other associations to it.</li><li>Keep the primary record’s existing facts, fill missing fields, and preserve conflicting original values and the other record in a recovery archive. Current shared account details still take precedence.</li><li>Archive record {duplicate.id.slice(-6)} so the duplicate no longer appears in your tree. Nothing is permanently deleted.</li></ul>
   <label className="mt-5 flex items-start gap-3 text-sm"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-night-sky"/><span>I confirm that these two records represent the same person.</span></label>
   {error&&<p role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
   <button type="button" disabled={!confirmed||busy||records.some(r=>!r.history.complete)} onClick={merge} className="mt-4 min-h-11 rounded-full bg-sky px-6 py-3 font-semibold text-night-sky disabled:opacity-40">{busy?"Merging…":"Merge profiles"}</button>
  </div>
 </div>;
}
