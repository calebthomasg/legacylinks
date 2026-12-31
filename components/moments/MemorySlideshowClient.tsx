"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import MemorySharePanel from "./MemorySharePanel";
import {createClient} from "@/utils/supabase/client";
import {MOMENT_TRACKS,momentTrack,momentTrackCredit,parseMemoryMoment,photoRef,type SharedMemoryMoment,type MomentTrackId} from "@/lib/moments/catalog";
import {DEFAULT_PHOTOS,MAX_PHOTOS,makeTimeline,momentFrameAt} from "@/lib/moments/timeline";
export type MomentPhoto={id:string;url:string;source:string};
const clock=(n:number)=>Math.floor(n/60)+":"+String(Math.floor(n%60)).padStart(2,"0");
export default function MemorySlideshowClient({name,photos,defaultIds,shared,occasion,deceased}:{name:string;photos:MomentPhoto[];defaultIds:string[];shared:SharedMemoryMoment|null;occasion?:string;deceased:boolean}){
 const initialIds=()=>shared?.version?shared.photos.map(p=>p.bucket+":"+p.path).filter(id=>photos.some(p=>p.id===id)):defaultIds.slice(0,DEFAULT_PHOTOS);
 const [ids,setIds]=useState(initialIds),[savedIds,setSavedIds]=useState(initialIds);
 const [version,setVersion]=useState(shared?.version??0),[trackId,setTrackId]=useState<MomentTrackId>(momentTrack(shared?.trackId).id),[savedTrack,setSavedTrack]=useState<MomentTrackId>(momentTrack(shared?.trackId).id);
 const [sharing,setSharing]=useState(false);
 const [saving,setSaving]=useState(false),[saveMessage,setSaveMessage]=useState(""),[conflict,setConflict]=useState(false);
 const track=momentTrack(trackId),credit=momentTrackCredit(trackId),dirty=version===0||trackId!==savedTrack||JSON.stringify(ids)!==JSON.stringify(savedIds);
 const [updatedAt,setUpdatedAt]=useState(shared?.updatedAt);
 const auditionRef=useRef<HTMLAudioElement>(null);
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
 useEffect(()=>{const a=audioRef.current;if(!a)return;if(!playing||!music||!track.src)a.pause();else{if(Number.isFinite(a.duration)&&a.duration>0)a.currentTime=elapsedRef.current%a.duration;void a.play().catch(()=>{});}},[playing,music,track.src]);
 function start(){auditionRef.current?.pause();if(elapsed>=timeline.total)seek(0);if(music&&track.src){const a=audioRef.current;if(a){a.volume=.85;void a.play().catch(()=>{});}}setPlaying(true);}
 function change(nextIds:string[]){if(saving)return;setPlaying(false);seek(0);setIds(nextIds);setSaveMessage("");}
 function move(i:number,delta:number){const copy=[...ids];const to=i+delta;if(to<0||to>=copy.length)return;[copy[i],copy[to]]=[copy[to],copy[i]];change(copy);}
 function chooseTrack(id:MomentTrackId){if(saving)return;setPlaying(false);auditionRef.current?.pause();setTrackId(id);setMusic(id!=="none");setSaveMessage("");}
 async function saveForFamily(){
  if(!shared||saving||conflict||!chosen.length)return;
  const refs=ids.map(photoRef);if(refs.some(ref=>!ref)){setSaveMessage("A selected photo is unavailable.");return;}
  setPlaying(false);auditionRef.current?.pause();setSaving(true);setSaveMessage("");
  try{
   const {data,error}=await createClient().rpc("save_memory_moment",{subject_id:shared.subjectId,subject_scope:shared.scope,expected_version:version,track_id:trackId,photos:refs});
   if(error){if(error.code==="40001"){setConflict(true);setSaveMessage("Another family member saved an update. Reload the latest version before editing again.");}else setSaveMessage("Could not save. A photo may no longer be available or yours to share. Your edits are still here.");return;}
   const result=parseMemoryMoment(data);if(!result||result.version<=version){setSaveMessage("The save could not be verified. Reload to check the latest version.");setConflict(true);return;}
   setVersion(result.version);setSavedIds([...ids]);setSavedTrack(trackId);setUpdatedAt(result.updatedAt);setSaveMessage("Saved for family. The next viewer will see this version.");setEditing(false);
  }catch{setSaveMessage("Could not connect to save your slideshow. Your edits are still here.");}finally{setSaving(false);}
 }
 async function copyFamilyLink(){
  if(!shared||version<1)return;
  const url=new URL("/moments/"+shared.subjectId,window.location.origin);
  if(shared.scope==="account")url.searchParams.set("account","1");
  if(occasion)url.searchParams.set("occasion",occasion);if(deceased)url.searchParams.set("memorial","1");
  try{await navigator.clipboard.writeText(url.toString());setSaveMessage("Family link copied. Only confirmed family can view it.");setSharing(false);}catch{setSaveMessage("Copy this family link: "+url.toString());setSharing(false);}
 }
 const control="rounded-full bg-sky px-5 py-2.5 font-semibold text-night-sky hover:brightness-95 disabled:opacity-40";
 return <section className="space-y-5">
  <audio ref={audioRef} src={track.src??undefined} preload="none" loop/>
  <div className="overflow-hidden rounded-xl bg-night-sky text-white">
   <div className="moment-stage relative isolate aspect-video w-full overflow-hidden bg-night-sky">
    {previous&&visual.opacity<1&&<div key={previous.photo.id} className="moment-layer" aria-hidden="true"><img src={previous.photo.url} alt="" className="moment-photo" style={{transform:"scale(1)"}}/></div>}
    {slide&&<div key={slide.photo.id} className="moment-layer" style={{opacity:reducedMotion?1:visual.opacity}}><img src={slide.photo.url} alt={"Photo of "+name} className="moment-photo" style={{transform:`scale(${reducedMotion?1:visual.scale})`}}/></div>}
    {outro&&<div className="moment-layer moment-outro" style={{opacity:reducedMotion?1:visual.opacity}}><img src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" className="w-52 max-w-[70%] sm:w-72" style={{transform:`scale(${reducedMotion?1:visual.logoScale})`}}/></div>}
    {!chosen.length&&<div className="absolute inset-0 grid place-items-center"><p className="max-w-xs px-4 text-center">No available photos yet. Add and tag photos to create a memory slideshow.</p></div>}
    {!playing&&chosen.length>0&&!outro&&<button type="button" aria-label="Play slideshow" onClick={start} className="absolute left-1/2 top-1/2 z-10 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-2xl text-night-sky shadow !p-0 !flex !items-center !justify-center !leading-none"><svg aria-hidden="true" width="26" height="26" viewBox="0 0 24 24" fill="currentColor" className="block shrink-0"><path d="M6.6 4.7Q6.6 3 8.1 3.85L21 11.15Q22.5 12 21 12.85L8.1 20.15Q6.6 21 6.6 19.3Z"/></svg></button>}
   </div>
   <div className="flex flex-wrap items-center gap-3 px-4 py-4">
    <button type="button" className={control} disabled={!chosen.length} onClick={()=>playing?setPlaying(false):start()}>{playing?"Pause":outro?"Replay":"Play"}</button>
    <input aria-label="Slideshow position" type="range" min={0} max={timeline.total||1} step=".1" value={elapsed} disabled={!chosen.length} onChange={e=>seek(Number(e.target.value))} className="min-w-20 flex-1 accent-sky"/>
    <button type="button" aria-pressed={music&&!!track.src} disabled={!track.src} onClick={()=>setMusic(!music)} className="rounded-full px-3 py-2 text-sm font-semibold hover:bg-white/10">{music&&track.src?"Music on":"Music off"}</button>
    <span className="text-xs tabular-nums">{clock(elapsed)} / {clock(timeline.total)}</span>
   </div>
  </div>
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><p className="text-sm text-night-sky/70">{chosen.length} photos · {clock(timeline.total)} · {track.title}</p>{credit&&<p className="mt-1 text-xs text-night-sky/65">Music: {credit}</p>}<p className="mt-1 text-xs text-night-sky/65">{version>0?(dirty?"Unsaved changes":`Family version ${version}`):"Not yet saved for family"}{updatedAt&&!dirty?" · Updated "+new Date(updatedAt).toLocaleDateString():""}</p></div>
   <div className="flex flex-wrap gap-2"><button className="rounded-full border border-night-sky/20 px-4 py-2.5 text-sm font-semibold" onClick={()=>{setEditing(!editing);setSharing(false);setPlaying(false);auditionRef.current?.pause();}} disabled={saving}>{editing?"Done editing":"Edit slideshow"}</button>
   {shared&&<button className={control} disabled={saving||!dirty||!chosen.length||conflict} onClick={()=>void saveForFamily()}>{saving?"Saving…":"Save for family"}</button>}

   {shared&&<button className={control} disabled={dirty||!chosen.length||saving||conflict||editing} onClick={()=>{setPlaying(false);auditionRef.current?.pause();setSharing(!sharing);}}>Share</button>}</div>
  </div>
  {saveMessage&&<div role="status" className="rounded-lg bg-white p-3 text-sm text-night-sky">{saveMessage}{conflict&&<button className="ml-2 font-semibold underline" onClick={()=>window.location.reload()}>Reload latest (discard draft)</button>}</div>}
  {sharing&&!dirty&&shared&&version>0&&!editing&&<MemorySharePanel key={shared.scope+":"+shared.subjectId+":"+version} subjectId={shared.subjectId} scope={shared.scope} version={version} name={name} photoUrls={chosen.map(p=>p.url)} trackUrl={track.src} deceased={deceased} onClose={()=>setSharing(false)} copyFamilyLink={copyFamilyLink}/>}
  {editing&&<div className="space-y-4 rounded-xl bg-white p-4 sm:p-6">
   <h2 className="text-xl font-semibold">Soundtrack</h2>
   <div className="grid gap-2 sm:grid-cols-2">{MOMENT_TRACKS.map(t=><button type="button" key={t.id} aria-pressed={trackId===t.id} disabled={saving} onClick={()=>chooseTrack(t.id)} className={`rounded-lg border p-3 text-left transition ${trackId===t.id?"border-night-sky bg-sunshine/30":"border-night-sky/10 hover:bg-sand"}`}><span className="block font-semibold">{t.title}</span><span className="block text-sm text-night-sky/70">{t.mood}</span><span className="block text-xs text-night-sky/65">{t.artist?"By "+t.artist+" · ":""}{t.description}{t.seconds?" · "+clock(t.seconds):""}</span></button>)}</div>
   {track.src&&<div className="space-y-1"><audio ref={auditionRef} controls preload="none" src={track.src} className="w-full" onPlay={()=>setPlaying(false)}/>{credit&&<p className="text-xs text-night-sky/65">Original track: {credit}</p>}</div>}
   <h2 className="pt-3 text-xl font-semibold">Arrange photos</h2>
   <p className="text-sm text-night-sky/70">Move, remove or add photos. The timing pattern stays fixed.</p>
   {chosen.map((p,i)=><div key={p.id} className="flex items-center gap-3 border-b border-night-sky/10 pb-3"><img loading="lazy" src={p.url} alt="" className="h-16 w-20 rounded-md object-cover"/><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{i+1}. {p.source}</p><p className="text-xs">{timeline.slides[i]?.seconds}s</p></div><button className="p-2" aria-label={"Move photo "+(i+1)+" up"} disabled={saving||i===0} onClick={()=>move(i,-1)}>↑</button><button className="p-2" aria-label={"Move photo "+(i+1)+" down"} disabled={saving||i===chosen.length-1} onClick={()=>move(i,1)}>↓</button><button className="p-2 text-coral" aria-label={"Remove photo "+(i+1)} disabled={saving} onClick={()=>change(ids.filter(id=>id!==p.id))}>×</button></div>)}
   <h3 className="font-semibold">Add available photos</h3>
   <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{photos.filter(p=>!ids.includes(p.id)).map(p=><button key={p.id} disabled={saving||ids.length>=MAX_PHOTOS} onClick={()=>change([...ids,p.id])} className="overflow-hidden rounded-lg border border-night-sky/10 text-left"><img loading="lazy" src={p.url} alt="" className="aspect-video w-full object-cover"/><span className="block p-2 text-sm">+ {p.source}</span></button>)}</div>
   {shared&&<div className="flex flex-wrap items-center justify-between gap-3 border-t border-night-sky/10 pt-4"><p className="text-sm text-night-sky/70">Saving shares the selected photographs and soundtrack with confirmed family members. It does not publish them publicly.</p><button className={control} disabled={saving||!dirty||!chosen.length||conflict} onClick={()=>void saveForFamily()}>{saving?"Saving…":"Save for family"}</button></div>}
  </div>}
  {!editing&&dirty&&shared&&<p className="text-sm text-night-sky/65">Save for family to make the selected images and soundtrack available to confirmed family members.</p>}
  <style jsx>{`
   .moment-stage{height:auto;min-width:0;min-height:0;aspect-ratio:16/9}
   .moment-layer{position:absolute;inset:0;display:grid;place-items:center;overflow:hidden;background:var(--moment-bg,#10213f)}
   .moment-photo{position:absolute;inset:0;display:block;width:100%;height:100%;max-width:100%;max-height:100%;object-fit:contain;object-position:center;transform-origin:center;will-change:transform}
   .moment-outro{background:#fff}
  `}</style>
 </section>
}
