import { signStoragePaths } from "@/utils/images/signStoragePaths";
import { isTemporarySessionError, SessionRetry } from "@/components/auth/SessionRetry";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import DashboardJournalComposer from "@/components/dashboard/DashboardJournalComposer";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

type PersonOption = {id:string;first_name:string;last_name:string|null;display_name:string|null;profile_photo_path:string|null};
type JournalEntryImage = {id:string;storage_path:string;file_name:string|null};
type JournalEntryPerson = {person_id:string};
type JournalEntry = {id:string;title:string;body:string;created_at:string;entry_date:string|null;journal_entry_images:JournalEntryImage[]|null;journal_entry_people:JournalEntryPerson[]|null};

export default async function DashboardPage() {
  const supabase = await createClient();
  const {data:{user}, error: authError} = await supabase.auth.getUser();
  if (!user && isTemporarySessionError(authError)) return <SessionRetry href="/journal" />;
  if (!user) redirect("/login?next=/journal");
  const [{data:profile},{data:people},{data:journalEntries},{data:isAdmin},profileHref] = await Promise.all([
    supabase.from("profiles").select("first_name, last_name").eq("id", user.id).single(),
    supabase.from("people").select("id, first_name, last_name, display_name, profile_photo_path").eq("created_by_user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("journal_entries").select(`id,title,body,created_at,entry_date,journal_entry_images (id,storage_path,file_name),journal_entry_people (person_id)`).eq("user_id", user.id).order("entry_date", { ascending: false }),
    supabase.rpc("is_legacy_link_admin"),
    getProfileNavHref(user.id),
  ]);
  const peopleRows = (people ?? []) as PersonOption[];
  const entries = (journalEntries ?? []) as JournalEntry[];
  const [photos, images] = await Promise.all([
    signStoragePaths(supabase, "person-photos", peopleRows.flatMap(person => person.profile_photo_path ? [person.profile_photo_path] : []), 3600),
    signStoragePaths(supabase, "journal-images", entries.flatMap(entry => (entry.journal_entry_images ?? []).map(image => image.storage_path)), 3600),
  ]);
  const peopleWithPhotoUrls = peopleRows.map(person => ({
    ...person,
    profilePhotoUrl: photos.get(person.profile_photo_path ?? "") ?? null,
  }));
  const entriesWithImageUrls = entries.map(entry => ({
    id: entry.id, title: entry.title, body: entry.body, created_at: entry.created_at, entry_date: entry.entry_date,
    images: (entry.journal_entry_images ?? []).map(image => ({
      ...image, signedUrl: images.get(image.storage_path) ?? null,
    })),
    taggedPersonIds: entry.journal_entry_people?.map(tag => tag.person_id) ?? [],
  }));
  const userFirstName = profile?.first_name || "Friend";
  return <AppShell active="journal" userName={userFirstName} userEmail={user.email} profileHref={profileHref} isAdmin={Boolean(isAdmin)} contentClassName="relative isolate overflow-hidden bg-sand bg-[url('/images/topo-background-teal.webp')] bg-cover bg-center bg-no-repeat"><div className="pointer-events-none absolute inset-x-0 top-0 z-0 h-72 bg-[url('/images/sky-fade.png')] bg-cover bg-top bg-no-repeat sm:h-80 lg:h-96" aria-hidden="true"/><div className="relative z-10 mx-auto max-w-7xl px-6 py-8 lg:px-10 lg:py-10"><DashboardJournalComposer userFirstName={userFirstName} people={peopleWithPhotoUrls} entries={entriesWithImageUrls}/></div></AppShell>;
}
