"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {DEFAULT_PHOTOS,MAX_PHOTOS,makeTimeline,slideIndexAt} from "@/lib/moments/timeline";
export type MomentPhoto={id:string;url:string;source:string};
const clock=(n:number)=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
export default function MemorySlideshowClient({name,photos}:{name:string;photos:MomentPhoto[]}){
 const [ids,setIds]=useState(()=>photos.slice(0,DEFAULT_PHOTOS).map(p=>p.id));
 const chosen=useMemo(()=>ids.flatMap(id=>photos.find(p=>p.id===id)??[]),[ids,photos]);
 const timeline=useMemo(()=>makeTimeline(chosen),[chosen]);
 const [elapsed,setElapsed]=useState(0),[playing,setPlaying]=useState(false),[editing,setEditing]=useState(false);
 const elapsedRef=useRef(0),audioRef=useRef<HTMLAudioElement>(null);
 const [music,setMusic]=useState(true);
 const index=slideIndexAt(timeline,elapsed),slide=timeline.slides[index],next=timeline.slides[index+1];
 const outro=!!chosen.length&&elapsed>=timeline.photoSeconds;
 function seek(t:number){const value=Math.max(0,Math.min(t,timeline.total));elapsedRef.current=value;setElapsed(value);const a=audioRef.current;if(a&&Number.isFinite(a.duration)&&a.duration>0)a.currentTime=value%a.duration;}
 useEffect(()=>{if(!playing)return;let frame=0,last=performance.now();function tick(now:number){const value=Math.min(timeline.total,elapsedRef.current+(now-last)/1000);last=now;elapsedRef.current=value;setElapsed(value);if(audioRef.current)audioRef.current.volume=Math.max(0,Math.min(.85,(timeline.total-value)/2*.85));if(value>=timeline.total){setPlaying(false);return;}frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[playing,timeline.total]);
 useEffect(()=>{if(next?.photo.url){const image=new Image();image.src=next.photo.url;}},[next?.photo.url]);
 useEffect(()=>{const a=audioRef.current;if(!a)return;if(!playing||!music)a.pause();else{if(Number.isFinite(a.duration)&&a.duration>0)a.currentTime=elapsedRef.current%a.duration;void a.play().catch(()=>{});}},[playing,music]);
 function start(){if(elapsed>=timeline.total)seek(0);if(music){const a=audioRef.current;if(a){a.volume=.85;void a.play().catch(()=>{});}}setPlaying(true);}
 function change(nextIds:string[]){setPlaying(false);seek(0);setIds(nextIds);}
 function move(i:number,delta:number){const copy=[...ids];const to=i+delta;if(to<0||to>=copy.length)return;[copy[i],copy[to]]=[copy[to],copy[i]];change(copy);}
 const control="rounded-full bg-sky px-5 py-2.5 font-semibold text-night-sky hover:brightness-95 disabled:opacity-40";
 return <section className="space-y-5">
  <audio ref={audioRef} src="/audio/moments/first-light-preview.mp3" preload="none" loop/>
  <div className="overflow-hidden rounded-xl bg-night-sky text-white">
   <div className="relative grid aspect-video place-items-center overflow-hidden">
    {slide?<img key={slide.photo.id} src={slide.photo.url} alt={"Photo of "+name} className="h-full w-full object-contain moment-photo" style={{animationDuration:Math.min(.35,slide.seconds*.35)+"s"}}/>:outro?<div className="moment-outro rounded-xl bg-white px-6 py-5"><img src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" className="w-52 max-w-full sm:w-72"/></div>:<p className="max-w-xs px-4 text-center">No available photos yet. Add and tag photos to create a memory slideshow.</p>}
    {!playing&&chosen.length>0&&!outro&&<button type="button" aria-label="Play slideshow" onClick={start} className="absolute grid h-14 w-14 place-items-center rounded-full bg-white/95 text-2xl text-night-sky shadow">▶</button>}
   </div>
   <div className="flex flex-wrap items-center gap-3 px-4 py-4">
    <button type="button" className={control} disabled={!chosen.length} onClick={()=>playing?setPlaying(false):start()}>{playing?"Pause":outro?"Replay":"Play"}</button>
    <input aria-label="Slideshow position" type="range" min={0} max={timeline.total||1} step=".1" value={elapsed} disabled={!chosen.length} onChange={e=>seek(Number(e.target.value))} className="min-w-20 flex-1 accent-sky"/>
    <button type="button" aria-pressed={music} onClick={()=>setMusic(!music)} className="rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10">{music?"Music on":"Music off"}</button>
    <span className="text-xs tabular-nums">{clock(elapsed)} / {clock(timeline.total)}</span>
   </div>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3">
   <p className="text-sm text-night-sky/70">{chosen.length} photos · {clock(timeline.total)} · Personal preview</p>
   <button className={control} onClick={()=>{setEditing(!editing);setPlaying(false);}}>{editing?"Done editing":"Edit photos"}</button>
  </div>
  {editing&&<div className="space-y-4 rounded-xl bg-white p-4 sm:p-6">
   <h2 className="text-xl font-semibold">Arrange photos</h2>
   <p className="text-sm text-night-sky/70">Move, remove or add photos. The timing pattern is fixed. Edits are local to this preview.</p>
   {chosen.map((p,i)=><div key={p.id} className="flex items-center gap-3 border-b border-night-sky/10 pb-3"><img loading="lazy" src={p.url} alt="" className="h-16 w-20 rounded-md object-cover"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{i+1}. {p.source}</p><p className="text-xs">{timeline.slides[i]?.seconds}s</p></div><button className="p-2" aria-label={"Move photo "+(i+1)+" up"} disabled={i===0} onClick={()=>move(i,-1)}>↑</button><button className="p-2" aria-label={"Move photo "+(i+1)+" down"} disabled={i===chosen.length-1} onClick={()=>move(i,1)}>↓</button><button className="p-2 text-coral" aria-label={"Remove photo "+(i+1)} onClick={()=>change(ids.filter(id=>id!==p.id))}>×</button></div>)}
   <h3 className="font-semibold">Add available photos</h3>
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{photos.filter(p=>!ids.includes(p.id)).map(p=><button key={p.id} disabled={ids.length>=MAX_PHOTOS} onClick={()=>change([...ids,p.id])} className="overflow-hidden rounded-lg border border-night-sky/10 text-left"><img loading="lazy" src={p.url} alt="" className="aspect-video w-full object-cover"/><span className="block p-2 text-sm">+ {p.source}</span></button>)}</div>
  </div>}
  <p className="text-sm text-night-sky/65">Soundtrack: First Light (original preview track). Shared saving, the music library and video sharing are not yet available.</p>
  <style jsx>{`.moment-photo{animation:moment-fade ease-out both}.moment-outro{animation:moment-brand 1.7s ease-out both}@keyframes moment-fade{from{opacity:.3;transform:scale(1.015)}to{opacity:1;transform:scale(1)}}@keyframes moment-brand{from{opacity:0;transform:scale(.95)}to{opacity:1;transform:scale(1)}}@media(prefers-reduced-motion:reduce){.moment-photo,.moment-outro{animation:none!important}}`}</style>
 </section>
}
