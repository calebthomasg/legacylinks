"use client";
import {createContext,useContext,useEffect,useRef,useState} from "react";
import Image from "next/image";
import Link from "next/link";
import {createClient} from "@/utils/supabase/client";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import css from "./Center.module.css";

const sections:Record<string,string>={home:"Home",trailhead:"Trailhead","family-chat":"Family Chat",gallery:"Memories",tree:"Family Tree",system:"System"};
const kinds:Record<string,[string,string,string]>={
 reaction:["♥","reacted to your post","Post reactions"],comment:["“","commented on your post","Post comments"],
 find:["⚑","found your treasure box","Treasure finds"],rating:["★","rated your treasure box","Ratings"],review:["“","left a comment on your treasure box","Treasure comments"],
 message:["…","sent you a message","New messages"],call:["☎","started a call","Incoming calls"],message_reaction:["♥","reacted to your message","Chat reactions"],
 photo_like:["♥","liked your photo","Photo likes"],photo_comment:["“","commented on your photo","Photo comments"],photo_reply:["↩","replied to your comment","Photo replies"],comment_like:["♥","liked your comment","Comment likes"],
 face_tag:["@","tagged you in a photo","Photo tags"],memory_tag:["@","tagged you in a memory","Memory tags"],
 request:["+","sent a family connection request","Family requests"],accepted:["✓","accepted your family connection request","Accepted requests"],system:["i","shared an update","System updates"]
};
type Item={id:number;area:string;kind:string;subject:string;actors:string[];happened:string;opened:boolean};
type Person={name:string;photo?:string};
export type Inbox={items:Item[];muted:string[];watermark:number;fresh:number};
const signal="legacy:inbox";
const size=20;
function destination(n:Item){
 const id=encodeURIComponent(n.subject);
 switch(n.area){
 case "home":return "/dashboard?post="+id+"#post-"+id;
 case "family-chat":return "/family-chat?thread="+id;
 case "trailhead":return "/trailhead?cache="+id;
 case "gallery":return ["face_tag","memory_tag"].includes(n.kind)?"/gallery":"/gallery?image="+id;
 case "tree":return "/family";
 default:return "/dashboard";
 }
}
function group(date:string,full:boolean){
 const now=new Date(),then=new Date(date);
 const days=Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(then.getFullYear(),then.getMonth(),then.getDate()))/86400000);
 return full?days<1?"Today":days===1?"Yesterday":days<7?"Past week":"Earlier":days<1?"New":"Earlier";
}
function age(date:string){
 const mins=Math.floor((Date.now()-Date.parse(date))/60000);
 return mins<1?"Now":mins<60?mins+"m":mins<1440?Math.floor(mins/60)+"h":mins<10080?Math.floor(mins/1440)+"d":new Date(date).toLocaleDateString();
}
async function peopleFor(items:Item[]){
 const client=createClient(),ids=[...new Set(items.flatMap(i=>i.actors.slice(0,2)))];
 const people:Record<string,Person>={};
 if(!ids.length)return people;
 const [names,pics]=await Promise.all([client.rpc("read_chat_names",{user_ids:ids}),client.rpc("read_chat_profile_photos",{user_ids:ids})]);
 for(const p of names.data??[])people[p.id]={name:[p.first_name,p.last_name].filter(Boolean).join(" ")||"Someone"};
 const photos=(pics.data??[]) as {user_id:string;photo_path:string}[];
 const urls=await signStoragePaths(client,"person-photos",photos.map(p=>p.photo_path),1800);
 for(const p of photos)if(people[p.user_id])people[p.user_id].photo=urls.get(p.photo_path)??undefined;
 return people;
}

export function Bell({count,open,toggle}:{count:number;open:boolean;toggle:()=>void}){
 return <button type="button" data-inbox-bell className={css.bell} aria-label={count?"Notifications, "+count+" new":"Notifications"} aria-expanded={open} onClick={toggle}>
 <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 3 1 5 2 6v1H3v-1c1-1 2-3 2-6ZM10 20a2.4 2.4 0 0 0 4 0M12 2v1"/></svg>
 {count>0&&<span>{count>99?"99+":count}</span>}</button>;
}
const examples=["reaction","comment","find","rating","face_tag","message","call","accepted","photo_like","request","review","memory_tag"];
const demoNames=["Avery","Sam","Robin","Jamie","Charlie"];
export const DemoContext=createContext<{example:Inbox|null;setExample:React.Dispatch<React.SetStateAction<Inbox|null>>}>({example:null,setExample:()=>{}});
export function sample():Inbox{
 const items=examples.map((kind,i)=>({id:12-i,kind,area:["home","home","trailhead","trailhead","gallery","family-chat","family-chat","tree","gallery","tree","trailhead","gallery"][i],actors:i?[demoNames[i%5]]:demoNames.slice(0,4),subject:String(i),opened:i>5,happened:new Date(Date.now()-[3,12,38,65,150,350,1470,1900,3200,4100,11600,14300][i]*60000).toISOString()}));
 return {items,muted:[],watermark:12,fresh:6};
}

export default function Center({full=false,close,demo=false}:{full?:boolean;close?:()=>void;demo?:boolean}){
 const root=useRef<HTMLDivElement>(null);
 const [box,setBox]=useState<Inbox|null>(null),[people,setPeople]=useState<Record<string,Person>>({});
 const [area,setArea]=useState(""),[unread,setUnread]=useState(false),[limit,setLimit]=useState(size);
 const [menu,setMenu]=useState<number|null>(null),[settings,setSettings]=useState(false),[error,setError]=useState("");
 const [version,reload]=useState(0),[busy,setBusy]=useState(false);
 const {example,setExample}=useContext(DemoContext);
 const [nowReady,setReady]=useState(false);
 useEffect(()=>{
   const node=root.current;
   if(close)node?.focus();
   function outside(e:PointerEvent){if(e.target instanceof Element&&!node?.contains(e.target)&&!e.target.closest("[data-inbox-bell]"))close?.();}
   document.addEventListener("pointerdown",outside);
   return ()=>document.removeEventListener("pointerdown",outside);
 },[close]);
 useEffect(()=>{
   let current=true;
   async function load(){
    if(demo){if(!example)setExample(sample());setReady(true);return;}
    const client=createClient();
    const {data,error}=await client.rpc("notification_center",{command:"list",filter_area:area||null,only_unread:unread,page_size:Math.min(limit+1,51)});
    if(!current)return;
    if(error)throw error;
    const inbox=data as Inbox;
    while(inbox.items.length<=limit && inbox.items.length%51===0 && inbox.items.length){
      const next=await client.rpc("notification_center",{command:"list",filter_area:area||null,only_unread:unread,before_id:inbox.items[inbox.items.length-1].id,page_size:51});
      if(!current)return;
      if(next.error)throw next.error;
      inbox.items.push(...next.data.items);
      if(next.data.items.length<51)break;
    }
    setBox(inbox);setReady(true);setError("");
    if(inbox.fresh && !document.hidden && !area && !unread){
      const result=await client.rpc("notification_center",{command:"seen",item_id:inbox.watermark});
      if(!result.error&&current)window.dispatchEvent(new Event(signal));
    }
    const names=await peopleFor(inbox.items);
    if(current)setPeople(names);
   }
   function refresh(){if(!document.hidden)void load().catch(()=>{if(current)setError("Couldn’t load notifications. Please try again.");});}
   refresh();
   document.addEventListener("visibilitychange",refresh);
   if(full)window.addEventListener(signal,refresh);
   const timer=setInterval(refresh,30000);
   return ()=>{current=false;window.removeEventListener(signal,refresh);clearInterval(timer);document.removeEventListener("visibilitychange",refresh);};
 },[area,unread,limit,version,demo,example,setExample,full]);
 const data=demo?example:box;
 const list=(data?.items??[]).filter(n=>(!area||area===n.area)&&(!unread||!n.opened));
 async function act(command:string,id?:number,key?:string){
   setMenu(null);
   if(demo){
    setExample(old=>old&&({...old,muted:command==="mute"||command==="mute_item"?[...old.muted,key!]:command==="unmute"?old.muted.filter(k=>k!==key):old.muted,
      items:old.items.filter(n=>command!=="delete"||n.id!==id).map(n=>command==="read_all"||((command==="read"||command==="unread")&&n.id===id)?{...n,opened:command!=="unread"}:n)}));
    return;
   }
   setBusy(true);
   try{
    const {error}=await createClient().rpc("notification_center",{command,item_id:id??null,scope_key:key??null});
    if(error)throw error;
    window.dispatchEvent(new Event(signal));reload(v=>v+1);
   }catch{setError("Couldn’t save this change. Please try again.");}
   finally{setBusy(false);}
 }
 const allHref=demo?"/notifications?demo=1":"/notifications";
 const filtered=list.slice(0,limit);
 return <div className={full?css.full:css.panel} ref={root} tabIndex={-1} aria-label="Notifications" role={full?"region":"dialog"} onKeyDown={e=>{if(e.key==="Escape"){if(menu!==null)setMenu(null);else if(settings)setSettings(false);else close?.();}}}>
 <header className={css.head}>
 <div className={css.line}><h1>{settings?"Notification settings":"Notifications"}</h1>
 {settings?<button onClick={()=>setSettings(false)}>Done</button>:<button aria-label="Notification options" aria-expanded={menu===0} onClick={()=>setMenu(menu===0?null:0)}>•••</button>}</div>
 {menu===0&&<div className={css.actions}><button disabled={busy||!data} onClick={()=>act("read_all",data?.watermark)}>Mark all as read</button><button onClick={()=>{setMenu(null);setSettings(true);}}>Notification settings</button>{!full&&<Link href={allHref} onClick={close}>Open notifications</Link>}</div>}
 {demo&&<p className={css.note}>Preview · Sample activity only. Changes reset on reload.</p>}
 {!settings&&<div className={css.tabs}>{["All","Unread"].map((t,i)=><button key={t} aria-pressed={unread===!!i} onClick={()=>{setUnread(!!i);setLimit(size);setMenu(null);}}>{t}</button>)}
 {full?<select aria-label="Filter by section" value={area} onChange={e=>{setArea(e.target.value);setMenu(null);setLimit(size);}}><option value="">All sections</option>{Object.entries(sections).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:<Link href={allHref} onClick={close}>See all</Link>}</div>}
 </header>
 {error&&<p role="alert" className={css.note}>{error} <button onClick={()=>reload(v=>v+1)}>Retry</button></p>}
 {!nowReady&&!error&&<p role="status" className={css.note}>Loading notifications…</p>}
 {data&&(settings?<div className={css.prefs}>
 <p>Choose what appears here. Family Chat keeps its own unread count.</p>
 {Object.entries(kinds).map(([k,v])=><label key={k}>{v[2]}<input type="checkbox" checked={!data.muted.includes(k)} disabled={busy} onChange={e=>act(e.target.checked?"unmute":"mute",undefined,k)}/></label>)}
 {data.muted.filter(k=>k.includes(":")).map((k,i)=><button key={k} onClick={()=>act("unmute",undefined,k)}>Resume {sections[k.split(":")[0]]} notifications for muted item {i+1}</button>)}
 </div>:<>
 {!filtered.length&&<p className={css.note}>{unread?"You’re all caught up.":"No notifications here yet."}</p>}
 {filtered.map((n,i)=>{
 const [symbol,action]=kinds[n.kind]??kinds.system;
 const names=n.actors.slice(0,2).map(id=>demo?id:people[id]?.name||"Someone");
 const who=names.join(n.actors.length>2?", ":" and ")+(n.actors.length>2?" and "+(n.actors.length-2)+(n.actors.length===3?" other":" others"):"");
 const photo=people[n.actors[0]]?.photo;
 const key=n.area+":"+n.subject;
 const muted=data.muted.includes(key);
 return <div key={n.id}>
 {(!i||group(n.happened,full)!==group(filtered[i-1].happened,full))&&<h2>{group(n.happened,full)}</h2>}
 <div className={css.row} data-read={n.opened}>
 <Link href={demo?allHref:destination(n)} prefetch={false} onClick={e=>{if(demo)e.preventDefault();if(!n.opened)void act("read",n.id);if(!demo)close?.();}}>
 <span className={css.avatar} aria-hidden="true">{photo?<Image width={48} height={48} unoptimized src={photo} alt=""/>:who.charAt(0)}<b data-area={n.area}>{symbol}</b></span>
 <span><strong>{who}</strong> {action}.<small>{sections[n.area]} · <time dateTime={n.happened} title={new Date(n.happened).toLocaleString()}>{age(n.happened)}</time></small></span>
 </Link>
 <button className={css.more} aria-label={"Options for "+who+" "+action} aria-expanded={menu===n.id} onClick={()=>setMenu(menu===n.id?null:n.id)}>•••</button>
 <button disabled={busy} className={css.dot} title={n.opened?"Mark as unread":"Mark as read"} aria-label={n.opened?"Mark as unread":"Mark as read"} onClick={()=>act(n.opened?"unread":"read",n.id)}/>
 </div>
 {menu===n.id&&<div className={css.actions}>
 <button onClick={()=>act(n.opened?"unread":"read",n.id)}>{n.opened?"Mark as unread":"Mark as read"}</button>
 <button onClick={()=>act("delete",n.id)}>Delete notification</button>
 <button onClick={()=>act(muted?"unmute":"mute_item",n.id,key)}>{muted?"Resume":"Mute"} notifications for this {n.area==="home"?"post":n.area==="family-chat"?"conversation":n.area==="trailhead"?"treasure box":"item"}</button>
 <button onClick={()=>{setMenu(null);setSettings(true);}}>Manage notification types</button></div>}
 </div>;})}
 {list.length>limit&&<button className={css.older} onClick={()=>setLimit(v=>v+size)}>See previous notifications</button>}
 </>)}
 </div>;
}
