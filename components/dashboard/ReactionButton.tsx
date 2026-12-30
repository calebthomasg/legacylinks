"use client";
import {useEffect,useRef} from "react";
import {HomeIcon} from "./HomeIcons";
import {formatReactionCount,type HomeReaction} from "@/lib/home/reactions";

export default function ReactionButton({kind,count,active,highlight,disabled,onClick}:{
 kind:HomeReaction;count:number;active:boolean;highlight:boolean;disabled:boolean;onClick:()=>void;
}){
 const artwork=useRef<HTMLSpanElement>(null);
 const previous=useRef(active);
 useEffect(()=>{
  const activated=active&&!previous.current;
  previous.current=active;
  if(!activated||!artwork.current||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const frames=kind==="heart"?
   [{transform:"scale(.94)"},{transform:"scale(1.19)",offset:.42},{transform:"scale(.99)",offset:.76},{transform:"scale(1)"}]:
   [{transform:"rotate(38deg) translateY(1px) scale(.94)"},{transform:"rotate(-9deg) scale(1.1)",offset:.56},{transform:"rotate(0) scale(1)"}];
  const animation=artwork.current.animate?.(frames,{duration:kind==="heart"?340:400,easing:"cubic-bezier(.2,.75,.3,1)"});
  return ()=>animation?.cancel();
 },[active,kind]);
 const color=kind==="heart"?"#f97370":"#5db4f9";
 const label=active?(kind==="heart"?"Remove heart":"Remove like"):(kind==="heart"?"Heart post":"Like post");
 return <button type="button" className={`home-plain-icon home-reaction ${highlight?"text-white":kind==="heart"?"text-[#f97370]":"text-sky"}`} aria-label={label} aria-pressed={active} title={`${label} · ${count} ${kind==="heart"?"hearts":"likes"}`} disabled={disabled} onClick={onClick}>
  <span ref={artwork} className={`home-reaction-motion home-reaction-motion-${kind}`}><HomeIcon name={kind} filled={active} interiorColor={highlight?color:undefined}/></span>
  <span className="home-reaction-count" data-long={formatReactionCount(count).length>3} aria-hidden="true">{formatReactionCount(count)}</span>
 </button>;
}
