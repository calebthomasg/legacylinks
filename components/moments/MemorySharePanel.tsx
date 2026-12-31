"use client";
import {useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {createClient} from "@/utils/supabase/client";
import {renderMoment,type RenderedMoment} from "@/lib/moments/exportVideo";
import {SHARE_BUCKET,SHARE_EXPIRES_SECONDS,sharePath,type OwnMomentShare} from "@/lib/moments/shareTypes";

type Props={subjectId:string;scope:"person"|"account";version:number;name:string;photoUrls:string[];trackUrl:string|null;trackCredit:string|null;deceased:boolean};
const primary="rounded-full bg-sky px-5 py-2.5 text-sm font-semibold text-night-sky disabled:opacity-40";
const secondary="rounded-full border border-night-sky/20 px-4 py-2.5 text-sm font-semibold disabled:opacity-40";
function linkFor(id:string){return window.location.origin+"/shared/moments/"+id;}
export default function MemorySharePanel({subjectId,scope,version,name,photoUrls,trackUrl,trackCredit,deceased}:Props){
 const router=useRouter(),controller=useRef<AbortController|null>(null);
 const [rendered,setRendered]=useState<RenderedMoment|null>(null),[previewUrl,setPreviewUrl]=useState(""),[progress,setProgress]=useState<number|null>(null);
 const [caption,setCaption]=useState(deceased?"Remembering "+name:"Moments with "+name),[status,setStatus]=useState(""),[error,setError]=useState("");
 const [busy,setBusy]=useState(false),[consent,setConsent]=useState(false),[familyConsent,setFamilyConsent]=useState(false),[posted,setPosted]=useState(false),[links,setLinks]=useState<OwnMomentShare[]>([]);
 const [publicReady,setPublicReady]=useState(false);
 const [publicId,setPublicId]=useState<string|null>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{if(!rendered)return;const u=URL.createObjectURL(rendered.video);setPreviewUrl(u);return()=>URL.revokeObjectURL(u);},[rendered]);
 async function refreshLinks(){
  const sb=createClient();const {data,error}=await sb.rpc("list_my_memory_exports",{p_subject:subjectId,p_scope:scope});
  if(!error&&Array.isArray(data)){setLinks(data);setPublicReady(true);}else setPublicReady(false);
 }
 useEffect(()=>{void refreshLinks();},[subjectId,scope]);
 async function prepare(){
  if(busy||progress!==null)return;const abort=new AbortController();controller.current=abort;setProgress(0);setError("");setStatus("");
  try{setRendered(await renderMoment(photoUrls,trackUrl,abort.signal,setProgress,trackCredit));setStatus("Your video is ready to share.");}catch(e){setError(e instanceof Error?e.message:"Unable to prepare the video.");}finally{controller.current=null;setProgress(null);}
 }
 function download(){
  if(!rendered||!previewUrl)return;const a=document.createElement("a");a.href=previewUrl;a.download="LegacyLink-memory."+rendered.extension;a.click();
 }
 async function nativeShare(){
  if(!rendered)return;
  const file=new File([rendered.video],"LegacyLink-memory."+rendered.extension,{type:rendered.video.type});
  if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:"LegacyLink memory"});}catch(e){if(!(e instanceof DOMException&&e.name==="AbortError"))setError("Could not open sharing. Download the video instead.");}}else download();
 }
 async function postFeed(){
  if(!rendered||busy||posted||!familyConsent)return;setBusy(true);setError("");setStatus("");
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
  }catch(e){setError(e instanceof Error?e.message:"Could not share to the activity feed.");}finally{setBusy(false);}
 }
 async function publish(){
  if(!rendered||!consent||busy||!publicReady)return;setBusy(true);setError("");setStatus("");setPublicId(null);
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
   setPublicId(id);setConsent(false);setStatus("Public link created. Anyone with the link can view this video.");await refreshLinks();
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
   if(removed.error)throw new Error("Link revoked, but the video file could not be removed. Use Remove files again.");
   setStatus("Public link revoked and export files removed.");if(publicId===id)setPublicId(null);
  }catch(e){setError(e instanceof Error?e.message:"Could not revoke this link.");}finally{await refreshLinks();setBusy(false);}
 }
 function facebook(id:string){window.open("https://www.facebook.com/sharer/sharer.php?u="+encodeURIComponent(linkFor(id)),"_blank","noopener,noreferrer");}
 return <section className="space-y-4 rounded-xl bg-white p-4 sm:p-6" aria-label="Share memory slideshow">
  <h2 className="text-2xl font-semibold">Share this memory</h2>
  <p className="text-sm text-night-sky/70">Prepare one lightweight video of the saved family version. It includes the selected photos, soundtrack, transitions and LegacyLink ending.</p>
  {!rendered&&progress===null&&<button type="button" className={primary} onClick={()=>void prepare()}>Prepare video</button>}
  {progress!==null&&<div className="space-y-2"><div className="flex items-center justify-between"><span className="text-sm font-semibold">Preparing video… {progress}%</span><button type="button" className="text-sm underline" onClick={()=>controller.current?.abort()}>Cancel</button></div><progress className="h-2 w-full accent-sky" max={100} value={progress}/><p className="text-xs text-night-sky/70">Keep this tab open. Rendering takes about as long as the slideshow.</p></div>}
  {rendered&&<><video controls playsInline preload="none" src={previewUrl} className="aspect-video w-full rounded-lg bg-night-sky"/><p className="text-xs text-night-sky/65">{rendered.extension.toUpperCase()} · {(rendered.video.size/1024/1024).toFixed(1)} MB · {Math.round(rendered.duration)} seconds</p>
   <div className="space-y-3 border-t border-night-sky/10 pt-4">
    <h3 className="text-xl font-semibold">Family activity feed</h3>
    <label className="block text-sm font-medium">Caption<textarea className="mt-1 block w-full resize-none rounded-lg border border-night-sky/20 p-3" rows={2} maxLength={2000} value={caption} onChange={e=>setCaption(e.target.value)} disabled={busy||posted}/></label>
    <label className="flex gap-2 text-sm"><input type="checkbox" className="accent-sky" checked={familyConsent} disabled={busy||posted} onChange={e=>setFamilyConsent(e.target.checked)}/>I have permission to share these photos with my connected family.</label>
    <button type="button" className={primary} disabled={busy||posted||!familyConsent} onClick={()=>void postFeed()}>{posted?"Posted":busy?"Working…":"Post to activity feed"}</button>{posted&&<button type="button" className="ml-3 text-sm font-semibold underline" onClick={()=>router.push("/dashboard")}>View feed</button>}
   </div>
   <div className="space-y-3 border-t border-night-sky/10 pt-4">
    <h3 className="text-xl font-semibold">Share outside LegacyLink</h3>
    <p className="text-sm text-night-sky/70">Download the video to upload directly to Facebook or use your device’s sharing menu. {rendered.extension==="webm"?"This browser exported WebM; for Facebook, prepare an MP4 in a compatible browser.":""}</p>
    <div className="flex flex-wrap gap-2"><button type="button" className={secondary} onClick={download}>Download video</button><button type="button" className={secondary} disabled={!consent} onClick={()=>void nativeShare()}>Share video file</button></div>
    <label className="flex gap-2 text-sm"><input type="checkbox" className="accent-sky" checked={consent} disabled={busy} onChange={e=>setConsent(e.target.checked)}/>I have permission to share these photos and the soundtrack publicly.</label>
    {publicReady?<><p className="text-sm text-night-sky/70">Create a separate unlisted link, valid for up to one year. Anyone with the link can watch or download the rendered video. You can revoke the link later; copies people save or re-upload cannot be recalled.</p><button type="button" className={primary} disabled={busy||!consent} onClick={()=>void publish()}>{busy?"Working…":"Create public link"}</button></>:<p className="text-sm text-night-sky/70">Public-link creation is not available right now.</p>}
    {publicId&&<div className="rounded-lg bg-sand p-3"><a className="break-all text-sm underline" href={"/shared/moments/"+publicId} target="_blank" rel="noreferrer">Open public video</a><div className="mt-2 flex flex-wrap gap-2"><button type="button" className={secondary} onClick={()=>void copy(publicId)}>Copy link</button><button type="button" className={secondary} onClick={()=>facebook(publicId)}>Share to Facebook</button></div></div>}
   </div></>}
  {links.length>0&&<div className="space-y-2 border-t border-night-sky/10 pt-4"><h3 className="text-lg font-semibold">Your public links</h3>{links.map(link=>{const inactive=!!link.revokedAt||new Date(link.expiresAt)<=new Date();return <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand p-3 text-sm" key={link.id}><div><p className="font-semibold">Version {link.version}</p><p className="text-xs text-night-sky/70">{link.revokedAt?"Revoked":inactive?"Expired":"Expires "+new Date(link.expiresAt).toLocaleDateString()}</p></div><div className="flex flex-wrap gap-3">{!inactive&&<><a className="underline" href={"/shared/moments/"+link.id} target="_blank" rel="noreferrer">View</a><button type="button" className="underline" onClick={()=>void copy(link.id)}>Copy link</button><button type="button" className="underline" onClick={()=>facebook(link.id)}>Facebook</button></>}<button type="button" className="underline" disabled={busy} onClick={()=>void revoke(link.id)}>{link.revokedAt?"Remove files":"Revoke"}</button></div></div>})}</div>}
  {status&&<p role="status" className="break-words rounded-lg bg-sand p-3 text-sm">{status}</p>}{error&&<p role="alert" className="rounded-lg bg-coral/10 p-3 text-sm">{error}</p>}
 </section>;
}
