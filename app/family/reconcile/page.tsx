import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";
import ReconcileFamilyClient from "@/components/family/ReconcileFamilyClient";
import type { RecordHistory } from "@/lib/family/reconciliationReview";

export default async function ReconcileFamilyPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/family/reconcile");
 const [profileHref,connections,people,aliases,relations]=await Promise.all([
  getProfileNavHref(user.id),
  supabase.rpc("get_my_family_reconciliation_connections"),
  supabase.from("people").select("id,first_name,last_name,display_name,linked_user_id,birth_date,death_date,is_living,created_at,profile_photo_path,cover_photo_path,bio,notes,profile_summary").eq("created_by_user_id",user.id).order("display_name"),
  supabase.from("person_alternate_names").select("person_id,name").eq("created_by_user_id",user.id),
  supabase.from("family_relationships").select("person_id,related_person_id,relationship_type").eq("created_by_user_id",user.id),
 ]);
 const root=people.data?.find(person=>person.linked_user_id===user.id);
 // Fetch only counts for records in duplicate account groups; keep any notes and photos private to the server.
 const counts=new Map<string,number>();
 for(const p of people.data??[])if(p.linked_user_id&&p.linked_user_id!==user.id)counts.set(p.linked_user_id,(counts.get(p.linked_user_id)??0)+1);
 const duplicates=(people.data??[]).filter(p=>p.linked_user_id&&(counts.get(p.linked_user_id)??0)>1);
 const history:Record<string,RecordHistory>={};
 await Promise.all(duplicates.map(async p=>{
  const [events,memories,docs,photos,chats,memorials]=await Promise.all([
   supabase.from("person_life_events").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("created_by_user_id",user.id),
   supabase.from("journal_entry_people").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("tagged_by_user_id",user.id),
   supabase.from("person_documents").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("uploaded_by_user_id",user.id),
   supabase.from("person_profile_photos").select("id",{count:"exact",head:true}).eq("person_id",p.id).eq("uploaded_by_user_id",user.id),
   supabase.from("chat_thread_members").select("id",{count:"exact",head:true}).eq("person_id",p.id),
   supabase.from("memorial_people").select("*",{count:"exact",head:true}).eq("person_id",p.id)
  ]);
  history[p.id]={complete:![events,memories,docs,photos,chats,memorials].some(r=>r.error),
   relationships:(relations.data??[]).filter(r=>r.person_id===p.id||r.related_person_id===p.id).length,
   milestones:events.count??0,memories:memories.count??0,documents:docs.count??0,photos:(photos.count??0)+Number(!!p.profile_photo_path)+Number(!!p.cover_photo_path),chats:chats.count??0,memorials:memorials.count??0,
   aliases:(aliases.data??[]).filter(a=>a.person_id===p.id).length,hasNotes:!!(p.bio?.trim()||p.notes?.trim()||p.profile_summary?.trim()),hasBirthday:!!p.birth_date};
 }));
 const reviewPeople=(people.data??[]).map(({profile_photo_path,cover_photo_path,bio,notes,profile_summary,...p})=>p);
 return <AppShell active="tree" userEmail={user.email} profileHref={profileHref}>
  <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
   <Link href="/tree" className="text-sm font-medium text-night-sky underline underline-offset-4">← Back to family tree</Link>
   <h1 className="mt-4 text-3xl font-semibold text-night-sky sm:text-4xl">Link family profiles</h1><Link href="/family/merge" className="mt-3 inline-block text-sm font-semibold text-night-sky underline">Merge duplicate tree records</Link>
   <p className="mt-3 max-w-2xl leading-relaxed text-night-sky/75">Connect the family members already on LegacyLink to the people in your tree. Their shared profile details will stay up to date without replacing your memories or family history.</p>
   {connections.error||people.error||aliases.error||relations.error?<p role="alert" className="mt-6 rounded-xl border border-coral bg-white p-4">We couldn’t load your family connections. Please refresh to try again.</p>:!root?<p className="mt-6">Create your own family tree profile first. <Link href="/family" className="underline">Open family</Link></p>:<ReconcileFamilyClient userId={user.id} rootId={root.id} connections={connections.data??[]} people={reviewPeople} history={history} aliases={aliases.data??[]} relations={relations.data??[]}/>}
  </section>
 </AppShell>;
}
