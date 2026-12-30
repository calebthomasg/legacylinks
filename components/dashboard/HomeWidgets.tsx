"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
import {createClient} from "@/utils/supabase/client";
import {useChatActivity} from "@/components/chat/useChatActivity";
import type {Trophy} from "@/lib/home/dashboard";
export function Avatar({name,url,size="h-10 w-10"}:{name:string;url?:string|null;size?:string}){
 return <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-full bg-teal/15 text-sm font-extrabold text-forest`}>{url?<img src={url} alt="" className="h-full w-full object-cover"/>:name.split(" ").slice(0,2).map(x=>x[0]).join("").toUpperCase()}</span>;
}
export function Friends({people}:{people:{id:string;name:string;url:string|null}[]}){
 const supabase=useMemo(()=>createClient(),[]);const {online}=useChatActivity(supabase,null);
 const sorted=[...people].sort((a,b)=>Number(online.has(b.id))-Number(online.has(a.id))||a.name.localeCompare(b.name));
 return <section className="home-card"><div className="home-card-heading"><h2>Family &amp; friends</h2><span className="text-xs font-bold text-forest">{people.filter(p=>online.has(p.id)).length} online</span></div>
 {sorted.length===0?<p className="home-muted">Connect with family members to see them here.</p>:<div className="space-y-3">{sorted.slice(0,5).map(p=><Link key={p.id} href="/family-chat" className="flex items-center gap-2 rounded-lg hover:bg-sand/60"><span className="relative"><Avatar name={p.name} url={p.url}/>{online.has(p.id)&&<span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-leaf"/>}</span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-extrabold">{p.name}</span><span className="text-xs text-night-sky/60">{online.has(p.id)?"Online":"Offline or status hidden"}</span></span><span aria-label="Open Family Chat" className="text-forest">↗</span></Link>)}</div>}
 <Link href={sorted.length?"/family-chat":"/family/connect"} className="home-link mt-4 block">{sorted.length?"Open Family Chat →":"Find family →"}</Link></section>;
}
function trophyIcon(icon:Trophy["icon"]){return {journal:"📖",photos:"📷",trail:"🧭",family:"✦"}[icon];}
export function TrophyCase({items}:{items:Trophy[]}){
 const [open,setOpen]=useState(false);const earned=items.filter(x=>x.earned);
 return <section className="home-card"><div className="home-card-heading"><h2>Trophy case</h2><span className="text-xs font-bold text-forest">{earned.length}/{items.length} earned</span></div>
 <div className="grid grid-cols-3 gap-2">{(open?items:[...earned,...items.filter(x=>!x.earned)].slice(0,3)).map(t=><div key={t.key} title={t.description} className={`flex min-w-0 flex-col items-center rounded-xl border p-2 text-center ${t.earned?"border-sunshine/50 bg-sunshine/10":"border-night-sky/10 bg-night-sky/5"}`}><span aria-hidden className={`grid h-10 w-10 place-items-center rounded-full text-xl ${t.earned?"bg-sunshine/25":"grayscale opacity-45"}`}>{trophyIcon(t.icon)}</span><span className="mt-1 text-xs font-extrabold leading-4">{t.title}</span><span className="mt-1 text-[10px] font-semibold text-night-sky/60">{t.earned?"Earned":`${Math.min(t.current,t.target)}/${t.target}`}</span></div>)}</div>
 <button className="home-link mt-3" onClick={()=>setOpen(!open)} aria-expanded={open}>{open?"Show less":"View trophy case →"}</button>{open&&<ul className="mt-3 space-y-1 text-xs text-night-sky/70">{items.map(t=><li key={t.key}>{t.earned?"✓":"○"} {t.title} — {t.description}</li>)}</ul>}</section>;
}
