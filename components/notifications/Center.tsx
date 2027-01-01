"use client";
import {useCallback,useLayoutEffect,createContext,useContext,useEffect,useRef,useState} from "react";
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
const demoPhotos:Record<string,string>={Avery:"f-1980",Sam:"m-1980",Robin:"f-1950",Jamie:"m-1950"};
const paths:Record<string,string>={
 "♥":"M12 21C10 19 2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 6-8 11-10 13Z",
 "★":"M12 1.5l3.2 6.7 7.3 1-5.3 5.2 1.3 7.3L12 18.3l-6.5 3.4 1.3-7.3-5.3-5.2 7.3-1Z",
 "“":"M3 4h18v13H10l-5 4v-4H3Z M7 9h10M7 13h6",
 "…":"M3 4h18v13H10l-5 4v-4H3Z M8 10h.1M12 10h.1M16 10h.1",
 "⚑":"M5 22V3c6-4 9 4 15 0v11c-6 4-9-4-15 0",
 "☎":"M4 3h5l2 5-3 2q2 4 6 6l2-3 5 2v5q-1 3-7 0Q4 16 3 6Z",
 "↩":"M10 4 2 11l8 7v-4q7 0 12 6-1-12-12-12Z",
 "@":"M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 8v6c0 5 6 2 6-2A10 10 0 1 0 16 21",
 "+":"M12 3v18M3 12h18","✓":"M3 12l6 6L21 6","i":"M12 5h.01M12 10v9",
 read:"M3 12l6 6L21 6",delete:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7",
 mute:"M3 3l18 18M7 7q-1 1-1 5l-3 5h14M10 20q2 2 4 0M10 4q8-2 8 8M12 2v2",
 manage:"M3 6h5m4 0h9M3 18h10m4 0h4M8 3v6m9 6v6M3 12h9m4 0h5M12 9v6"
};
function Icon({name}:{name:string}){
 const filled=name==="♥"||name==="★";
 return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill={filled?"currentColor":"none"} stroke={filled?"none":"currentColor"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}
function Portrait({url,initial}:{url?:string;initial:string}){
 const [failed,setFailed]=useState("");
 return url&&failed!==url?<Image width={48} height={48} unoptimized src={url} alt="" onError={()=>setFailed(url)}/>:<span className={css.initial}>{initial}</span>;
}
function Options({children,dismiss}:{children:React.ReactNode;dismiss:()=>void}){
 const pop=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
   const el=pop.current!;
   const trigger=el.parentElement!.querySelector<HTMLButtonElement>('button[aria-expanded="true"]')!;
   if(!trigger)return;
   el.showPopover?.();
   const place=()=>{
     const r=trigger.getBoundingClientRect(),w=document.documentElement.clientWidth;
     const right=Math.min(w-10,Math.max(el.offsetWidth+10,r.right+42));
     const above=r.bottom+el.offsetHeight+12>innerHeight&&r.top>innerHeight-r.bottom;
     el.style.left=right-el.offsetWidth+"px";
     el.style.top=Math.max(8,above?r.top-el.offsetHeight-9:r.bottom+9)+"px";
     el.style.setProperty("--pointer",r.left+r.width/2-right+el.offsetWidth+"px");
     el.dataset.above=String(above);
   };
   place();
   el.querySelector("button")?.focus({preventScroll:true});
   function away(e:Event){if(e.target instanceof Node&&!el.contains(e.target)&&!trigger.contains(e.target))dismiss();}
   function escape(e:KeyboardEvent){if(e.key==="Escape"){e.preventDefault();e.stopPropagation();dismiss();trigger.focus({preventScroll:true});}}
   document.addEventListener("pointerdown",away,true);
   document.addEventListener("keydown",escape,true);
   document.addEventListener("scroll",away,true);
   window.addEventListener("resize",place);
   return ()=>{el.hidePopover?.();document.removeEventListener("pointerdown",away,true);document.removeEventListener("keydown",escape,true);document.removeEventListener("scroll",away,true);window.removeEventListener("resize",place);};
 },[dismiss]);
 return <div ref={pop} popover="manual" className={css.actions}><div>{children}</div></div>;
}
async function peopleFor(items:Item[]){
 const client=createClient(),ids=[...new Set(items.flatMap(i=>i.actors.slice(0,2)))];
 const people:Record<string,Person>={};
 if(!ids.length)return people;
 const {data,error}=await client.rpc("notification_people",{ids});
 if(error)throw error;
 const rows=(data??[]) as {id:string;first_name:string|null;last_name:string|null;photo_path:string|null}[];
 const urls=await signStoragePaths(client,"person-photos",rows.flatMap(p=>p.photo_path?[p.photo_path]:[]),1800);
 for(const p of rows)people[p.id]={name:[p.first_name,p.last_name].filter(Boolean).join(" ")||"Someone",photo:p.photo_path?urls.get(p.photo_path):undefined};
 return people;
}
export function Bell({count,open,toggle}:{count:number;open:boolean;toggle:()=>void}){
 return <button type="button" data-inbox-bell className={css.bell} aria-label={count?"Notifications, "+count+" new":"Notifications"} aria-expanded={open} onClick={toggle}>
 <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 10a7 7 0 0 1 14 0c0 3 1 5 2 6v1H3v-1c1-1 2-3 2-6ZM10 20a2.4 2.4 0 0 0 4 0M12 2v1"/></svg>
 {count>0&&<span><span className={css.number}>{count>99?"99+":count}</span></span>}</button>;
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
 const dismiss=useCallback(()=>setMenu(null),[]);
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
      items:old.items.filter(n=>command!=="delete"||n.id!==id).map(n=>command==="read_all"||(command==="read"&&n.id===id)?{...n,opened:true}:n)}));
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
 {menu===0&&<Options dismiss={dismiss}><button disabled={busy||!data} onClick={()=>act("read_all",data?.watermark)}><Icon name="read"/>Mark all as read</button><button onClick={()=>{setMenu(null);setSettings(true);}}><Icon name="manage"/>Notification settings</button>{!full&&<Link href={allHref} onClick={close}>Open notifications</Link>}</Options>}
 {demo&&<p className={css.note}>Preview · Sample activity only. Changes reset on reload.</p>}
 {!settings&&<div className={css.tabs}>{["All","Unread"].map((t,i)=><button key={t} aria-pressed={unread===!!i} onClick={()=>{setUnread(!!i);setLimit(size);setMenu(null);}}>{t}</button>)}
 {full?<select data-field-variant="unstyled" aria-label="Filter by section" value={area} onChange={e=>{setArea(e.target.value);setMenu(null);setLimit(size);}}><option value="">All sections</option>{Object.entries(sections).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>:<Link href={allHref} onClick={close}>See all</Link>}</div>}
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
 const portrait=demoPhotos[n.actors[0]];
 const photo=demo?(portrait?"/images/tree-headshots/"+portrait+".webp":undefined):people[n.actors[0]]?.photo;
 const key=n.area+":"+n.subject;
 const muted=data.muted.includes(key);
 return <div key={n.id}>
 {(!i||group(n.happened,full)!==group(filtered[i-1].happened,full))&&<h2>{group(n.happened,full)}</h2>}
 <div className={css.row} data-read={n.opened}>
 <Link href={demo?allHref:destination(n)} prefetch={false} onClick={e=>{if(demo)e.preventDefault();if(!n.opened)void act("read",n.id);if(!demo)close?.();}}>
 <span className={css.avatar} aria-hidden="true"><Portrait url={photo} initial={who.charAt(0)}/><b data-area={n.area}><Icon name={symbol}/></b></span>
 <span><strong>{who}</strong> {action}.<small>{sections[n.area]} · <time dateTime={n.happened} title={new Date(n.happened).toLocaleString()}>{age(n.happened)}</time></small></span>
 {!n.opened&&<span className={css.dot}><span className="sr-only">Unread</span></span>}
 </Link>
 <button className={css.more} aria-label={"Options for "+who+" "+action} aria-expanded={menu===n.id} onClick={()=>setMenu(menu===n.id?null:n.id)}><svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/></svg></button>
 </div>
 {menu===n.id&&<Options dismiss={dismiss}>
 {!n.opened&&<button onClick={()=>act("read",n.id)}><Icon name="read"/>Mark as read</button>}
 <button onClick={()=>act("delete",n.id)}><Icon name="delete"/>Delete notification</button>
 <button onClick={()=>act(muted?"unmute":"mute_item",n.id,key)}><Icon name="mute"/>{muted?"Resume":"Mute"} notifications for this {n.area==="home"?"post":n.area==="family-chat"?"conversation":n.area==="trailhead"?"treasure box":"item"}</button>
 <button onClick={()=>{setMenu(null);setSettings(true);}}><Icon name="manage"/>Manage notification types</button></Options>}
 </div>;})}
 {list.length>limit&&<button className={css.older} onClick={()=>setLimit(v=>v+size)}>See previous notifications</button>}
 </>)}
 </div>;
}
