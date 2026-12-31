"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {DEFAULT_PHOTOS,MAX_PHOTOS,makeTimeline,momentFrameAt} from "@/lib/moments/timeline";
export type MomentPhoto={id:string;url:string;source:string};
const clock=(n:number)=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
export default function MemorySlideshowClient({name,photos}:{name:string;photos:MomentPhoto[]}){
 const [ids,setIds]=useState(()=>photos.slice(0,DEFAULT_PHOTOS).map(p=>p.id));
 const chosen=useMemo(()=>ids.flatMap(id=>photos.find(p=>p.id===id)??[]),[ids,photos]);
 const timeline=useMemo(()=>makeTimeline(chosen),[chosen]);
 const [elapsed,setElapsed]=useState(0),[playing,setPlaying]=useState(false),[editing,setEditing]=useState(false);
 const elapsedRef=useRef(0),audioRef=useRef<HTMLAudioElement>(null);
 const [music,setMusic]=useState(true);
 const visual=momentFrameAt(timeline,elapsed),index=visual.index,slide=timeline.slides[index],previous=timeline.slides[visual.previousIndex];
 const outro=visual.outro;
 const upcomingUrls=outro?"":timeline.slides.slice(Math.max(0,index+1),Math.max(0,index+1)+2).map(s=>s.photo.url).join("\n");
 const [reducedMotion,setReducedMotion]=useState(false);
 useEffect(()=>{const mq=window.matchMedia("(prefers-reduced-motion: reduce)");const update=()=>setReducedMotion(mq.matches);update();mq.addEventListener("change",update);return()=>mq.removeEventListener("change",update);},[]);
 function seek(t:number){const value=Math.max(0,Math.min(t,timeline.total));elapsedRef.current=value;setElapsed(value);const a=audioRef.current;if(a&&Number.isFinite(a.duration)&&a.duration>0)a.currentTime=value%a.duration;}
 useEffect(()=>{if(!playing)return;let frame=0,last=performance.now();function tick(now:number){const value=Math.min(timeline.total,elapsedRef.current+(now-last)/1000);last=now;elapsedRef.current=value;setElapsed(value);if(audioRef.current)audioRef.current.volume=Math.max(0,Math.min(.85,(timeline.total-value)/2*.85));if(value>=timeline.total){setPlaying(false);return;}frame=requestAnimationFrame(tick);}frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[playing,timeline.total]);
 useEffect(()=>{for(const url of upcomingUrls.split("\n").filter(Boolean)){const image=new Image();image.src=url;void image.decode().catch(()=>{});}},[upcomingUrls]);
 useEffect(()=>{const a=audioRef.current;if(!a)return;if(!playing||!music)a.pause();else{if(Number.isFinite(a.duration)&&a.duration>0)a.currentTime=elapsedRef.current%a.duration;void a.play().catch(()=>{});}},[playing,music]);
 function start(){if(elapsed>=timeline.total)seek(0);if(music){const a=audioRef.current;if(a){a.volume=.85;void a.play().catch(()=>{});}}setPlaying(true);}
 function change(nextIds:string[]){setPlaying(false);seek(0);setIds(nextIds);}
 function move(i:number,delta:number){const copy=[...ids];const to=i+delta;if(to<0||to>=copy.length)return;[copy[i],copy[to]]=[copy[to],copy[i]];change(copy);}
 const control="rounded-full bg-sky px-5 py-2.5 font-semibold text-night-sky hover:brightness-95 disabled:opacity-40";
 return <section className="space-y-5">
  <audio ref={audioRef} src="/audio/moments/first-light-preview.mp3" preload="none" loop/>
  <div className="overflow-hidden rounded-xl bg-night-sky text-white">
   <div className="moment-stage relative isolate aspect-video w-full overflow-hidden bg-night-sky">
    {previous&&visual.opacity<1&&<div key={previous.photo.id} className="moment-layer" aria-hidden="true"><img src={previous.photo.url} alt="" className="moment-photo" style={{transform:"scale(1)"}}/></div>}
    {slide&&<div key={slide.photo.id} className="moment-layer" style={{opacity:reducedMotion?1:visual.opacity}}><img src={slide.photo.url} alt={"Photo of "+name} className="moment-photo" style={{transform:`scale(${reducedMotion?1:visual.scale})`}}/></div>}
    {outro&&<div className="moment-layer moment-outro" style={{opacity:reducedMotion?1:visual.opacity}}><img src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" className="w-52 max-w-[70%] sm:w-72" style={{transform:`scale(${reducedMotion?1:visual.logoScale})`}}/></div>}
    {!chosen.length&&<div className="absolute inset-0 grid place-items-center"><p className="max-w-xs px-4 text-center">No available photos yet. Add and tag photos to create a memory slideshow.</p></div>}
    {!playing&&chosen.length>0&&!outro&&<button type="button" aria-label="Play slideshow" onClick={start} className="absolute left-1/2 top-1/2 z-10 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-2xl text-night-sky shadow">▶</button>}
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
  <style jsx>{`
   .moment-stage{height:auto;min-width:0;min-height:0;aspect-ratio:16/9}
   .moment-layer{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;background:var(--moment-bg,#10213f)}
   .moment-photo{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;object-position:center;transform-origin:center;will-change:transform}
   .moment-outro{background:#fff}
  `}</style>
 </section>
}
