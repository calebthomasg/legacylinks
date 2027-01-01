import { signStoragePaths } from "@/utils/images/signStoragePaths";
import { isTemporarySessionError, SessionRetry } from "@/components/auth/SessionRetry";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import Journal from "./Journal";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

type PersonOption = {linked_user_id:string|null;id:string;first_name:string;last_name:string|null;display_name:string|null;profile_photo_path:string|null};
type JournalEntryImage = {id:string;storage_path:string;file_name:string|null};
type JournalEntryPerson = {person_id:string};
type JournalEntry = {updated_at:string|null;document_data:import("./Journal").Paper|null;id:string;title:string;body:string;created_at:string;entry_date:string|null;journal_entry_images:JournalEntryImage[]|null;journal_entry_people:JournalEntryPerson[]|null};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {data:{user}, error: authError} = await supabase.auth.getUser();
  if (!user && isTemporarySessionError(authError)) return <SessionRetry href="/journal" />;
  if (!user) redirect("/login?next=/journal");
  const [{data:profile},{data:people,error:pe},{data:journalEntries,error:je},{data:relations,error:re},{data:isAdmin},profileHref] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).single(),
    supabase.from("people").select("id, linked_user_id, first_name, last_name, display_name, profile_photo_path").eq("created_by_user_id", user.id).is("merged_into_person_id",null).order("created_at", { ascending: false }),
    supabase.from("journal_entries").select(`id,updated_at,document_data,title,body,created_at,entry_date,journal_entry_images (id,storage_path,file_name),journal_entry_people (person_id)`).eq("user_id", user.id).order("entry_date", { ascending: false }),
    supabase.from("family_relationships").select("person_id,related_person_id,relationship_type,nickname").eq("created_by_user_id",user.id),
    supabase.rpc("is_legacy_link_admin"),
    getProfileNavHref(user.id),
  ]);
  const peopleRows = (people ?? []) as PersonOption[];
  if (je?.code==="42703" && process.env.VERCEL_ENV==="preview") redirect("/journal/demo");
  if (pe || je || re) throw new Error("Unable to load journal. Check journal migration and permissions.");
  const self = peopleRows.find(p => p.linked_user_id === user.id);
  const entries = (journalEntries ?? []) as JournalEntry[];
  const [photos, images] = await Promise.all([
    signStoragePaths(supabase, "person-photos", peopleRows.flatMap(person => person.profile_photo_path ? [person.profile_photo_path] : []), 3600),
    signStoragePaths(supabase, "journal-images", entries.flatMap(entry => (entry.journal_entry_images ?? []).map(image => image.storage_path)), 3600),
  ]);
  const peopleWithPhotoUrls = peopleRows.map(person => ({
    ...person,
    aliases: (relations ?? []).filter(r=>r.person_id===self?.id && r.related_person_id===person.id)
      .flatMap(r=>[r.nickname,r.relationship_type,r.relationship_type==="mother"?"Mom":r.relationship_type==="father"?"Dad":""].filter(Boolean)),
    profilePhotoUrl: photos.get(person.profile_photo_path ?? "") ?? null,
  }));
  const entriesWithImageUrls = entries.map(entry => ({
    updated_at: entry.updated_at, paper: entry.document_data, id: entry.id, title: entry.title, body: entry.body, created_at: entry.created_at, entry_date: entry.entry_date,
    images: (entry.journal_entry_images ?? []).map(image => ({
      ...image, signedUrl: images.get(image.storage_path) ?? null,
    })),
    taggedPersonIds: entry.journal_entry_people?.map(tag => tag.person_id) ?? [],
  }));
  const userFirstName = profile?.first_name || "Friend";
  return <AppShell active="journal" userName={userFirstName} userEmail={user.email} profileHref={profileHref} isAdmin={Boolean(isAdmin)}><Journal userId={user.id} people={peopleWithPhotoUrls} entries={entriesWithImageUrls}/></AppShell>;
}
