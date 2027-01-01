"use client";
import {useEffect,useState} from "react";
import type {LifeEvent} from "./PersonProfileEditor";
import {upsertLifeEvent} from "@/utils/people/lifeEvents.mjs";

type Detail = {personId:string;saved?:LifeEvent;deletedId?:string};
export default function MilestonesTimeline({personId,events,birth,death,canEdit}:{personId:string;events:LifeEvent[];birth:{date:string|null;place:string|null};death:{date:string|null;place:string|null};canEdit:boolean}){
  const [current,setCurrent]=useState(events);
  useEffect(()=>{setCurrent(events)},[events]);
  useEffect(()=>{
    const onChange=(event:Event)=>{
      const detail=(event as CustomEvent<Detail>).detail;
      if(detail.personId!==personId)return;
      if(detail.saved)setCurrent(rows=>upsertLifeEvent(rows,detail.saved!));
      if(detail.deletedId)setCurrent(rows=>rows.filter(row=>row.id!==detail.deletedId));
    };
    window.addEventListener("legacylink:life-event",onChange);
    return ()=>window.removeEventListener("legacylink:life-event",onChange);
  },[personId]);
  const timeline=[
    ...(birth.date?[{id:"birth",title:"Born",date:birth.date,place:birth.place}]:[]),
    ...current.map(e=>({id:e.id,title:e.title,date:e.event_date,place:e.event_place})),
    ...(death.date?[{id:"death",title:"In remembrance",date:death.date,place:death.place}]:[]),
  ].sort((a,b)=>(a.date??"9999").localeCompare(b.date??"9999"));
  return <>{timeline.length?<ol className="ml-2 border-l-2 border-teal/30 pl-5 space-y-5">{timeline.map(e=><li key={e.id} className="relative"><span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-teal ring-4 ring-white"/><p className="text-xs font-bold text-forest">{e.date?new Date(e.date+"T12:00:00").toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"}):"Date unknown"}</p><p className="font-extrabold">{e.title}</p>{e.place&&<p className="text-sm text-night-sky/65">{e.place}</p>}</li>)}</ol>:<p className="rounded-xl bg-sand px-4 py-5 text-sm text-night-sky/65">Add dates and life events to start a personal timeline.</p>}
  {canEdit&&<a className="home-link mt-4 block" href="#life-details">Manage life events →</a>}</>;
}
