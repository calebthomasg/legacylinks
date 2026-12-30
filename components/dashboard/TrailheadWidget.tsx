"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {journalStats,nearbyUnvisited,type JournalDay} from "@/lib/home/dashboard";
import {HomeIcon} from "./HomeIcons";
export type HuntFind={find_id:string;cache_id:string;title:string;found_at:string};
export type HuntCandidate={cache_id:string;title:string;search_latitude:number;search_longitude:number;difficulty:number;terrain:number;average_rating:number|null;unique_find_count:number;search_radius_meters:number};
type Location={latitude:number;longitude:number};
type Suggestion=HuntCandidate&{distance?:number};
function initialSuggestion(caches:HuntCandidate[],finds:HuntFind[],today:string):{hunt:Suggestion|null;basis:"last"|"available"} {
 const seen=new Set(finds.map(f=>f.cache_id));
 const last=caches.find(c=>c.cache_id===finds[0]?.cache_id);
 if(last){
  const nearby=nearbyUnvisited(caches,[...seen],{latitude:last.search_latitude,longitude:last.search_longitude});
  if(nearby.length)return {hunt:nearby[Number(today.replaceAll("-",""))%nearby.length],basis:"last"};
 }
 const eligible=caches.filter(c=>!seen.has(c.cache_id));
 return {hunt:eligible.length?eligible[Number(today.replaceAll("-",""))%eligible.length]:null,basis:"available"};
}
export default function TrailheadWidget({finds,caches,today,available}:{finds:HuntFind[];caches:HuntCandidate[];today:string;available:boolean}){
 const stats=journalStats(finds.map(f=>({id:f.find_id,title:f.title,entry_date:f.found_at.slice(0,10),created_at:f.found_at} satisfies JournalDay)),today);
 const initial=initialSuggestion(caches,finds,today);
 const [suggestion,setSuggestion]=useState<Suggestion|null>(initial.hunt);
 const [basis,setBasis]=useState<"last"|"available"|"current">(initial.basis);
 const [status,setStatus]=useState("");const [loc,setLoc]=useState<Location|null>(null);
 function pick(location:Location){
  const eligible=nearbyUnvisited(caches,finds.map(f=>f.cache_id),location);
  setSuggestion(previous=>{const pool=eligible.length>1?eligible.filter(c=>c.cache_id!==previous?.cache_id):eligible;return pool.length?pool[Math.floor(Math.random()*pool.length)]:null;});
  setBasis("current");setStatus(eligible.length?"":"No unvisited treasure within 20 miles of your location.");
 }
 function suggest(){if(loc){pick(loc);return;}if(!navigator.geolocation){setStatus("Location is not available on this device.");return;}setStatus("Finding nearby adventures…");navigator.geolocation.getCurrentPosition(p=>{const l={latitude:p.coords.latitude,longitude:p.coords.longitude};setLoc(l);pick(l);},()=>setStatus("Enable location to check for hunts within 20 miles."),{timeout:10000,maximumAge:60000});}
 useEffect(()=>{
  if(!available||!navigator.geolocation||!navigator.permissions)return;
  let cancelled=false;
  // Only look up location automatically when the user has already granted permission.
  // No automatic permission prompt or location persistence.
  navigator.permissions.query({name:"geolocation"}).then(permission=>{
   if(cancelled||permission.state!=="granted")return;
   navigator.geolocation.getCurrentPosition(p=>{
    if(cancelled)return;
    const location={latitude:p.coords.latitude,longitude:p.coords.longitude};
    const eligible=nearbyUnvisited(caches,finds.map(f=>f.cache_id),location);
    setLoc(location);setBasis("current");setSuggestion(eligible.length?eligible[Math.floor(Math.random()*eligible.length)]:null);
    setStatus(eligible.length?"":"No unvisited treasure within 20 miles of your location.");
   },()=>{}, {timeout:10000,maximumAge:60000});
  }).catch(()=>{});
  return ()=>{cancelled=true};
 },[available,caches,finds]);
 return <section className="home-card"><div className="home-card-heading"><h2>Trailhead</h2><span className="text-xs text-night-sky/65">Last 7 days</span></div><p className="text-sm"><strong className="text-xl">{available?stats.streak:"—"}</strong> day streak</p><div className="home-chart mt-3">{stats.week.map(d=><div key={d.date} className="home-chart-col" title={`${d.count} finds on ${d.date}`}><div className="home-chart-bar-box"><span className="home-chart-bar" style={{height:`${Math.max(2,d.count/Math.max(1,...stats.week.map(x=>x.count))*100)}%`}}/></div><span className="text-xs">{d.label}</span></div>)}</div>
 <div className="mt-5 border-t border-night-sky/10 pt-4"><h3 className="text-sm font-bold">Recent hunts</h3>{finds.length?<ul className="mt-2 space-y-2">{finds.slice(0,3).map(f=><li key={f.find_id}><Link href={`/trailhead?find=${f.find_id}`} className="flex justify-between gap-2 text-sm hover:underline"><span>{f.title}</span><span className="shrink-0 text-xs text-night-sky/60">{f.found_at.slice(5,10)}</span></Link></li>)}</ul>:<p className="home-muted mt-2">Your treasure finds will appear here.</p>}</div>
 <div className="mt-5 border-t border-night-sky/10 pt-4"><h3 className="text-sm font-bold">Your next adventure</h3>{suggestion?<Link href={`/trailhead?cache=${suggestion.cache_id}`} className="mt-3 block rounded-lg bg-sand/60 p-3 hover:bg-sand"><div className="flex items-center justify-between gap-2"><span className="font-bold">{suggestion.title}</span><HomeIcon name="chevron" className="h-4 w-4 shrink-0"/></div><p className="home-muted mt-1">{suggestion.distance!==undefined?`${suggestion.distance.toFixed(1)} mi ${basis==="last"?"from your last find":"away"} · `:""}{suggestion.average_rating==null?"Not yet rated":`★ ${suggestion.average_rating.toFixed(1)}`}</p><p className="home-muted">Difficulty {suggestion.difficulty}/5 · Terrain {suggestion.terrain}/5</p><p className="home-muted">{suggestion.unique_find_count} finds · {Math.round(suggestion.search_radius_meters*3.28084)} ft search radius</p>{basis==="available"&&<p className="mt-2 text-xs text-night-sky/65">Unvisited hunt · location not checked</p>}</Link>:<p className="home-muted mt-2">{basis==="current"?"No nearby unvisited hunts.":available?"No unvisited hunts available yet.":"Hunts are temporarily unavailable."}</p>}<button type="button" onClick={suggest} disabled={!available||!caches.length} className="home-link mt-2">{basis==="current"?"Suggest another":"Find within 20 miles"} <HomeIcon name="chevron" className="h-4 w-4"/></button>{status&&<p className="home-muted mt-2" role="status">{status}</p>}</div>
 <Link href="/trailhead" className="home-link mt-5"><HomeIcon name="trail"/> Open Trailhead <HomeIcon name="chevron" className="h-4 w-4"/></Link></section>
}
