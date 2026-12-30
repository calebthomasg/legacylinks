import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";
import ReconcileFamilyClient from "@/components/family/ReconcileFamilyClient";

export default async function ReconcileFamilyPage(){
 const supabase=await createClient();
 const {data:{user}}=await supabase.auth.getUser();
 if(!user)redirect("/login?next=/family/reconcile");
 const [profileHref,connections,people,aliases,relations]=await Promise.all([
  getProfileNavHref(user.id),
  supabase.rpc("get_my_family_reconciliation_connections"),
  supabase.from("people").select("id,first_name,last_name,display_name,linked_user_id,birth_date,death_date,is_living").eq("created_by_user_id",user.id).order("display_name"),
  supabase.from("person_alternate_names").select("person_id,name").eq("created_by_user_id",user.id),
  supabase.from("family_relationships").select("person_id,related_person_id,relationship_type").eq("created_by_user_id",user.id),
 ]);
 const root=people.data?.find(person=>person.linked_user_id===user.id);
 return <AppShell active="tree" userEmail={user.email} profileHref={profileHref}>
  <section className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-10">
   <Link href="/tree" className="text-sm font-medium text-night-sky underline underline-offset-4">← Back to family tree</Link>
   <h1 className="mt-4 text-3xl font-semibold text-night-sky sm:text-4xl">Link family profiles</h1>
   <p className="mt-3 max-w-2xl leading-relaxed text-night-sky/75">Connect the family members already on LegacyLink to the people in your tree. Their shared profile details will stay up to date without replacing your memories or family history.</p>
   {connections.error||people.error||aliases.error||relations.error?<p role="alert" className="mt-6 rounded-xl border border-coral bg-white p-4">We couldn’t load your family connections. Please refresh to try again.</p>:!root?<p className="mt-6">Create your own family tree profile first. <Link href="/family" className="underline">Open family</Link></p>:<ReconcileFamilyClient userId={user.id} rootId={root.id} connections={connections.data??[]} people={people.data??[]} aliases={aliases.data??[]} relations={relations.data??[]}/>}
  </section>
 </AppShell>;
}
