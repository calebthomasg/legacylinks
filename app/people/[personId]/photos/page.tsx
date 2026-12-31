import Link from "next/link";
import {notFound,redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import PersonGallery from "@/components/gallery/PersonGallery";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {thumbnailUrl} from "@/utils/images/thumbnail";
import {getPersonGalleryPhotos} from "@/lib/gallery/personGallery";

export default async function GalleryPage({params,searchParams}:{params:Promise<{personId:string}>;searchParams:Promise<{page?:string}>}){
 const {personId}=await params,{page}=await searchParams;
 const sb=await createClient();
 const {data:{user}}=await sb.auth.getUser();
 if(!user)redirect("/login?next="+encodeURIComponent("/people/"+personId+"/photos"));
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(personId))notFound();
 const [{data:person},profileHref,{data:viewer},{data:people}]=await Promise.all([
  sb.from("people").select("id,first_name,last_name,display_name").eq("id",personId).eq("created_by_user_id",user.id).maybeSingle(),
  getProfileNavHref(user.id),
  sb.from("profiles").select("first_name,last_name").eq("id",user.id).maybeSingle(),
  sb.from("people").select("id,first_name,last_name,display_name,birth_date").eq("created_by_user_id",user.id).order("first_name").limit(1000)
 ]);
 if(!person){const {data:mergedId}=await sb.rpc("resolve_my_merged_tree_person",{old_id:personId});if(typeof mergedId==="string"&&mergedId!==personId)redirect("/people/"+mergedId+"/photos");notFound();}
 const pageNumber=Math.max(1,Math.min(10000,Math.floor(Number(page)||1))),pageSize=36;
 const [direct,oldTags]=await Promise.all([
  getPersonGalleryPhotos(sb,user.id,personId,pageSize+1,(pageNumber-1)*pageSize),
  pageNumber===1?sb.from("journal_entry_people").select("journal_entry_id").eq("person_id",personId).eq("tagged_by_user_id",user.id).limit(150):Promise.resolve({data:[]})
 ]);
 const photos=direct.photos.slice(0,pageSize);
 const ids=photos.map(r=>r.id);
 const entryIds=[...new Set((oldTags.data??[]).map(r=>r.journal_entry_id))];
 const [tags,oldImages]=await Promise.all([
  ids.length?sb.from("person_gallery_face_tags").select("id,photo_id,person_id,x,y,width,height").in("photo_id",ids).eq("tagged_by_user_id",user.id):Promise.resolve({data:[],error:null}),
  entryIds.length?sb.from("journal_entry_images").select("id,storage_path,file_name").eq("user_id",user.id).in("journal_entry_id",entryIds).order("created_at",{ascending:false}).limit(100):Promise.resolve({data:[],error:null})
 ]);
 const choices=(people??[]).map(p=>({id:p.id,name:p.display_name||[p.first_name,p.last_name].filter(Boolean).join(" ")||"Family member",year:p.birth_date?.slice(0,4)??null}));
 const name=person.display_name||[person.first_name,person.last_name].filter(Boolean).join(" ")||"Family member";
 const viewerName=[viewer?.first_name,viewer?.last_name].filter(Boolean).join(" ")||"LegacyLink";
 return <AppShell active="tree" userName={viewerName} userEmail={user.email} profileHref={profileHref} contentClassName="bg-sand">
  <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
   <Link href={`/people/${personId}`} className="text-sm font-semibold text-night-sky/70 hover:underline">← Back to {name}’s profile</Link>
   <h1 className="home-welcome mt-5">{name}’s <em>photos.</em></h1>
   <PersonGallery viewerId={user.id} personId={personId} people={choices} error={direct.error||tags.error?.message} photos={photos.map(p=>({id:p.id,title:p.file_name,thumbnail:thumbnailUrl(user.id,"legacy-gallery-photos",p.storage_path,"tile")!,full:thumbnailUrl(user.id,"legacy-gallery-photos",p.storage_path,"cover")!,editable:true,tags:(tags.data??[]).filter(t=>t.photo_id===p.id).map(t=>({id:t.id,personId:t.person_id,x:Number(t.x),y:Number(t.y),width:Number(t.width),height:Number(t.height)}))}))} existing={(oldImages.data??[]).map(p=>({id:p.id,title:p.file_name||"Tagged photograph",thumbnail:thumbnailUrl(user.id,"journal-images",p.storage_path,"tile")!,full:thumbnailUrl(user.id,"journal-images",p.storage_path,"cover")!,editable:false,tags:[]}))}/>
   {(pageNumber>1||direct.photos.length>pageSize)&&<nav aria-label="Gallery pages" className="mt-5 flex justify-between">{pageNumber>1?<Link className="home-link" href={`?page=${pageNumber-1}`}>← Previous photos</Link>:<span/>}{direct.photos.length>pageSize&&<Link className="home-link" href={`?page=${pageNumber+1}`}>More photos →</Link>}</nav>}
  </main>
 </AppShell>
}
