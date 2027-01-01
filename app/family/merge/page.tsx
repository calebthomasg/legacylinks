import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {thumbnailUrl} from "@/utils/images/thumbnail";
import {displayName,findDuplicates} from "@/lib/family/matching";
import MergePeopleClient from "@/components/family/MergePeopleClient";
import type {RecordHistory} from "@/lib/family/reconciliationReview";

export default async function MergeFamilyPage({searchParams}:{searchParams:Promise<{a?:string;b?:string}>}){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/family/merge");
 const [params,profileHref,people,aliases,relations]=await Promise.all([searchParams,getProfileNavHref(user.id),
 supabase.from("people").select("id,first_name,last_name,display_name,linked_user_id,birth_date,death_date,is_living,created_at,updated_at,profile_photo_path,cover_photo_path,bio,notes,profile_summary").eq("created_by_user_id",user.id).is("merged_into_person_id",null),
 supabase.from("person_alternate_names").select("person_id,name").eq("created_by_user_id",user.id),
 supabase.from("family_relationships").select("person_id,related_person_id,relationship_type").eq("created_by_user_id",user.id)]);
 const owned=(people.data??[]).filter(p=>p.linked_user_id!==user.id);
 const pair=[owned.find(p=>p.id===params.a),owned.find(p=>p.id===params.b)];
 const valid=pair[0]&&pair[1]&&pair[0].id!==pair[1].id&&(!(pair[0].linked_user_id&&pair[1].linked_user_id)||pair[0].linked_user_id===pair[1].linked_user_id)&&(displayName(pair[0]).trim().toLowerCase()===displayName(pair[1]).trim().toLowerCase()||!!pair[0].linked_user_id&&pair[0].linked_user_id===pair[1].linked_user_id);
 const pairs=findDuplicates(owned,aliases.data??[]).filter(({left,right})=>displayName(left).trim().toLowerCase()===displayName(right).trim().toLowerCase()||!!left.linked_user_id&&left.linked_user_id===right.linked_user_id);
 const records=valid?await Promise.all(pair.map(async p=>{
  if(!p)throw new Error("Missing person");
  const [events,memories,docs,photos,chats,memorials,livePhoto]=await Promise.all([
   supabase.from("person_life_events").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("created_by_user_id",user.id),
   supabase.from("journal_entry_people").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("tagged_by_user_id",user.id),
   supabase.from("person_documents").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("uploaded_by_user_id",user.id),
   supabase.from("person_profile_photos").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("uploaded_by_user_id",user.id),
   supabase.from("chat_thread_members").select("id",{count:"exact",head:true}).eq("person_id",p.id),
   supabase.from("memorial_people").select("*",{count:"exact",head:true}).eq("person_id",p.id),
   p.linked_user_id?supabase.rpc("read_chat_profile_photos",{user_ids:[p.linked_user_id]}):Promise.resolve({data:[]})
  ]);
  const history:RecordHistory={complete:![events,memories,docs,photos,chats,memorials,relations,aliases].some(r=>r.error),relationships:(relations.data??[]).filter(r=>r.person_id===p.id||r.related_person_id===p.id).length,milestones:events.count??0,memories:memories.count??0,documents:docs.count??0,photos:(photos.count??0)+Number(!!p.profile_photo_path)+Number(!!p.cover_photo_path),chats:chats.count??0,memorials:memorials.count??0,aliases:(aliases.data??[]).filter(a=>a.person_id===p.id).length,hasNotes:!!(p.bio?.trim()||p.notes?.trim()||p.profile_summary?.trim()),hasBirthday:!!p.birth_date};
  const path=livePhoto.data?.[0]?.photo_path??p.profile_photo_path;
  return {id:p.id,name:displayName(p),linked:!!p.linked_user_id,birthDate:p.birth_date,created_at:p.created_at,updated_at:p.updated_at,photo:thumbnailUrl(user.id,"person-photos",path,"avatar"),history};
 })):null;
 return <AppShell active="tree" userEmail={user.email} profileHref={profileHref}><section className="mx-auto max-w-4xl px-4 py-7 sm:px-6 sm:py-10">
  <Link href="/tree" className="text-sm font-medium text-night-sky underline">← Back to family tree</Link>
  <h1 className="mt-4 text-3xl font-semibold text-night-sky sm:text-4xl">Merge duplicate profiles</h1>
  <p className="mt-2 max-w-2xl text-night-sky/75">Keep one person in your tree. Their connected account, family relationships, memories and other records will be combined, and the original record will be archived for recovery.</p>
  {people.error||aliases.error||relations.error?<p role="alert" className="mt-5">Couldn’t load the tree records. Refresh to try again.</p>:records&&records.length===2?<MergePeopleClient records={records}/>:<div className="mt-6 space-y-3">{(params.a||params.b)&&<p role="status" className="mb-4 text-sm">That pair is no longer available. Choose another pair below.</p>}{pairs.length?pairs.map(({left,right,reason})=><Link key={left.id+right.id} href={"/family/merge?"+new URLSearchParams({a:left.id,b:right.id})} className="flex items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm"><span><span className="block font-semibold text-night-sky">{displayName(left)} · {displayName(right)}</span><span className="text-sm text-night-sky/65">{reason}</span></span><span className="text-sm font-semibold text-night-sky underline">Review merge</span></Link>):<div className="rounded-xl bg-white p-5">No matching duplicate profiles were found.</div>}</div>}
 </section></AppShell>;
}
