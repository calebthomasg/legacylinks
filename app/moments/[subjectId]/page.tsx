import {isMemoryPhotoPath} from "@/utils/images/imageFormats";
import {parseMemoryMoment} from "@/lib/moments/catalog";
import {getPersonGalleryPhotos} from "@/lib/gallery/personGallery";
import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {thumbnailUrl,type ThumbnailBucket} from "@/utils/images/thumbnail";
import MemorySlideshowClient,{type MomentPhoto} from "@/components/moments/MemorySlideshowClient";

export default async function MomentPage({params,searchParams}:{params:Promise<{subjectId:string}>;searchParams:Promise<{account?:string;occasion?:string;memorial?:string}>}){
 const {subjectId}=await params,query=await searchParams;
 const sb=await createClient();
 const {data:{user}}=await sb.auth.getUser();
 if(!user)redirect("/login?next="+encodeURIComponent("/moments/"+subjectId+(query.account==="1"?"?account=1":"")));
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(subjectId))notFound();
 const [{data:connections},profileHref,{data:viewer}]=await Promise.all([sb.rpc("chat_connected_user_ids"),getProfileNavHref(user.id),sb.from("profiles").select("first_name,last_name").eq("id",user.id).maybeSingle()]);
 const allowed=new Set<string>((connections??[]) as string[]);allowed.add(user.id);
 const accountMode=query.account==="1";
 const sharedResult=await sb.rpc("read_memory_moment",{subject_id:subjectId,subject_scope:accountMode?"account":"person"});
 const shared=parseMemoryMoment(sharedResult.data);

 let personId:string|null=null,accountId:string|null=null,name="Family member",personPhoto:string|null=null,deceased=query.memorial==="1";
 if(accountMode){
  if(!allowed.has(subjectId))notFound();
  accountId=subjectId;
  const {data:local}=await sb.from("people").select("id,profile_photo_path").eq("created_by_user_id",user.id).eq("linked_user_id",accountId).limit(1).maybeSingle();
  personId=local?.id??null;personPhoto=local?.profile_photo_path??null;
 }else{
  const {data:person}=await sb.from("people").select("id,linked_user_id,first_name,last_name,display_name,profile_photo_path,death_date,is_living").eq("id",subjectId).eq("created_by_user_id",user.id).maybeSingle();
  if(!person){
   if(!shared){const {data:mergedId}=await sb.rpc("resolve_my_merged_tree_person",{old_id:subjectId});if(typeof mergedId==="string"&&mergedId!==subjectId)redirect("/moments/"+mergedId);notFound();}
   name=shared.name;
  }else{
   personId=person.id;name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||name;
   personPhoto=person.profile_photo_path;deceased=person.is_living===false||Boolean(person.death_date);
   if(person.linked_user_id&&allowed.has(person.linked_user_id))accountId=person.linked_user_id;
  }
 }
 if(shared?.scope==="account"){accountId=shared.subjectId;deceased=false;}
 const [names,avatars,history,tags,posts,ownGallery]=await Promise.all([
  accountId?sb.rpc("read_chat_names",{user_ids:[accountId]}):Promise.resolve({data:[]}),
  accountId?sb.rpc("read_chat_profile_photos",{user_ids:[accountId]}):Promise.resolve({data:[]}),
  personId?sb.from("person_profile_photos").select("storage_path,source_storage_path").eq("person_id",personId).eq("uploaded_by_user_id",user.id).order("created_at",{ascending:false}).limit(24):Promise.resolve({data:[]}),
  personId?sb.from("journal_entry_people").select("journal_entry_id").eq("person_id",personId).eq("tagged_by_user_id",user.id).order("created_at",{ascending:false}).limit(80):Promise.resolve({data:[]}),
  accountId?sb.from("home_feed_posts").select("image_path,media_paths").eq("author_id",accountId).order("created_at",{ascending:false}).limit(60):Promise.resolve({data:[]}),
  sb.from("person_gallery_photos").select("storage_path").eq("uploaded_by_user_id",user.id).order("created_at",{ascending:false}).limit(100)
 ]);
 const account=(names.data??[])[0] as {first_name?:string;last_name?:string}|undefined;
 if(account)name=[account.first_name,account.last_name].filter(Boolean).join(" ")||name;
 const tagIds=[...new Set((tags.data??[]).map(t=>t.journal_entry_id))];
 const images=tagIds.length?await sb.from("journal_entry_images").select("storage_path").eq("user_id",user.id).in("journal_entry_id",tagIds).order("created_at",{ascending:false}).limit(100):{data:[]};
 const direct=personId?await getPersonGalleryPhotos(sb,user.id,personId,100):{photos:[]};
 const photos:MomentPhoto[]=[],seen=new Set<string>(),defaultIds:string[]=[];
 const galleryBuckets=new Set(["legacy-gallery-photos","journal-images","person-photos","home-feed-private"]);
 function add(bucket:ThumbnailBucket,path:string|null|undefined,source:string,automatic=true){
  if(!galleryBuckets.has(bucket)||!path||photos.length>=240||!isMemoryPhotoPath(path))return;
  const id=bucket+":"+path;if(seen.has(id))return;
  const url=thumbnailUrl(user!.id,bucket,path,"cover");if(!url)return;
  seen.add(id);photos.push({id,url,source});if(automatic)defaultIds.push(id);
 }
 // A published version is read first and preserves the exact saved order.
 for(const p of shared?.photos??[])add(p.bucket as ThumbnailBucket,p.path,"Shared slideshow photo",false);
 // Images only, no journal text or private account gallery access.
 for(const p of direct.photos)add("legacy-gallery-photos",p.storage_path,"Profile gallery photo");
 for(const p of images.data??[])add("journal-images",p.storage_path,"Tagged photograph");
 for(const p of (posts.data??[]) as {image_path:string|null;media_paths?:string[]}[])for(const path of [...(p.media_paths??[]),p.image_path])add("home-feed-private",path,"Shared family photo");
 const avatar=(avatars.data??[])[0] as {photo_path?:string}|undefined;
 const originals=new Map((history.data??[]).map(p=>[p.storage_path,p.source_storage_path||p.storage_path]));
 add("person-photos",avatar?.photo_path?(originals.get(avatar.photo_path)??avatar.photo_path):null,"Current profile photo");add("person-photos",personPhoto?(originals.get(personPhoto)??personPhoto):null,"Tree profile photo");
 for(const p of history.data??[])add("person-photos",p.source_storage_path||p.storage_path,"Profile photo history");
 for(const p of ownGallery.data??[])add("legacy-gallery-photos",p.storage_path,"From your photo gallery",false);
 const viewerName=[viewer?.first_name,viewer?.last_name].filter(Boolean).join(" ")||"LegacyLink";
 return <AppShell active="home" userName={viewerName} userEmail={user.email} profileHref={profileHref} contentClassName="bg-sand">
  <main className="mx-auto max-w-5xl px-4 py-7 sm:px-8">
   <Link href="/dashboard" className="text-sm font-semibold text-night-sky/70 hover:underline">← Back to Home</Link>
   <h1 className="home-welcome mt-5">{query.occasion==="remembrance"?<>Remembering <em>{name}</em></>:query.occasion==="birthday"&&deceased?<>Remembering <em>{name}</em> on their birthday.</>:<>Moments with <em>{name}.</em></>}</h1>
   {sharedResult.error&&<p role="alert" className="mb-4 text-sm text-coral">Shared saving is temporarily unavailable. You can still preview the photos.</p>}
   <MemorySlideshowClient name={name} photos={photos} defaultIds={defaultIds} shared={shared} occasion={query.occasion} deceased={deceased}/>
  </main>
 </AppShell>
}
