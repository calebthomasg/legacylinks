"use client";
import {useRef,useState,type PointerEvent} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/utils/supabase/client";
import {faceRect,type FaceRect} from "@/lib/gallery/faceRect";
type PersonChoice={id:string;name:string;year:string|null};
type FaceTag=FaceRect & {id:string;personId:string};
type Photo={id:string;title:string;thumbnail:string;full:string;editable:boolean;tags:FaceTag[]};
const bucket="legacy-gallery-photos";
const button="rounded-full bg-sky px-5 py-2.5 text-sm font-semibold text-night-sky transition hover:brightness-95 disabled:opacity-50";
const secondary="rounded-full border border-night-sky/20 px-4 py-2 text-sm font-semibold hover:bg-night-sky/5 disabled:opacity-50";
const extension:Record<string,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/avif":"avif"};
const initialRect={x:.35,y:.3,width:.3,height:.3};
export default function PersonGallery({viewerId,personId,photos,existing,people,error}:{viewerId:string;personId:string;photos:Photo[];existing:Photo[];people:PersonChoice[];error?:string}){
 const router=useRouter(),input=useRef<HTMLInputElement>(null),dialog=useRef<HTMLDialogElement>(null),stage=useRef<HTMLDivElement>(null);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[progress,setProgress]=useState(""),[selected,setSelected]=useState<string|null>(null);
 const [tagging,setTagging]=useState(false),[rect,setRect]=useState<FaceRect>(initialRect),[tagPerson,setTagPerson]=useState(personId),[showTags,setShowTags]=useState(true);
 const start=useRef<{x:number;y:number}|null>(null);
 const photo=[...photos,...existing].find(p=>p.id===selected);
 const peopleMap=new Map(people.map(p=>[p.id,p.name]));
 async function upload(files:FileList|null){
  if(!files?.length||busy)return;setBusy(true);setMessage("");const sb=createClient(),valid=Array.from(files).slice(0,20);let count=0,failures:string[]=[];
  for(let i=0;i<valid.length;i++){
   const file=valid[i];setProgress(`Uploading ${i+1} of ${valid.length}…`);
   if(!extension[file.type]||file.size>20*1024*1024){failures.push(file.name+" (unsupported type or over 20 MB)");continue;}
   const path=viewerId+"/"+crypto.randomUUID()+"."+extension[file.type];
   const up=await sb.storage.from(bucket).upload(path,file,{contentType:file.type,upsert:false});
   if(up.error){failures.push(file.name);continue;}
   const row=await sb.from("person_gallery_photos").insert({uploaded_by_user_id:viewerId,person_id:personId,storage_path:path,file_name:file.name.slice(0,255)||"Photo"});
   if(row.error){await sb.storage.from(bucket).remove([path]);failures.push(file.name);continue;}count++;
  }
  setMessage((count?count+" photo"+(count===1?"":"s")+" added. ":"")+(failures.length?"Could not add "+failures.join(", ")+".":"")+(files.length>20?" Only the first 20 files were processed.":""));setBusy(false);setProgress("");if(input.current)input.current.value="";router.refresh();
 }
 function open(p:Photo){setSelected(p.id);setTagging(false);setShowTags(true);setMessage("");dialog.current?.showModal();}
 function close(){dialog.current?.close();setSelected(null);setTagging(false);start.current=null;}
 function point(e:PointerEvent<HTMLDivElement>){const b=stage.current!.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-b.left)/b.width)),y:Math.max(0,Math.min(1,(e.clientY-b.top)/b.height))};}
 function down(e:PointerEvent<HTMLDivElement>){if(!tagging||!stage.current)return;start.current=point(e);e.currentTarget.setPointerCapture(e.pointerId);setRect(faceRect(start.current.x,start.current.y,start.current.x+.015,start.current.y+.015));}
 function move(e:PointerEvent<HTMLDivElement>){if(!start.current||!tagging)return;const p=point(e);setRect(faceRect(start.current.x,start.current.y,p.x,p.y));}
 function up(e:PointerEvent<HTMLDivElement>){if(!start.current)return;const p=point(e),a=start.current;start.current=null;if(Math.abs(a.x-p.x)<.02&&Math.abs(a.y-p.y)<.02)setRect(faceRect(p.x-.1,p.y-.1,p.x+.1,p.y+.1));else setRect(faceRect(a.x,a.y,p.x,p.y));}
 async function saveTag(){if(!photo?.editable||!tagPerson||busy)return;setBusy(true);setMessage("");const {error}=await createClient().from("person_gallery_face_tags").insert({photo_id:photo.id,person_id:tagPerson,tagged_by_user_id:viewerId,...rect});setBusy(false);if(error){setMessage("Could not save this tag. Please try again.");return;}setTagging(false);setMessage("Face tag saved.");router.refresh();}
 async function removeTag(id:string){if(busy)return;setBusy(true);const {error}=await createClient().from("person_gallery_face_tags").delete().eq("id",id).eq("tagged_by_user_id",viewerId);setBusy(false);setMessage(error?"Could not remove this tag.":"Tag removed.");router.refresh();}
 function frameStyle(r:FaceRect){return {left:r.x*100+"%",top:r.y*100+"%",width:r.width*100+"%",height:r.height*100+"%"}}
 function tiles(items:Photo[]){return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">{items.map(p=><button key={p.id} type="button" onClick={()=>open(p)} className="group relative overflow-hidden rounded-lg bg-white text-left focus-visible:outline-2 focus-visible:outline-night-sky"><img src={p.thumbnail} alt={p.title} loading="lazy" decoding="async" width={480} height={480} className="aspect-square w-full object-cover transition group-hover:scale-[1.025]"/>{p.tags.length>0&&<span className="absolute bottom-2 right-2 rounded-md bg-night-sky/80 px-2 py-1 text-xs text-white">{p.tags.length} tagged</span>}</button>)}</div>}
 return <section className="space-y-6">
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="text-sm text-night-sky/70">Add photographs and tag family members directly.</div><button type="button" className={button} onClick={()=>input.current?.click()} disabled={busy||!!error}>+ Add photos</button><input ref={input} type="file" className="hidden" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e=>void upload(e.target.files)}/></div>
  {error&&<p role="alert" className="rounded-lg bg-coral/10 p-3 text-night-sky">The gallery could not load. Please refresh and try again.</p>}
  {(progress||message)&&!photo&&<p role="status" className="text-sm">{progress||message}</p>}
  {photos.length?tiles(photos):<div className="rounded-xl border border-night-sky/10 bg-white p-8 text-center"><h2 className="text-xl font-semibold">No gallery uploads yet</h2><p className="mt-2 text-sm text-night-sky/65">Add family photos to start building this collection.</p><button type="button" onClick={()=>input.current?.click()} className={button+" mt-4"} disabled={busy||!!error}>Add photos</button></div>}
  {existing.length>0&&<div className="space-y-3"><h2 className="text-xl font-semibold">Previously tagged photos</h2>{tiles(existing)}</div>}
  <dialog ref={dialog} onCancel={()=>{setSelected(null);setTagging(false);}} className="fixed inset-0 m-auto max-h-[95dvh] w-[min(96vw,860px)] overflow-auto rounded-xl bg-white p-4 text-night-sky shadow-xl backdrop:bg-night-sky/80 sm:p-6">
   {photo&&<div className="space-y-4">
    <div className="flex items-center justify-between gap-2"><h2 className="min-w-0 truncate text-lg font-semibold">Photo</h2><button type="button" aria-label="Close photo" className="h-10 w-10 rounded-full text-2xl hover:bg-night-sky/5" onClick={close}>×</button></div>
    <div className="flex justify-center overflow-hidden rounded-lg bg-night-sky p-1">
     <div ref={stage} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{start.current=null;}} className={`relative inline-block max-w-full ${tagging?"touch-none cursor-crosshair":""}`}>
      <img src={photo.full} alt={photo.title} draggable={false} className="block max-h-[58dvh] max-w-full select-none object-contain"/>
      {showTags&&photo.tags.map(tag=><div key={tag.id} className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.65)]" style={frameStyle(tag)}><span className="absolute left-0 top-full max-w-[170px] truncate rounded-b bg-night-sky/90 px-1.5 py-0.5 text-[11px] text-white">{peopleMap.get(tag.personId)||"Family member"}</span></div>)}
      {tagging&&<div style={frameStyle(rect)} className="pointer-events-none absolute border-2 border-sunshine bg-sunshine/10 shadow-[0_0_0_1px_rgba(0,0,0,.6)]"/>}
     </div>
    </div>
    <div className="flex flex-wrap items-center gap-2"><button className={secondary} onClick={()=>setShowTags(!showTags)} aria-pressed={showTags}>{showTags?"Hide tags":"Show tags"}</button>{photo.editable&&!tagging&&<button className={button} onClick={()=>{setTagging(true);setRect(initialRect);setTagPerson(personId);}}>Tag a person</button>}</div>
    {tagging&&<div className="space-y-3 rounded-lg bg-sand p-4"><p className="text-sm">Drag a frame around a face, or tap the face and adjust the frame.</p><label className="block text-sm font-semibold">Person in photo<select value={tagPerson} onChange={e=>setTagPerson(e.target.value)} className="mt-1 block w-full rounded-lg border border-night-sky/20 bg-white p-2.5">{people.map(p=><option key={p.id} value={p.id}>{p.name}{p.year?" ("+p.year+")":""}</option>)}</select></label>
     <div className="grid grid-cols-2 gap-2">{(["x","y","width","height"] as const).map(key=><label key={key} className="text-xs">{({x:"Horizontal position",y:"Vertical position",width:"Frame width",height:"Frame height"})[key]}<input type="range" className="block w-full accent-sky" min={key==="x"||key==="y"?0:.015} max={key==="x"?1-rect.width:key==="y"?1-rect.height:key==="width"?1-rect.x:1-rect.y} step=".005" value={rect[key]} onChange={e=>setRect(r=>({...r,[key]:Number(e.target.value)}))}/></label>)}</div>
     <div className="flex gap-2"><button type="button" className={button} disabled={busy||!tagPerson} onClick={()=>void saveTag()}>Save tag</button><button type="button" className={secondary} onClick={()=>setTagging(false)}>Cancel</button></div>
    </div>}
    {photo.tags.length>0&&<div className="flex flex-wrap gap-2">{photo.tags.map(tag=><span key={tag.id} className="flex items-center gap-2 rounded-md bg-sand px-3 py-1.5 text-sm">{peopleMap.get(tag.personId)||"Family member"}{photo.editable&&<button aria-label={"Remove tag for "+(peopleMap.get(tag.personId)||"family member")} onClick={()=>void removeTag(tag.id)} disabled={busy} className="px-1">×</button>}</span>)}</div>}
    {!photo.editable&&<p className="text-xs text-night-sky/60">Previously tagged photograph. Face tagging is available for direct gallery uploads.</p>}
    {message&&<p role="status" className="text-sm">{message}</p>}
   </div>}
  </dialog>
 </section>
}
