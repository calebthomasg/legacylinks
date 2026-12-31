"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/utils/supabase/client";
import {renderMoment,type RenderedMoment} from "@/lib/moments/exportVideo";
import {SHARE_BUCKET,SHARE_EXPIRES_SECONDS,sharePath,type OwnMomentShare} from "@/lib/moments/shareTypes";

type Props={subjectId:string;scope:"person"|"account";version:number;name:string;photoUrls:string[];trackUrl:string|null;deceased:boolean;onClose:()=>void;copyFamilyLink:()=>Promise<void>};
const primary="rounded-full bg-sky px-5 py-2.5 text-sm font-semibold text-night-sky disabled:opacity-40";
const secondary="rounded-full border border-night-sky/20 px-4 py-2.5 text-sm font-semibold disabled:opacity-40";
function linkFor(id:string){return window.location.origin+"/shared/moments/"+id;}
export default function MemorySharePanel({subjectId,scope,version,name,photoUrls,trackUrl,deceased,onClose,copyFamilyLink}:Props){
 const router=useRouter(),controller=useRef<AbortController|null>(null);
 const cached=useRef<RenderedMoment|null>(null),dialog=useRef<HTMLDialogElement>(null);const [progress,setProgress]=useState<number|null>(null);
 const [caption,setCaption]=useState(deceased?"Remembering "+name:"Moments with "+name),[status,setStatus]=useState(""),[error,setError]=useState("");
 const [busy,setBusy]=useState(false),[posted,setPosted]=useState(false),[links,setLinks]=useState<OwnMomentShare[]>([]);
 const [retry,setRetry]=useState<string|null>(null);
 const [publicReady,setPublicReady]=useState(false);
 const [publicId,setPublicId]=useState<string|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{const d=dialog.current;d?.showModal();return()=>d?.close();},[]);
 async function refreshLinks(){
  const sb=createClient();const {data,error}=await sb.rpc("list_my_memory_exports",{p_subject:subjectId,p_scope:scope});
  if(!error&&Array.isArray(data)){setLinks(data);setPublicReady(true);}else {setPublicReady(false);setError("Public links are unavailable. Close and reopen sharing to retry.");}
 }
 useEffect(()=>{void refreshLinks();},[subjectId,scope]);
 async function run(destination:"feed"|"link"){
  if(busy)return;
  setBusy(true);setStatus("");setError("");
  const abort=new AbortController();controller.current=abort;
  try{
   if(!cached.current){setProgress(0);cached.current=await renderMoment(photoUrls,trackUrl,abort.signal,setProgress);}
   if(abort.signal.aborted)return;
   setProgress(null);setStatus(destination==="feed"?"Posting to your family feed…":"Creating your link…");
   if(destination==="feed")await postFeed(cached.current);else await publish(cached.current);
  }catch(e){setStatus("");if(!abort.signal.aborted)setError(e instanceof Error?e.message:"Please try again.");}
  finally{setProgress(null);controller.current=null;setBusy(false);}
 }
 async function shareLink(id:string){
  if(!navigator.share)return copy(id);
  try{await navigator.share({url:linkFor(id)});}catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))await copy(id);}
 }
 async function postFeed(rendered:RenderedMoment){
  const sb=createClient();let path:string|null=null;
  try{
   const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error("Please sign in again.");
   const verified=await sb.rpc("read_memory_moment",{subject_id:subjectId,subject_scope:scope});
   if(verified.error||verified.data?.version!==version)throw new Error("The family slideshow has changed. Reopen its latest version before sharing.");
   const id=crypto.randomUUID();path=user.id+"/"+id+"/"+crypto.randomUUID()+"."+rendered.extension;
   const upload=await sb.storage.from("home-feed-private").upload(path,rendered.video,{contentType:rendered.video.type,upsert:false,cacheControl:"60"});
   if(upload.error)throw new Error("Could not upload the video. Try again.");
   const {error:insertError}=await sb.from("home_feed_posts").insert({id,author_id:user.id,body:caption.trim().slice(0,2000),media_paths:[path],highlight_theme:null});
   if(insertError){const check=await sb.from("home_feed_posts").select("id").eq("id",id).maybeSingle();
    if(!check.error&&check.data?.id!==id){await sb.storage.from("home-feed-private").remove([path]);throw new Error("Could not publish the post. Try again.");}
    if(check.error)throw new Error("Could not verify the post. Check Home before retrying.");
   }
   setPosted(true);setStatus("Your memory is now posted to your family activity feed.");
  }catch(e){setStatus("");setError(e instanceof Error?e.message:"Could not share to the activity feed.");}finally{setBusy(false);}
 }
 async function publish(rendered:RenderedMoment){
  const sb=createClient();let paths:string[]=[];
  let attempted=false;
  try{
   const {data:{user}}=await sb.auth.getUser();if(!user)throw new Error("Please sign in again.");
   const id=crypto.randomUUID(),videoPath=sharePath(user.id,id,rendered.extension),posterPath=sharePath(user.id,id,"jpg");
   const bucket=sb.storage.from(SHARE_BUCKET);
   for(const [path,blob] of [[videoPath,rendered.video],[posterPath,rendered.poster]] as const){
    const result=await bucket.upload(path,blob,{contentType:blob.type,cacheControl:"0",upsert:false});
    if(result.error)throw new Error("Could not upload the public export. Try again.");paths.push(path);
   }
   const [video,poster]=await Promise.all([bucket.createSignedUrl(videoPath,SHARE_EXPIRES_SECONDS),bucket.createSignedUrl(posterPath,SHARE_EXPIRES_SECONDS)]);
   if(video.error||poster.error||!video.data?.signedUrl||!poster.data?.signedUrl)throw new Error("Could not create the video link.");
   attempted=true;
   const {data,error}=await sb.rpc("publish_memory_export",{p_id:id,p_subject:subjectId,p_scope:scope,p_version:version,p_mime:rendered.video.type,p_video_url:video.data.signedUrl,p_poster_url:poster.data.signedUrl});
   if(error||data!==id){
    const check=await sb.rpc("list_my_memory_exports",{p_subject:subjectId,p_scope:scope});
    if(!check.error&&Array.isArray(check.data)&&!check.data.some(s=>s.id===id)){await bucket.remove(paths);paths=[];throw new Error("Could not publish the link. Refresh the slideshow and try again.");}
    if(check.error)throw new Error("Could not confirm the link. Check your published links before retrying.");
   }
   setPublicId(id);setStatus("Your link is ready.");await refreshLinks();if(!navigator.share)await copy(id);
  }catch(e){if(!attempted&&paths.length)await sb.storage.from(SHARE_BUCKET).remove(paths);setError(e instanceof Error?e.message:"Could not publish the link.");}finally{setBusy(false);}
 }
 async function copy(id:string){
  try{await navigator.clipboard.writeText(linkFor(id));setStatus("Link copied.");}catch{setStatus("Copy this link: "+linkFor(id));}
 }
 async function revoke(id:string){
  if(busy||!window.confirm("Remove public access to this memory video? Copies already downloaded or uploaded elsewhere cannot be recalled."))return;
  setBusy(true);setError("");setStatus("");
  try{
   const sb=createClient();const {data,error}=await sb.rpc("revoke_memory_export",{p_id:id});
   if(error||!data?.videoPath||!data?.posterPath)throw new Error("Could not revoke this link.");
   const removed=await sb.storage.from(SHARE_BUCKET).remove([data.videoPath,data.posterPath]);
   if(publicId===id)setPublicId(null);if(removed.error){setRetry(id);throw new Error("Link disabled. Please retry removing the files.");}setRetry(null);
   setStatus("Public link revoked and export files removed.");if(publicId===id)setPublicId(null);
  }catch(e){setStatus("");setError(e instanceof Error?e.message:"Could not revoke this link.");}finally{await refreshLinks();setBusy(false);}
 }
 function facebook(id:string){window.open("https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(linkFor(id)),"_blank","noopener,noreferrer");}
 const active=links.filter(l=>!l.revokedAt&&Date.parse(l.expiresAt)>Date.now());
 const current=publicId??active.find(l=>l.version===version)?.id;
 return <dialog ref={dialog} aria-labelledby="share-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}} className="fixed inset-0 m-auto max-h-[92dvh] w-[min(92vw,430px)] overflow-auto rounded-xl bg-white p-6 text-night-sky backdrop:bg-night-sky/60">
 <div className="flex items-center justify-between"><h2 id="share-title" className="text-2xl font-semibold">Share this memory</h2><button type="button" disabled={busy} onClick={onClose} aria-label="Close sharing" className="h-10 w-10 text-2xl">×</button></div>
 {progress!==null?<div className="mt-4 space-y-3"><p role="status">Preparing your video… {progress}%</p><progress className="w-full accent-sky" value={progress} max={100}/><p className="text-sm">Keep this tab open for about the length of the slideshow.</p><button className={secondary} onClick={()=>controller.current?.abort()}>Cancel</button></div>:!busy&&<>
 <div className="my-4 space-y-3">
 <p className="text-sm">Anyone with the public link can watch and save this version. Only share photos you have permission to publish.</p>
 {current?<div className="flex flex-wrap gap-2"><button className={primary} onClick={()=>void shareLink(current)}>Share link</button><button className={secondary} onClick={()=>facebook(current)}>Facebook</button><button className={secondary} onClick={()=>void copy(current)}>Copy link</button></div>:<button disabled={!publicReady} className={primary} onClick={()=>void run("link")}>Create public link</button>}
 </div>
 <div className="space-y-3 border-t border-night-sky/10 pt-4">
 <button className="text-sm font-semibold underline" onClick={()=>void copyFamilyLink()}>Copy family-only link</button>
 {posted?<button className={secondary} onClick={()=>router.push("/dashboard")}>View activity feed</button>:<details><summary className="cursor-pointer text-sm font-semibold">Post to family activity feed</summary><textarea aria-label="Caption" className="my-3 w-full rounded-lg border p-3" maxLength={2000} value={caption} onChange={e=>setCaption(e.target.value)}/><button className={primary} onClick={()=>void run("feed")}>Post to connected family</button></details>}
 {active.length>0&&<details><summary className="cursor-pointer text-sm">Manage public links</summary>{active.map(link=><div key={link.id} className="mt-3 flex items-center justify-between gap-2 text-sm"><a className="underline" href={linkFor(link.id)} target="_blank" rel="noreferrer">Version {link.version} · expires {new Date(link.expiresAt).toLocaleDateString()}</a><button className="underline" onClick={()=>void revoke(link.id)}>Revoke</button></div>)}</details>}
 </div></>}
 {retry&&!busy&&<button className={secondary} onClick={()=>void revoke(retry)}>Retry removing files</button>}
 {status&&<p role="status" className="mt-4 break-words text-sm">{status}</p>}{error&&<p role="alert" className="mt-4 text-sm">{error}</p>}
 </dialog>;
}
