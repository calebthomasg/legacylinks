"use client";
/* eslint-disable @next/next/no-img-element */
import {useEffect,useRef,useState} from "react";
import {createClient} from "@/utils/supabase/client";
import {getJournalImageStoragePath,optimizeJournalImage,MAX_JOURNAL_ENTRY_IMAGES} from "@/utils/images/client";
import { HOME_STICKERS, homeStickerSrc } from "@/lib/home/stickers";
import { JournalIcon } from "./JournalIcon";
import "./journal.css";

type Run={text:string;color?:string;line?:string;tags?:string;link?:string;person?:string;kind?:string;size?:string};
export type Paper={runs:Run[];style:string;tint:string;serif:boolean};
type Photo={storage_path:string;file_name:string|null;signedUrl:string|null};
type Entry={id:string;title:string;body:string;entry_date:string|null;created_at:string;updated_at:string|null;paper:Paper|null;images:Photo[];taggedPersonIds:string[]};
type Person={id:string;first_name:string;last_name:string|null;display_name:string|null;aliases:string[];profilePhotoUrl:string|null};
type Props={entries:Entry[];people:Person[];userId:string};
const colors=["#ff5266","#ff962e","#ffcf23","#9bc732","#17c9bd","#45aaf9","#9751ff","#ef62ca","#c68054","#92a2b8"];
const stickerEmoji=["😂","😍","🔥","🤯","🫠","🎉","😭","💀","💯","👏","👀","🫡","🤔","🙄","🤩","😎"];
const stamps=HOME_STICKERS.map((_,i)=>stickerEmoji[i]);
const emojis=Array.from("😀😃😄😁😆🥹😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😋😜🤪🤗🤭🤫🤔😐😏😴🥵🥶😎🥳😢😭😤😡🤯😱🥺🫶👏👍🙏💪🙌👋💛💚💙💜🧡💕💔💯💥🌞🌙⭐🌈🌧🌊🌲🌷🌻🐶🐱🐣🦊🐻🐼🦋🍎🍕🍩🎂🍿🎁🎈🎉🏆⚽🎸🚗🚲🏠📚📷");
const date=(key:string)=>new Date(key+"T12:00:00");
const key=(d:Date)=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
function shift(d:Date,n:number){const next=new Date(d);next.setDate(d.getDate()+n);return next}
const when=(e:Entry)=>e.entry_date||key(new Date(e.created_at));
const nameOf=(p:Person)=>p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ");
const tags=(r:Run)=>r.tags?.split("|").filter(Boolean)||[];
const prose=(runs:Run[])=>runs.map(r=>r.kind==="photo"?"":r.text).join("");
function runsFor(e:Entry):Run[]{
 if(e.paper && prose(e.paper.runs)===e.body)return e.paper.runs;
 return [{text:e.body},...e.images.map(i=>({text:i.storage_path,kind:"photo",size:"240"}))];
}
function safeLink(s:string){try{const u=new URL(s);return /^https?:$/.test(u.protocol)?u.href:""}catch{return ""}}
function render(r:Run,images:Photo[]){
 const el=document.createElement(r.link?"a":"span");
 for(const k of ["color","line","tags","link","person","kind","size"] as const)if(r[k])el.dataset[k]=r[k];
 const sticker=r.kind==="stamp" && HOME_STICKERS[stickerEmoji.indexOf(r.text)];
 if(sticker){
  const img=document.createElement("img");
  img.src=homeStickerSrc(sticker[0]);img.alt=sticker[1];img.draggable=false;
  el.append(img);
 }else if(r.kind==="photo"){
  const img=document.createElement("img");
  const photo=images.find(i=>i.storage_path===r.text);
  if(photo?.signedUrl)img.src=photo.signedUrl;
  img.alt=photo?.file_name||"Photo unavailable";
  el.append(img);
 }else el.textContent=r.text;
 if(r.kind){
  el.dataset.value=r.text;el.contentEditable="false";el.draggable=true;
  el.style.setProperty("--size",Math.max(18,Math.min(600,Number(r.size)||40))+"px");
 }
 if(r.link&&safeLink(r.link)&&el instanceof HTMLAnchorElement){el.href=safeLink(r.link);el.target="_blank";el.rel="noopener noreferrer"}
 if(r.color&&colors.includes(r.color)){
  el.style.backgroundColor=r.color+"55";
  if(r.line)el.style.textDecoration="underline 3px "+r.color;
 }
 if(r.tags)el.title=tags(r).join(", ");
 return el;
}
function read(root:HTMLElement){
 const out:Run[]=[];
 function walk(node:Node,attrs:Partial<Run>){
  if(node.nodeType===3){if(node.textContent)out.push({...attrs,text:node.textContent});return}
  if(!(node instanceof HTMLElement))return;
  if(node.hasAttribute("data-ghost"))return;
  if(node.tagName==="BR"){out.push({text:"\n"});return}
  if(node.matches("div,p") && node.previousSibling)out.push({text:"\n"});
  const {value,...data}=node.dataset;
  if(data.kind){out.push({...data,text:value||""});return}
  node.childNodes.forEach(child=>walk(child,{...attrs,...data}));
 }
 root.childNodes.forEach(n=>walk(n,{}));
 return out;
}
function point(x:number,y:number){
 const doc=document as Document & {caretRangeFromPoint?:(x:number,y:number)=>Range};
 const range=doc.caretRangeFromPoint?.(x,y);
 if(range)return range;
 const p=document.caretPositionFromPoint?.(x,y);
 if(p){const r=new Range();r.setStart(p.offsetNode,p.offset);r.collapse(true);return r}
}
function thumb(e?:Entry){
 const photo=e&&runsFor(e).find(r=>r.kind==="photo");
 const url=e?.images.find(i=>i.storage_path===photo?.text)?.signedUrl;
 return url?<img className="jt" src={url} alt=""/>:<span className="jt landscape" aria-hidden/>;
}

export default function Journal(props:Props){
 const [today,setToday]=useState("");
 useEffect(()=>{const t=setTimeout(()=>setToday(key(new Date())),0);return()=>clearTimeout(t)},[]);
 return today?<Book {...props} today={today}/>:null;
}
function Book({entries,people,userId,today}:Props&{today:string}){
 const [all,setAll]=useState(()=>{
  if(userId!=="demo")return entries;
  const cache=sessionStorage.getItem("journal-sandbox");
  if(cache)return Object.values(JSON.parse(cache)) as Entry[];
  const runs:Run[]=[
   {text:"We made it to the lake before the sun cleared the trees. "},
   {text:"@Mom",kind:"mention",person:"mom"},
   {text:" brought the old fishing pole, the one with blue tape around the handle. I thought we were going to spend the morning untangling the line. "},
   {text:"😂",kind:"stamp",size:"42"},
   {text:"\n\nInstead, we sat on the dock with our shoes off and watched a heron work its way along the shore. "},
   {text:"For once, nobody was in a hurry.",tags:"Grace",color:colors[2]},
   {text:"\n\nOn the way home she told me Grandpa used to bring her here, too. "},
   {text:"I want to come back with the kids.",color:colors[6],line:"yes"}
  ];
  const samples=[runs,[{text:"Three generations in the kitchen, and nobody could agree on how much cinnamon Grandma used.",tags:"Grace"}],[{text:"We took the long way home through the woods. Miles found a feather almost as long as his arm."}]];
  const pages=samples.map((rs,i)=>({id:"sample"+i,entry_date:key(shift(date(today),date(today).getDay()<2?i:-i)),title:["A morning at the lake","Grandma’s cinnamon rolls","The long way home"][i],body:prose(rs),paper:{runs:rs,style:"Blank",tint:"#ffffff",serif:false},created_at:new Date().toISOString(),updated_at:null,images:[],taggedPersonIds:i?[]:["mom"]}));
  return pages;
 });
 const [day,setDay]=useState(today);
 const [id,setId]=useState("");
 const [month,setMonth]=useState(date(today));
 const [tab,setTab]=useState("Week");
 const [filter,setFilter]=useState("");
 const [panel,setPanel]=useState("Write");
 const flush=useRef<()=>Promise<boolean>>(async()=>true);
 useEffect(()=>{if(userId==="demo"&&!sessionStorage.getItem("journal-sandbox")) sessionStorage.setItem("journal-sandbox",JSON.stringify(Object.fromEntries(all.map(e=>[e.id,e]))))},[all,userId]);
 const list=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(tab!=="Week"||panel==="Tools")return;
  const box=list.current;
  const selected=box?.querySelector<HTMLElement>('[aria-current="date"]');
  if(box&&selected&&box.clientHeight){
   const diff=selected.getBoundingClientRect().bottom-box.getBoundingClientRect().bottom;
   box.scrollTop=Math.max(0,box.scrollTop+diff);
  }
 },[day,id,tab,panel]);
 const active=all.find(e=>id?e.id===id:when(e)===day);
 const labels=new Map<string,string>();
 const index=new Map<string,Map<Entry,string>>();
 const topics=new Set<string>();
 const guests=new Set<string>();
 for(const entry of all){
  function add(code:string,label:string,snippet:string){
   labels.set(code,label);
   if(!index.has(code))index.set(code,new Map());
   const hits=index.get(code)!;
   hits.set(entry,((hits.get(entry)||"")+snippet).slice(0,200));
  }
  const runs=runsFor(entry);
  let offset=0;
  for(const r of runs){
   for(const tag of tags(r)){topics.add(tag);add("#"+tag,tag,r.text)}
   if(r.person){
    if(r.person.startsWith("@"))guests.add(r.person.slice(1));
    add(r.person,r.text.slice(1),entry.body.slice(Math.max(0,offset-32),offset+85));
   }
   offset+=prose([r]).length;
  }
  for(const person of entry.taggedPersonIds){
   const p=people.find(p=>p.id===person);
   if(p&&!index.get(person)?.has(entry))add(person,nameOf(p),entry.body);
  }
 }
 async function open(d:string,entryId=""){
  if(!await flush.current())return;
  setDay(d);setMonth(date(d));setId(entryId);setPanel("Write");
 }
 const first=new Date(month.getFullYear(),month.getMonth(),1);
 const week=shift(date(day),-date(day).getDay());
 function row(d:string,e?:Entry,excerpt?:string){
  return <button className="jrow" key={e?.id||d} aria-current={day===d&&active?.id===e?.id?"date":undefined} onClick={()=>open(d,e?.id)}>
   <span className="jdate">{date(d).toLocaleDateString("en-US",{weekday:"short"})}<strong>{date(d).getDate()}</strong></span>
   <span><b>{e?.title|| (e?"Untitled":"Start an entry")}</b><small>{excerpt?date(d).toLocaleDateString()+" · "+excerpt:e?.body|| (d===today?"Today":date(d).toLocaleDateString("en-US",{month:"long",day:"numeric"}))}</small></span>{thumb(e)}
  </button>
 }
 return <div className="journal" data-panel={panel}>
 <div className="jmobile">{["Browse","Write","Tools"].map(p=><button key={p} aria-pressed={panel===p} onClick={()=>setPanel(p)}>{p}</button>)}</div>
 <aside className="jleft">
 <div className="jhead"><div><strong>{month.toLocaleString("en-US",{month:"long"})} {month.getFullYear()}</strong><button className="button-primary" onClick={()=>{setTab("Week");open(today)}}>Today</button></div>
 <div className="jcal"><div><button aria-label="Previous month" onClick={()=>setMonth(new Date(first.getFullYear(),first.getMonth()-1,1))}>‹</button>{month.toLocaleString("en-US",{month:"short",year:"numeric"})}<button aria-label="Next month" onClick={()=>setMonth(new Date(first.getFullYear(),first.getMonth()+1,1))}>›</button></div>
 {Array.from("SMTWTFS",(v,i)=><small key={i}>{v}</small>)}
 {Array.from({length:new Date(first.getFullYear(),first.getMonth()+1,0).getDate()},(_,i)=>{
 const d=key(shift(first,i));return <button key={d} style={{gridColumnStart:i===0?first.getDay()+1:undefined}} aria-label={d} aria-pressed={day===d} className={all.some(e=>when(e)===d)?"has":""} onClick={()=>{setTab("Week");open(d)}}>{i+1}</button>})}</div></div>
 <div className="jtabs">{["Week","Tags","People"].map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setTab(t);setFilter("")}}>{t}</button>)}</div>
 {tab==="Week"?<>
 <div className="jline"><button onClick={()=>open(key(shift(date(day),-7)))}>‹ Prev</button>Week at a glance<button onClick={()=>open(key(shift(date(day),7)))}>Next ›</button></div>
 <div className="jweek" ref={list}>{Array.from({length:7},(_,i)=>{const d=key(shift(week,i)),es=all.filter(e=>when(e)===d);return es.length?es.map(e=>row(d,e)):row(d)})}</div></>:filter?<><button className="jresult" onClick={()=>setFilter("")}>‹ {labels.get(filter)||"All tags"}</button>{Array.from(index.get(filter)||[],([e,s])=>row(when(e),e,s))}</>:<>
 {!index.size&&<p>Select a passage to tag it, or type @ to mention someone.</p>}
 {Array.from(labels).filter(([k])=>tab==="Tags"||!k.startsWith("#")).map(([k,v])=><button key={k} className="jresult" onClick={()=>setFilter(k)}>{k.startsWith("#")?"#":"@"}{v}<span>{index.get(k)?.size} ›</span></button>)}</>}
 </aside>
 <Editor key={day+id} {...{day,active,people,userId,topics,guests,flush,setPanel}} saved={entry=>setAll(old=>[entry,...old.filter(e=>e.id!==entry.id)].sort((a,b)=>when(b).localeCompare(when(a))))}/>
 </div>
}

type EditorProps=Pick<Props,"people"|"userId">&{day:string;active?:Entry;topics:Set<string>;guests:Set<string>;flush:React.RefObject<()=>Promise<boolean>>;saved:(entry:Entry)=>void;setPanel:(p:string)=>void};
// Advance to the next explicit line boundary, even across marks or links.
// Using the caret's visual wrap position would split prose on narrower screens.
function photoPosition(root:HTMLElement,caret:Range|null){
 const end=new Range();
 end.selectNodeContents(root);end.collapse(false);
 if(!caret||!root.contains(caret.endContainer))return end;
 const cursor=caret.cloneRange();cursor.collapse(false);
 const nodes=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);
 while(nodes.nextNode()){
  const node=nodes.currentNode;
  if(node instanceof HTMLElement){
   if(node.matches("br,div,p,[data-kind=photo]")&&cursor.comparePoint(node,0)===1){
    end.setStartBefore(node);end.collapse(true);return end;
   }
  }else if(node instanceof Text&&cursor.comparePoint(node,node.length)>=0){
   const newline=node.data.indexOf("\n",node===cursor.startContainer?cursor.startOffset:0);
   if(newline>=0){end.setStart(node,newline);end.collapse(true);return end}
  }
 }
 return end;
}

function SizeControl({item,dirty,dismiss}:{item:HTMLElement;dirty:(group?:string)=>void;dismiss:()=>void}){
 const bar=useRef<HTMLDivElement>(null);
 const dragging=useRef(false);
 const gesture=useRef("");
 const reposition=useRef(()=>{});
 const photo=item.dataset.kind==="photo";
 const limit=photo?Math.min(600,item.closest(".jbody")?.clientWidth||600):180;
 const value=Math.min(limit,Number(item.dataset.size)||40);
 useEffect(()=>{
  const page=item.closest(".jpage");
  function position(){
   if(!bar.current||dragging.current)return;
   if(!item.isConnected){dismiss();return}
   const r=item.getBoundingClientRect();
   const bottom=page?.querySelector("footer")?.getBoundingClientRect().top??innerHeight;
   const top=page?.getBoundingClientRect().top??0;
   bar.current.hidden=r.top>=bottom||r.bottom<=top;
   bar.current.style.left=Math.max(6,Math.min(innerWidth-222,r.left+r.width/2-108))+"px";
   bar.current.style.top=Math.max(top,Math.min(bottom-50,r.bottom+5))+"px";
  }
  const observer=new ResizeObserver(position);
  reposition.current=position;observer.observe(item);position();
  page?.addEventListener("scroll",position);
  window.addEventListener("resize",position);
  return()=>{observer.disconnect();page?.removeEventListener("scroll",position);window.removeEventListener("resize",position)}
 },[item,dismiss]);
 function apply(size:number){
  if(Number(item.dataset.size)===size)return;
  item.dataset.size=String(size);
  item.style.setProperty("--size",size+"px");
  dirty(dragging.current?gesture.current:"resize-key");
 }
 function slide(e:React.PointerEvent<HTMLInputElement>){
  const rect=e.currentTarget.getBoundingClientRect();
  const fraction=Math.min(1,Math.max(0,(e.clientX-rect.left-9)/(rect.width-18)));
  apply(Math.round(18+(limit-18)*fraction));
 }
 return <div className="jresize" ref={bar}>
  <input type="range" min="18" max={limit} value={value} aria-label="Resize"
   onPointerDown={e=>{
    if(!e.isPrimary||e.button!==0)return;
    e.preventDefault();dragging.current=true;gesture.current="resize-"+performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);slide(e)
   }}
   onPointerMove={e=>{if(dragging.current&&e.currentTarget.hasPointerCapture(e.pointerId))slide(e)}}
   onLostPointerCapture={()=>{dragging.current=false;reposition.current()}}
   onChange={e=>apply(Number(e.target.value))}/>
  <button aria-label="Remove from page" onClick={()=>{item.remove();dismiss();dirty()}}>×</button>
 </div>
}

function Editor({day,active,people,userId,topics,guests,flush,saved,setPanel}:EditorProps){
 const [initial]=useState(()=>active);
 const [eid]=useState(()=>initial?.id||crypto.randomUUID());
 const [images,setImages]=useState(initial?.images||[]);
 const [design,setDesign]=useState({style:initial?.paper?.style||"Blank",tint:initial?.paper?.tint||"#ffffff",serif:initial?.paper?.serif||false});
 const [legacy,setLegacy]=useState(()=>initial?.taggedPersonIds.filter(id=>!runsFor(initial).some(r=>r.person===id))||[]);
 const [ids,setIds]=useState(initial?.taggedPersonIds||[]);
 const [status,setStatus]=useState(initial?"Saved":"");
 const [error,setError]=useState("");
 const [more,setMore]=useState("");
 const [menu,setMenu]=useState("");
 const [coords,setCoords]=useState({left:0,top:0});
 const [mark,setMark]=useState<Run>({text:""});
 const [input,setInput]=useState("");
 const [chosen,setChosen]=useState<string[]>([]);
 const [item,setItem]=useState<HTMLElement>();

 const title=useRef<HTMLInputElement>(null),root=useRef<HTMLDivElement>(null);
 const ghost=useRef<HTMLElement|null>(null);
 const caret=useRef<Range|null>(null),drag=useRef<{run:Run;source?:HTMLElement}|null>(null);
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const revision=useRef(0),written=useRef(0),version=useRef(initial?.updated_at);
 const pending=useRef<Promise<boolean>|null>(null),uploading=useRef(false);
 type Snapshot={runs:Run[];heading:string;design:typeof design;legacy:string[];offset:number;inTitle:boolean};
 const history=useRef<{past:Snapshot[];current?:Snapshot;future:Snapshot[];group:string;time:number}>({past:[],future:[],group:"",time:0});
 const [available,setAvailable]=useState({undo:false,redo:false});
 const invoke=useRef<()=>Promise<boolean>>(async()=>false);
 useEffect(()=>{
  const el=root.current!;
  if(initial)el.replaceChildren(...runsFor(initial).map(r=>render(r,initial.images)));
  history.current.current={runs:read(el),heading:title.current!.value,design,legacy,offset:0,inTitle:false};
  // Round photo rows to the paper grid without stretching the photograph.
  const sizes=new ResizeObserver(entries=>{
   for(const entry of entries){
    const h=entry.contentRect.height;
    (entry.target as HTMLElement).style.setProperty("--photo-pad",Math.max(8,Math.ceil((h+16)/32)*32-h-8)+"px");
   }
  });
  function observeRows(){
   sizes.disconnect();
   el.querySelectorAll('[data-kind="photo"]').forEach(row=>sizes.observe(row));
  }
  observeRows();
  const changes=new MutationObserver(records=>{
   if(records.some(rec=>[...rec.addedNodes,...rec.removedNodes].some(n=>n instanceof HTMLElement&&n.matches('[data-kind="photo"]'))))observeRows();
  });
  changes.observe(el,{childList:true,subtree:true});
  function leave(e:BeforeUnloadEvent){if(revision.current!==written.current||uploading.current)e.preventDefault()}
  function away(e:MouseEvent){
   if(!(e.target as Element).closest(".jpopup,.jsheet,.jtools,.jresize,[data-kind]")){setMenu("");setItem(undefined)}
  }
  function guard(e:MouseEvent){
   const a=(e.target as Element).closest("a");
   if(a&&!a.target&&(revision.current!==written.current||uploading.current)){
    e.preventDefault();e.stopPropagation();invoke.current().then(ok=>{if(ok)location.assign(a.href)});
   }
  }
  window.addEventListener("beforeunload",leave);document.addEventListener("pointerdown",away);document.addEventListener("click",guard,true);
  return()=>{changes.disconnect();sizes.disconnect();clearTimeout(timer.current);window.removeEventListener("beforeunload",leave);document.removeEventListener("pointerdown",away);document.removeEventListener("click",guard,true)}
 },[initial]);
 function family(runs:Run[],retained=legacy){return Array.from(new Set([...retained,...runs.flatMap(r=>r.person&&!r.person.startsWith("@")?[r.person]:[])]))}
 function schedule(){
  revision.current++;setStatus("Unsaved");
  clearTimeout(timer.current);timer.current=setTimeout(()=>invoke.current(),5000);
 }
 function updateAvailability(){
  const h=history.current;
  setAvailable({undo:h.past.length>0,redo:h.future.length>0});
 }
 // Count an inline object as one position, regardless of the length of its URL or label.
 function position(){
  const el=root.current!, selection=getSelection();
  if(!selection?.rangeCount||!el.contains(selection.focusNode))return 0;
  const prefix=new Range();prefix.selectNodeContents(el);
  prefix.setEnd(selection.focusNode!,selection.focusOffset);
  const box=document.createElement("div");box.append(prefix.cloneContents());
  return read(box).reduce((n,r)=>n+(r.kind?1:r.text.length),0);
 }
 function rememberCursor(inTitle:boolean){
  const current=history.current.current;
  if(!current)return;
  current.inTitle=inTitle;
  current.offset=inTitle?title.current!.selectionEnd||0:position();
 }
 function dirty(group="",nextDesign=design,nextLegacy=legacy){
  const h=history.current,now=performance.now();
  const runs=read(root.current!);
  const merge=group&&group===h.group&&(group.startsWith("resize-")||now-h.time<800);
  if(h.current&&!merge){
   h.past.push(h.current);
   if(h.past.length>100)h.past.shift();
  }
  h.future=[];h.group=group;h.time=now;
  h.current={runs,heading:title.current!.value,design:nextDesign,legacy:nextLegacy,offset:0,inTitle:false};
  rememberCursor(document.activeElement===title.current);
  updateAvailability();setIds(family(runs,nextLegacy));schedule();
 }
 function applyDesign(next:typeof design){setDesign(next);dirty("",next)}
 function restore(redo:boolean){
  const h=history.current;
  const target=(redo?h.future:h.past).pop();
  if(!target||!h.current)return;
  (redo?h.past:h.future).push(h.current);
  h.current=target;h.group="";
  const el=root.current!,field=title.current!;
  endDrag();setItem(undefined);setMenu("");setError("");
  field.value=target.heading;
  el.replaceChildren(...target.runs.map(r=>render(r,images)));
  setDesign(target.design);setLegacy(target.legacy);setIds(family(target.runs,target.legacy));
  caret.current=null;
  if(target.inTitle){
   field.focus({preventScroll:true});field.setSelectionRange(target.offset,target.offset);
  }else{
   const range=new Range();range.selectNodeContents(el);range.collapse(false);
   let remaining=target.offset;
   for(const node of el.children){
    const length=node.hasAttribute("data-kind")?1:node.textContent?.length||0;
    if(remaining<=length){
     if(!node.hasAttribute("data-kind")&&node.firstChild)range.setStart(node.firstChild,remaining);
     else if(remaining)range.setStartAfter(node);else range.setStartBefore(node);
     range.collapse(true);break;
    }
    remaining-=length;
   }
   el.focus({preventScroll:true});select(range);
  }
  updateAvailability();schedule();
 }
 useEffect(()=>{
  const el=root.current!,field=title.current!;
  function keydown(e:KeyboardEvent){
   if(e.isComposing||e.defaultPrevented||e.altKey||!(e.metaKey||e.ctrlKey))return;
   const key=e.key.toLowerCase();
   if(key!=="z"&&!(e.ctrlKey&&key==="y"))return;
   const target=e.target as HTMLElement;
   if(target!==field&&!el.contains(target)&&target.closest("input,textarea,[contenteditable=true]"))return;
   if(menu==="tag"||menu==="link")return;
   e.preventDefault();restore(key==="y"||e.shiftKey);
  }
  function before(e:InputEvent){
   if(e.inputType==="historyUndo"||e.inputType==="historyRedo"){
    if(e.cancelable){e.preventDefault();restore(e.inputType==="historyRedo")}
    return;
   }
   rememberCursor(e.target===field);
  }
  document.addEventListener("keydown",keydown);
  for(const node of [el,field])node.addEventListener("beforeinput",before as EventListener);
  return()=>{
   document.removeEventListener("keydown",keydown);
   for(const node of [el,field])node.removeEventListener("beforeinput",before as EventListener);
  }
 });
 function typing(e:React.SyntheticEvent,area:string){
  const type=(e.nativeEvent as InputEvent).inputType;
  dirty(["insertText","deleteContentBackward","deleteContentForward","insertCompositionText"].includes(type)?area+type:"");
 }
 async function save():Promise<boolean>{
  if(uploading.current){setError("Wait for your image to finish uploading.");return false}
  if(pending.current)return await pending.current && invoke.current();
  if(revision.current===written.current)return true;
  if(version.current===undefined&&!history.current.past.length&&!title.current!.value&&!read(root.current!).length){
   written.current=revision.current;setStatus("");return true;
  }
  const rev=revision.current;
  const runs=read(root.current!),body=prose(runs),paper={...design,runs};
  const heading=title.current!.value.trim()||date(day).toLocaleDateString("en-US",{dateStyle:"long"});
  const persons=family(runs);
  setStatus("Saving…");setError("");
  pending.current=(async()=>{
   try{
    const {data,error}=userId==="demo"?{data:new Date().toISOString(),error:null}:await createClient().rpc("save_journal_page",{eid,original:version.current??null,fresh:version.current===undefined,day_key:day,heading,prose:body,paper,persons,photos:images.map(i=>({path:i.storage_path,name:i.file_name}))});
    if(error)throw new Error(error.message);
    const result={id:eid,title:heading,body,entry_date:day,updated_at:data,created_at:initial?.created_at||new Date().toISOString(),paper,images,taggedPersonIds:persons};
    if(userId==="demo"){
     const cache=JSON.parse(sessionStorage.getItem("journal-sandbox")||"{}");
     cache[eid]=result;sessionStorage.setItem("journal-sandbox",JSON.stringify(cache));
    }
    version.current=data;written.current=rev;saved(result);
    if(revision.current===rev)setStatus("Saved");
    return true;
   }catch(e){setError(e instanceof Error?e.message:"Could not save. Try again.");setStatus("Unsaved");return false}
  })();
  const ok=await pending.current;pending.current=null;return ok;
 }
 useEffect(()=>{invoke.current=save;flush.current=async()=>{const ok=await save();if(!ok)setPanel("Write");return ok}});
 function select(r:Range){
  caret.current=r;
  const s=getSelection()!;s.removeAllRanges();s.addRange(r);
 }
 function locate(rect:DOMRect){
  setCoords({left:Math.max(8,Math.min(innerWidth-346,rect.left+rect.width/2-169)),top:Math.max(80,Math.min(innerHeight-150,rect.top>220?rect.top-140:rect.bottom+7))});
 }
 function capture(){
  const s=getSelection();
  if(!s?.rangeCount)return;
  const r=s.getRangeAt(0).cloneRange();
  if(!root.current?.contains(r.commonAncestorContainer))return;
  caret.current=r;
  if(r.collapsed){setMenu("");return}
  const part=r.cloneContents();
  if(part.querySelector("[data-kind]"))return;
  const el=r.startContainer.nodeType===3?r.startContainer.parentElement:r.startContainer as HTMLElement;
  const a=el?.closest<HTMLElement>("[data-color],[data-link],[data-tags]")||part.querySelector<HTMLElement>("[data-color],[data-link],[data-tags]");
  setMark({text:"",...a?.dataset});locate(r.getBoundingClientRect());setMenu("actions");
 }
 function insert(node:Node,r=caret.current){
  if(!r||!root.current!.contains(r.startContainer)){r=new Range();r.selectNodeContents(root.current!)}
  const last=node instanceof DocumentFragment?node.lastChild!:node;
  r.collapse(false);r.insertNode(node);r.setStartAfter(last);r.collapse(true);root.current!.focus();select(r);dirty();setMenu("");
 }
 function change(attrs:Partial<Run>){
  const r=caret.current!;
  // Split at both boundaries, preserving overlapping annotations on either side.
  const before=new Range(),after=new Range(),el=root.current!;
  before.selectNodeContents(el);after.selectNodeContents(el);
  before.setEnd(r.startContainer,r.startOffset);after.setStart(r.endContainer,r.endOffset);
  function extract(range:Range){
   const box=document.createElement("div");box.append(range.cloneContents());return read(box)
  }
  const left=extract(before),right=extract(after);
  const middle=extract(r);
  // cloneContents omits shared ancestors, so take the selected runs by offset.
  let skip=left.reduce((n,v)=>n+(v.kind?1:v.text.length),0);
  let count=middle.reduce((n,v)=>n+(v.kind?1:v.text.length),0);
  const selected:Run[]=[];
  for(const run of read(el)){
   const length=run.kind?1:run.text.length;
   if(skip>=length){skip-=length;continue}
   if(count<=0)break;
   const text=run.text.slice(skip,skip+count);
   selected.push({...run,...attrs,text});count-=text.length;skip=0;
  }
  el.replaceChildren(...[...left,...selected,...right].map(v=>render(v,images)));
  const range=new Range();range.setStart(el,left.length);range.setEnd(el,left.length+selected.length);select(range);
  setMark({...mark,...attrs});setMenu("actions");dirty();
 }
 function mention(){
  const r=caret.current;
  if(!r?.collapsed||r.startContainer.nodeType!==3)return;
  const match=r.startContainer.textContent?.slice(0,r.startOffset).match(/(?:^|\s)@([^@\s]{0,40})$/u);
  if(match){setInput(match[1]);locate(r.getBoundingClientRect());setMenu("mention")}
 }
 function pick(label:string,person:string){
  const r=caret.current!;r.setStart(r.startContainer,r.startOffset-input.length-1);r.deleteContents();
  const fragment=document.createDocumentFragment();
  fragment.append(render({text:"@"+label,kind:"mention",person},images),document.createTextNode(" "));
  insert(fragment,r);
 }
 function endDrag(){ghost.current?.remove();ghost.current=null;drag.current=null}
 function resize(el:HTMLElement){
  if(el.dataset.kind==="mention")return;
  setMenu("");setItem(el);
 }
 function place(run:Run,r=caret.current,source?:HTMLElement,photos=images){
  if(source?.contains(r?.startContainer||null))return;
  const el=source||render(run,photos);
  if(run.kind==="photo")r=photoPosition(root.current!,r);
  insert(el,r);setPanel("Write");requestAnimationFrame(()=>resize(el));
 }
 async function upload(file:File,r=caret.current){
  if(uploading.current)return;
  if(images.length>=MAX_JOURNAL_ENTRY_IMAGES){setError("Photo limit reached for this entry.");return}
  uploading.current=true;setStatus("Uploading…");setError("");
  try{
   const f=await optimizeJournalImage(file);
   if(userId==="demo"){
    const path=crypto.randomUUID();
    const signedUrl=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(f)});
    const photos=[...images,{storage_path:path,file_name:file.name,signedUrl}];
    setImages(photos);place({text:path,kind:"photo",size:"240"},r,undefined,photos);return;
   }
   const path=getJournalImageStoragePath(userId,eid,f);
   const bucket=createClient().storage.from("journal-images");
   const result=await bucket.upload(path,f);
   if(result.error)throw result.error;
   const signed=await bucket.createSignedUrl(path,3600);
   if(!signed.data)throw new Error("Cannot open image");
   const photos=[...images,{storage_path:path,file_name:file.name,signedUrl:signed.data.signedUrl}];
   setImages(photos);place({text:path,kind:"photo",size:"240"},r,undefined,photos);
  }catch{setError("Image upload failed. Try again.");setStatus("Save");if(revision.current!==written.current)schedule()}
  finally{uploading.current=false}
 }
 const matches=people.filter(p=>[...p.aliases,nameOf(p),p.first_name,p.last_name].some(n=>n?.toLowerCase().startsWith(input.toLowerCase())));
 const known=Array.from(guests).filter(n=>n.toLowerCase().startsWith(input.toLowerCase()));
 const activeTags=Array.from(new Set([...topics,...chosen]));

 function style(color:string,line=mark.line){change({color,line});setMenu("style")}
 function palette(list:string[],kind:string){
 return <div className="jgrid">{list.slice(0,more===kind?undefined:12).map(text=>{
 const run={text,kind,size:kind==="stamp"?"56":"28"};
 return <button key={text} draggable onDragStart={e=>{e.dataTransfer.setData("text/plain",text);drag.current={run}}} onDragEnd={endDrag} onClick={()=>place(run)}>{kind==="stamp"?<img draggable={false} src={homeStickerSrc(HOME_STICKERS[stamps.indexOf(text)][0])} alt={HOME_STICKERS[stamps.indexOf(text)][1]}/>:text}</button>
 })}<button className="jmore" onClick={()=>setMore(more===kind?"":kind)}>{more===kind?"Show less −":"View more ⊕"}</button></div>
 }

 return <>
 <section onPointerDownCapture={()=>history.current.group=""} onKeyDownCapture={e=>{if(/^(Arrow|Home|End|Page)/.test(e.key))history.current.group=""}} className="jpage" onScroll={()=>setMenu("")}>
 <div className={"jpaper "+design.style} style={{backgroundColor:design.tint}}>
 {userId==="demo"&&<div className="jdemo">Sample journal · Saves in this tab only</div>}
 <div className="jdatebar">
 <time>{date(day).toLocaleDateString("en-US",{dateStyle:"full"})}</time>
 <div className="jhistory" role="group" aria-label="Edit history">
 {(["Undo","Redo"] as const).map(action=><button type="button" key={action} aria-label={action}
  title={action==="Undo"?"Undo (⌘Z / Ctrl+Z)":"Redo (⇧⌘Z / Ctrl+Shift+Z)"}
  aria-keyshortcuts={action==="Undo"?"Meta+Z Control+Z":"Meta+Shift+Z Control+Shift+Z Control+Y"}
  disabled={action==="Undo"?!available.undo:!available.redo}
  onMouseDown={e=>e.preventDefault()} onClick={()=>restore(action==="Redo")}>
  <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="currentColor">
   <path d="M10 2 1 10l9 8v-5l-3-2h7a6 6 0 0 1 6 6v4h3v-4a9 9 0 0 0-9-9H7l3-2Z"/>
  </svg>
 </button>)}
 </div></div>
 <input data-field-variant="unstyled" className="jtitle" aria-label="Journal title" ref={title} defaultValue={initial?.title} onChange={e=>typing(e,"title")} placeholder="Give today a title"/>
 <div className={"jbody"+(design.serif?" serif":"")} ref={root} contentEditable suppressContentEditableWarning role="textbox" aria-label="Journal entry" aria-multiline
 onInput={e=>{typing(e,"body");capture();mention()}} onMouseUp={capture} onTouchEnd={()=>setTimeout(capture,40)} onKeyUp={e=>{if(e.key.startsWith("Arrow")||e.key==="Shift")capture()}}
 onKeyDown={e=>{
 if(e.key==="Escape"){setMenu("");return}
 if((e.metaKey||e.ctrlKey)&&"biu".includes(e.key))e.preventDefault();
 if(e.key==="Enter"&&!e.nativeEvent.isComposing){
 e.preventDefault();
 if(menu==="mention"&&matches.length){pick(nameOf(matches[0]),matches[0].id);return}
 document.execCommand("insertLineBreak");
 }
 }}
 onPaste={e=>{e.preventDefault();const file=e.clipboardData.files[0];if(file)upload(file);else document.execCommand("insertText",false,e.clipboardData.getData("text/plain"))}}
 onClick={e=>{
 const el=(e.target as Element).closest<HTMLElement>("[data-kind]");
 if(el){resize(el);return}
 if((e.target as Element).closest("a")&&!getSelection()?.toString()){e.preventDefault();const url=(e.target as Element).closest("a")?.href;if(url)window.open(url,"_blank","noopener,noreferrer")}
 }}
 onDragStart={e=>{const el=(e.target as Element).closest<HTMLElement>("[data-kind]");if(el){drag.current={run:{text:el.dataset.value||"",...el.dataset},source:el};e.dataTransfer.setData("text/plain",el.dataset.value||"")}}}
 onDragEnd={endDrag}
 onDragOver={e=>{e.preventDefault();const r=point(e.clientX,e.clientY);if(r&&root.current!.contains(r.startContainer)&&drag.current&&drag.current.run.kind!=="photo"&&!drag.current.source?.contains(r.startContainer)&&!ghost.current?.contains(r.startContainer)){const preview=ghost.current||render(drag.current.run,images);preview.dataset.ghost="";preview.style.opacity=".35";preview.style.pointerEvents="none";ghost.current=preview;r.insertNode(preview)}}}
 onDragLeave={e=>{if(!root.current?.contains(e.relatedTarget as Node))ghost.current?.remove()}}
 onDrop={e=>{e.preventDefault();const r=point(e.clientX,e.clientY);if(r&&ghost.current?.isConnected){r.setStartBefore(ghost.current);r.collapse(true)}ghost.current?.remove();ghost.current=null;if(!r||!root.current!.contains(r.startContainer))return;
 if(drag.current)place(drag.current.run,r,drag.current.source);
 else if(e.dataTransfer.files[0])upload(e.dataTransfer.files[0],r);drag.current=null}}/>
 </div>
 <footer><button aria-label="Mention someone" onClick={()=>{insert(document.createTextNode("@"));const n=caret.current!.startContainer.childNodes[caret.current!.startOffset-1];const r=new Range();r.setStart(n,1);r.collapse(true);select(r);mention()}}>@</button>
 <div className="jfaces">{ids.map(id=>{
 const p=people.find(p=>p.id===id);if(!p)return null;
 return <button key={id} title={nameOf(p)+(legacy.includes(id)?" · Remove tag":"")} onClick={()=>{if(legacy.includes(id)){const next=legacy.filter(x=>x!==id);setLegacy(next);dirty("",design,next)}}}>{p.profilePhotoUrl?<img src={p.profilePhotoUrl} alt={nameOf(p)}/>:p.first_name[0]}</button>
 })}</div>
 <small role="status">{error||status}</small><button className="button-primary jsave" onClick={save}>Save</button></footer>
 </section>
 <aside className="jtools">
 <h2>Animated Stickers</h2>{palette(stamps,"stamp")}
 <h2>Emojis</h2>{palette(emojis,"emoji")}
 <h2>Images</h2><div className="jphotos"><label className="landscape" title="Add a photo"><input aria-label="Add a photo" type="file" accept="image/*" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=""}}/>＋</label>
 {images.map(i=>{const run={kind:"photo",text:i.storage_path,size:"240"};return <button key={i.storage_path} draggable onDragStart={e=>{drag.current={run};e.dataTransfer.setData("text/plain","Photo")}} onDragEnd={endDrag} onClick={()=>place(run)}><img draggable={false} src={i.signedUrl||undefined} alt={i.file_name||"Photo"}/></button>})}</div>
 <h2>Page Styles</h2><div className="jstyles">{["Lined","Graph","Blank"].map(style=><button key={style} aria-pressed={design.style===style} onClick={()=>{applyDesign({...design,style})}}><span className={style}/>{style}</button>)}</div>
 <div className="jtints">{["#ffffff","#ffedef","#fff6d6","#ecf9e4","#e0f7f3","#eaf5ff"].map(tint=><button key={tint} aria-label={"Paper "+tint} aria-pressed={design.tint===tint} style={{background:tint}} onClick={()=>{applyDesign({...design,tint})}}/>)}</div>
 <button onClick={()=>{applyDesign({...design,serif:!design.serif})}}>Aa　{design.serif?"Newsreader":"DM Sans"} ⇄</button>
 </aside>
 {item&&<SizeControl item={item} dirty={dirty} dismiss={()=>setItem(undefined)}/>}
 {menu&&menu!=="tag"&&<div className="jpopup" style={coords} onMouseDown={e=>{if((e.target as Element).tagName!=="INPUT")e.preventDefault()}}>
 {menu==="actions"&&<>
 <button onClick={()=>mark.color?setMenu("style"):change({color:colors[2]})}><b style={{background:mark.color?mark.color+"55":""}}>{mark.color?"A":<JournalIcon name="Mark"/>}</b>{mark.color?"Style":"Mark"}</button>
 <button onClick={()=>{setChosen(tags(mark));setInput("");setMenu("tag")}}><b><JournalIcon name="Tag"/></b>Tag</button>
 <button onClick={()=>{setInput(mark.link||"");setMenu("link")}}><b><JournalIcon name="Link"/></b>Link</button>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(caret.current!.toString());setMenu("")}catch{setError("Use your keyboard to copy.")}}}><b><JournalIcon name="Copy"/></b>Copy</button>
 <button onClick={()=>{if(mark.color){change({color:undefined,line:undefined})}else{rememberCursor(false);caret.current!.deleteContents();dirty()}setMenu("")}}><b><JournalIcon name="Delete"/></b>Delete</button></>}
 {menu==="style"&&<div className="jstyle"><div>{colors.map(c=><button key={c} aria-label={c} style={{background:c}} aria-pressed={mark.color===c} onClick={()=>style(c)}/>)}</div>
 <button aria-label="Highlight" onClick={()=>style(mark.color!,"")}><b style={{background:mark.color+"55"}}>A</b></button>
 <button aria-label="Highlight and underline" onClick={()=>style(mark.color!,"yes")}><b style={{textDecoration:"underline 4px "+mark.color}}>A</b></button>
 <button onClick={()=>change({color:undefined,line:undefined})}>Clear</button></div>}
 {menu==="link"&&<form onSubmit={e=>{e.preventDefault();const link=safeLink(input);if(link)change({link})}}><input autoFocus type="url" pattern="https?://.+" placeholder="https://" value={input} onChange={e=>setInput(e.target.value)}/><button>Apply</button><button type="button" onClick={()=>change({link:undefined})}>Unlink</button></form>}
 {menu==="mention"&&<div className="jmatches">{matches.map(p=><button key={p.id} onClick={()=>pick(nameOf(p),p.id)}>{nameOf(p)} {p.aliases[0]&&" · "+p.aliases[0]}</button>)}{known.map(n=><button key={n} onClick={()=>pick(n,"@"+n)}>{n}</button>)}
 {!matches.length&&input&&!known.some(n=>n.toLowerCase()===input.toLowerCase())&&<button onClick={()=>pick(input,"@"+input)}>＋ Add {input} to journal</button>}
 {!input&&!matches.length&&!known.length&&"Type a name"}</div>}
 </div>}
 {menu==="tag"&&<div className="jsheet"><div role="dialog" aria-label="Tag passage">
 <div className="jline"><button onClick={()=>setMenu("")}>×</button>Tag<button className="button-primary jsave" aria-label="Confirm tags" onClick={()=>{change({tags:Array.from(new Set([...chosen,input.trim()])).filter(Boolean).join("|")});setMenu("")}}>✓</button></div>
 {chosen.map(t=><button className="jchip" key={t} onClick={()=>setChosen(chosen.filter(v=>v!==t))}>{t} ×</button>)}
 <form onSubmit={e=>{e.preventDefault();if(input.trim())setChosen(Array.from(new Set([...chosen,input.trim()])));setInput("")}}><input autoFocus value={input} placeholder="Add tag" onChange={e=>setInput(e.target.value.replaceAll("|",""))}/><button>＋</button></form>
 {activeTags.filter(t=>!chosen.includes(t)&&t.toLowerCase().includes(input.toLowerCase())).map(t=><button key={t} className="jresult" onClick={()=>{setChosen([...chosen,t]);setInput("")}}>{t}</button>)}
 </div></div>}
 </>
}

