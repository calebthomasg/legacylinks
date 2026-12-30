"use client";
import Link from "next/link";
import {useMemo,useState} from "react";
import {createClient} from "@/utils/supabase/client";
import {useChatActivity} from "@/components/chat/useChatActivity";
import {journalStats,type JournalDay,type Trophy} from "@/lib/home/dashboard";
import {HomeIcon,type HomeIconName} from "./HomeIcons";
export function Avatar({name,url,size="h-10 w-10"}:{name:string;url?:string|null;size?:string}){
 return <span className={`grid ${size} shrink-0 place-items-center overflow-hidden rounded-full bg-teal/15 text-sm font-bold text-forest`}>{url?<img src={url} alt="" className="h-full w-full object-cover"/>:name.split(" ").filter(Boolean).slice(0,2).map(x=>x[0]).join("").toUpperCase()}</span>;
}
export type RecentChat={id:string;name:string;url:string|null;members:string[]};
export function Friends({people}:{people:RecentChat[]}){
 const supabase=useMemo(()=>createClient(),[]);const {online}=useChatActivity(supabase,null);
 const ready=people.filter(p=>p.members.some(id=>online.has(id))).length;
 return <section className="home-card"><div className="home-card-heading"><h2>Family Chat</h2><span className="text-sm font-semibold text-forest">{ready} online</span></div>
 {people.length===0?<p className="home-muted">Your most recent conversations will appear here.</p>:<div className="space-y-3">{people.slice(0,5).map(p=>{const isOnline=p.members.some(id=>online.has(id));return <Link key={p.id} href={`/family-chat?thread=${encodeURIComponent(p.id)}`} className="flex min-h-12 items-center gap-3 rounded-lg hover:bg-sand/60"><span className="relative"><Avatar name={p.name} url={p.url} size="h-12 w-12"/>{isOnline&&<span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-teal"/>}</span><span className="min-w-0 flex-1"><span className="block truncate text-base font-bold">{p.name}</span><span className={`text-xs ${isOnline?"text-forest":"text-night-sky/70"}`}>{isOnline?"Online":"Offline or status hidden"}</span></span><HomeIcon name="chevron"/></Link>})}</div>}
 <Link href="/family-chat" className="home-link mt-5"><HomeIcon name="chat"/> Open family chat <HomeIcon name="chevron" className="h-4 w-4"/></Link></section>;
}
const badgeArt:Record<string,string>={"first-connection":"connection","first-find":"find","five-finds":"explorer"};
function Badge({t}:{t:Trophy}){const art=badgeArt[t.key];const name:HomeIconName=t.icon==="journal"?"journal":t.icon==="photos"?"photo":t.icon==="trail"?"trail":"badge";return <div title={t.description} className={`min-w-0 text-center ${t.earned?"":"opacity-50 grayscale"}`}>{art?<img src={`/images/dashboard/badge-${art}.png`} alt="" className="aspect-square object-contain"/>:<span className="mx-auto grid aspect-square w-full max-w-[80px] place-items-center" style={{background:t.icon==="journal"?"#4daaf5":"#14b8a6",clipPath:"polygon(50% 0,95% 23%,95% 77%,50% 100%,5% 77%,5% 23%)"}}><HomeIcon name={name} className="h-9 w-9 text-night-sky"/></span>}<span className="mt-1 block text-xs font-semibold leading-tight">{t.title}</span>{!t.earned&&<span className="block text-xs">{Math.min(t.current,t.target)}/{t.target}</span>}</div>}
export function TrophyCase({items,href}:{items:Trophy[];href:string}){
 const earned=items.filter(x=>x.earned).sort((a,b)=>(b.earnedAt??"").localeCompare(a.earnedAt??""));
 return <section className="home-card"><div className="home-card-heading"><h2>Trophy Case</h2></div><p className="mb-5 text-sm"><strong className="text-lg">{earned.length}</strong> total badges</p>
 {earned.length?<div className="home-trophy-grid">{earned.slice(0,6).map(t=><Badge key={t.key} t={t}/>)}</div>:<p className="home-muted">Your earned badges will appear here.</p>}
 <Link href={href} className="home-link mt-6"><HomeIcon name="badge"/> Open trophy case <HomeIcon name="chevron" className="h-4 w-4"/></Link></section>;
}
export function FullTrophyCase({items}:{items:Trophy[]}){
 const [tab,setTab]=useState<"badges"|"challenges">("badges");
 const available=tab==="badges"?items.filter(t=>!t.challenge||t.earned):items.filter(t=>t.challenge&&!t.earned);
 return <section id="trophies" className="home-card scroll-mt-24"><div className="home-card-heading"><h2>Trophy Case</h2><span className="text-sm">{items.filter(t=>t.earned).length} earned</span></div><div className="mb-5 flex gap-2" aria-label="Trophy case tabs">{(["badges","challenges"] as const).map(t=><button key={t} onClick={()=>setTab(t)} aria-pressed={tab===t} className={`rounded-lg px-4 py-2 font-semibold ${tab===t?"bg-sunshine text-night-sky":"border border-night-sky/15"}`}>{t==="badges"?"My badges":"Challenges"}</button>)}</div>{available.length?<div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{available.map(t=><div key={t.key} className="rounded-xl border border-night-sky/10 p-4"><Badge t={t}/><p className="mt-2 text-center text-xs text-night-sky/70">{t.description}</p></div>)}</div>:<p className="home-muted">No active challenges at the moment. Check back for monthly and special badges.</p>}</section>;
}
export function JournalStreak({entries,today,available}:{entries:JournalDay[];today:string;available:boolean}){
 const [weeks,setWeeks]=useState(0);const end=new Date(Date.parse(today+"T12:00:00Z")-weeks*7*86400000).toISOString().slice(0,10);const stats=journalStats(entries,end);const current=journalStats(entries,today);const maximum=Math.max(1,...stats.week.map(d=>d.count));
 return <section className="home-card"><div className="home-card-heading"><h2>Journal Streak</h2><span className="flex items-center gap-1 text-xs"><button aria-label="Previous week" className="px-1.5 py-2" onClick={()=>setWeeks(n=>n+1)}>‹</button>{weeks===0?"Last 7 days":`${stats.week[0].date.slice(5)} – ${end.slice(5)}`}<button aria-label="Next week" disabled={weeks===0} className="px-1.5 py-2 disabled:opacity-30" onClick={()=>setWeeks(n=>Math.max(0,n-1))}>›</button></span></div><p className="mb-5 text-sm"><strong className="text-xl">{available?current.streak:"—"}</strong> day streak</p><div className="home-chart" aria-label="Journal entries by day">{stats.week.map(d=><div key={d.date} className="home-chart-col" title={`${d.date}: ${d.count} entries`} aria-label={`${d.date}: ${d.count} entries`}><div className="home-chart-bar-box"><div className="home-chart-bar" style={{height:`${Math.max(2,d.count/maximum*100)}%`}}/></div><span className="text-xs font-semibold">{d.label}</span></div>)}</div><p className="home-muted mt-4">{stats.weekDays} of 7 days journaled</p><Link href="/journal" className="home-link mt-3"><HomeIcon name="journal"/> Open journal <HomeIcon name="chevron" className="h-4 w-4"/></Link></section>
}
