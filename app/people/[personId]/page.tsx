import AccountSections from "@/components/layout/AccountSections";
import {normalizeFamilyEdges,sharedSiblingEdges} from "@/lib/family/familyGraph";
import {indexSharedProfiles,synchronizeProfile,type SharedProfileFacts} from "@/lib/family/profileSync";
import {getPersonGalleryPhotos} from "@/lib/gallery/personGallery";
import DeferredVideo from "@/components/gallery/DeferredVideo";
import MilestonesTimeline from "@/components/people/MilestonesTimeline";
import {thumbnailUrl} from "@/utils/images/thumbnail";
import {ownTrophies,ownFeedGallery} from "@/lib/home/profile";
import {FullTrophyCase} from "@/components/dashboard/HomeWidgets";
import Image from "next/image";
import FamilyConstellation from "@/components/people/FamilyConstellation";
import { signStoragePaths } from "@/utils/images/signStoragePaths";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import PersonDocumentsPanel from "@/components/people/PersonDocumentsPanel";
import {
  type AlternateName,
  CoreFactsCard,
  type EditablePerson,
  type LifeEvent,
  LifeStoryCard,
  OtherInformationCard,
  ProfileHeader,
  type ProfilePhotoHistoryItem,
} from "@/components/people/PersonProfileEditor";
import { createClient } from "@/utils/supabase/server";
import { getRelationshipLabel } from "@/utils/relationshipTypes";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

type PersonProfilePageProps = {
  params: Promise<{
    personId: string;
  }>;
};

type Person = {
  id: string;
  linked_user_id: string | null;
  created_by_user_id: string;
  first_name: string;
  last_name: string | null;
  display_name: string | null;
  birth_date: string | null;
  death_date: string | null;
  is_living: boolean | null;
  city: string | null;
  state: string | null;
  bio: string | null;
  profile_photo_path: string | null;
  cover_photo_path: string | null;
  cover_photo_position_x: number | null;
  cover_photo_position_y: number | null;
  profile_summary: string | null;
  notes: string | null;
  sex: string | null;
  birth_city: string | null;
  birth_state: string | null;
  birth_place: string | null;
  death_city: string | null;
  death_state: string | null;
  death_place: string | null;
  burial_date: string | null;
  burial_city: string | null;
  burial_state: string | null;
  burial_place: string | null;
  christening_date: string | null;
  christening_city: string | null;
  christening_state: string | null;
  christening_place: string | null;
  baptism_date: string | null;
  baptism_city: string | null;
  baptism_state: string | null;
  baptism_place: string | null;
};

type Relationship = {
  id: string;
  person_id: string;
  related_person_id: string;
  relationship_type: string;
  nickname: string | null;
};

type JournalEntry = {
  id: string;
  title: string;
  body: string;
  created_at: string;
  entry_date: string | null;
};

type JournalEntryImage = {
  id: string;
  journal_entry_id: string;
  storage_path: string;
  file_name: string | null;
  created_at: string;
};

type PersonDocument = {
  id: string;
  storage_path: string;
  file_name: string;
  document_name: string;
  document_category: string;
  document_date: string | null;
  description: string | null;
  created_at: string;
};

type PersonProfilePhoto = {
  id: string;
  storage_path: string;
  source_storage_path?:string|null;
  crop_x?:number|null;
  crop_y?:number|null;
  crop_zoom?:number|null;
  file_name: string | null;
  is_current: boolean;
  created_at: string;
};

type FamilyMember = {
  person: Pick<
    Person,
    | "id"
    | "first_name"
    | "last_name"
    | "display_name"
    | "birth_date"
    | "death_date"
    | "is_living"
    | "linked_user_id"
  >;
  relationship: Relationship;
};

const PARENT_RELATIONSHIP_TYPES = ["father", "mother", "parent"];
const CHILD_RELATIONSHIP_TYPES = ["son", "daughter", "child"];
const SIBLING_RELATIONSHIP_TYPES = ["brother", "sister", "sibling"];
const SPOUSE_RELATIONSHIP_TYPES = ["husband", "wife", "spouse"];

function getPersonName(person: {
  first_name: string;
  last_name: string | null;
  display_name: string | null;
}) {
  return (
    person.display_name ||
    [person.first_name, person.last_name].filter(Boolean).join(" ") ||
    "Unnamed person"
  );
}

function getInitials(person: Person) {
  const name = getPersonName(person);
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return initials || "?";
}

function formatDate(dateString: string | null) {
  if (!dateString) return null;

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function getYear(dateString: string | null) {
  if (!dateString) return null;

  const date = new Date(`${dateString}T00:00:00`);

  if (Number.isNaN(date.getTime())) return null;

  return date.getFullYear();
}

function isPersonDeceased(person: Person) {
  return person.is_living === false || Boolean(person.death_date);
}

function isPersonOnline(person: Person, userId: string) {
  // TODO: replace this placeholder with true Supabase Realtime presence once
  // the account/family sharing model is ready.
  return !isPersonDeceased(person) && person.linked_user_id === userId;
}

function getPreview(body: string) {
  const trimmed = body.trim();

  if (trimmed.length <= 150) return trimmed;

  return `${trimmed.slice(0, 150)}...`;
}

function dedupeFamilyMembers(members: FamilyMember[]) {
  const memberMap = new Map<string, FamilyMember>();

  members.forEach((member) => {
    if (!memberMap.has(member.person.id)) {
      memberMap.set(member.person.id, member);
    }
  });

  return [...memberMap.values()];
}

function buildFamilySections(
  personId: string,
  relationships: Relationship[],
  sharedParentRelationships: Relationship[],
  peopleById: Map<string, Person>
) {
  function toMember(personIdToFind: string, relationship: Relationship) {
    const person = peopleById.get(personIdToFind);

    if (!person) return null;

    return { person, relationship };
  }

  const parents = relationships
    .filter(
      (relationship) =>
        relationship.person_id === personId &&
        PARENT_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.related_person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  const directChildren = relationships
    .filter(
      (relationship) =>
        relationship.person_id === personId &&
        CHILD_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.related_person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  const inverseChildren = relationships
    .filter(
      (relationship) =>
        relationship.related_person_id === personId &&
        PARENT_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  const directSpouses = relationships
    .filter(
      (relationship) =>
        relationship.person_id === personId &&
        SPOUSE_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.related_person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  const inverseSpouses = relationships
    .filter(
      (relationship) =>
        relationship.related_person_id === personId &&
        SPOUSE_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  const explicitSiblings = relationships
    .filter(
      (relationship) =>
        relationship.person_id === personId &&
        SIBLING_RELATIONSHIP_TYPES.includes(relationship.relationship_type)
    )
    .map((relationship) => toMember(relationship.related_person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  // TODO: replace this best-effort sibling inference with a canonical family
  // graph once shared family access and reciprocal relationships are formalized.
  const sharedParentSiblings = sharedParentRelationships
    .filter((relationship) => relationship.person_id !== personId)
    .map((relationship) => toMember(relationship.person_id, relationship))
    .filter(Boolean) as FamilyMember[];

  return {
    parents: dedupeFamilyMembers(parents),
    siblings: dedupeFamilyMembers([...explicitSiblings, ...sharedParentSiblings]),
    spouses: dedupeFamilyMembers([...directSpouses, ...inverseSpouses]),
    children: dedupeFamilyMembers([...directChildren, ...inverseChildren]),
  };
}

export default async function PersonProfilePage({
  params,
}: PersonProfilePageProps) {
  const { personId } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next="+encodeURIComponent("/people/"+encodeURIComponent(personId)));
  }

  const [profileHref,{data:profile},{data:person},{data:sharedFacts}]=await Promise.all([getProfileNavHref(user.id),supabase
    .from("profiles")
    .select("first_name, last_name")
    .eq("id", user.id)
    .single(),supabase
    .from("people")
    .select(
      "id, linked_user_id, created_by_user_id, first_name, last_name, display_name, birth_date, death_date, is_living, city, state, bio, profile_photo_path, cover_photo_path, cover_photo_position_x, cover_photo_position_y, profile_summary, notes, sex, birth_city, birth_state, birth_place, death_city, death_state, death_place, burial_date, burial_city, burial_state, burial_place, christening_date, christening_city, christening_state, christening_place, baptism_date, baptism_city, baptism_state, baptism_place"
    )
    .eq("id", personId)
    .single(),supabase.rpc("get_connected_family_profile_facts")]);

  if (!person) {
    const {data:mergedId}=await supabase.rpc("resolve_my_merged_tree_person",{old_id:personId});
    if(mergedId&&mergedId!==personId)redirect(`/people/${mergedId}`);
    notFound();
  }

  const localPerson = person as Person;
  const shared=indexSharedProfiles((sharedFacts??[]) as SharedProfileFacts[]);
  const typedPerson=synchronizeProfile(localPerson,shared);
  const canEdit = typedPerson.created_by_user_id === user.id;
  const isOwnProfile =
    typedPerson.linked_user_id === user.id && !isPersonDeceased(typedPerson);

  const linkedAccounts=[...shared.keys()];
  const {data:avatarRows}=linkedAccounts.length?await supabase.rpc("read_chat_profile_photos",{user_ids:linkedAccounts}):{data:[]};
  const avatars=new Map<string,string>((avatarRows??[]).map((r:{user_id:string;photo_path:string})=>[r.user_id,r.photo_path]));
  const photoPath=(p:Person|undefined)=> (p?.linked_user_id?avatars.get(p.linked_user_id):undefined)??p?.profile_photo_path;
  const profilePhotoUrl=thumbnailUrl(user.id,"person-photos",photoPath(typedPerson),"avatar");
  const coverPhotoUrl=thumbnailUrl(user.id,"person-cover-photos",typedPerson.cover_photo_path,"cover");

  const profileHistoryPromise=Promise.resolve(canEdit?supabase.from("person_profile_photos").select("id,storage_path,file_name,is_current,created_at,source_storage_path,crop_x,crop_y,crop_zoom").eq("person_id",personId).eq("uploaded_by_user_id",user.id).order("created_at",{ascending:false}).limit(12):{data:[]});
  const relationshipsDataPromise=Promise.resolve(supabase
    .from("family_relationships")
    .select("id, person_id, related_person_id, relationship_type, nickname")
    .eq("created_by_user_id", user.id));
  const taggedRowsPromise=Promise.resolve(supabase
    .from("journal_entry_people")
    .select("journal_entry_id, created_at")
    .eq("person_id", personId)
    .eq("tagged_by_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(6));
  const documentsDataPromise=Promise.resolve(supabase
    .from("person_documents")
    .select(
      "id, storage_path, file_name, document_name, document_category, document_date, description, created_at"
    )
    .eq("person_id", personId)
    .eq("uploaded_by_user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(8));
  const alternateNamesDataPromise=Promise.resolve(canEdit
    ? supabase
        .from("person_alternate_names")
        .select("id, name, name_type, notes")
        .eq("person_id", personId)
        .eq("created_by_user_id", user.id)
        .order("created_at", { ascending: false })
    : { data: [] });
  const lifeEventsDataPromise=Promise.resolve(canEdit
    ? supabase
        .from("person_life_events")
        .select("id, event_type, title, event_date, event_place, description")
        .eq("person_id", personId)
        .eq("created_by_user_id", user.id)
        .order("event_date", { ascending: false, nullsFirst: false })
        .order("created_at", { ascending: false })
    : { data: [] });
  const ownPromise=isOwnProfile?Promise.all([ownTrophies(supabase,user.id),ownFeedGallery(supabase,user.id,6)]):null;
  const [{data:relationshipsData},{data:derivedEdges}]=await Promise.all([relationshipsDataPromise,supabase.rpc("get_my_confirmed_family_edges")]);
  const allEdges=normalizeFamilyEdges([...(relationshipsData??[]),...(derivedEdges??[])] as Relationship[]);
  const relationships=allEdges.filter(e=>e.person_id===personId);
  const siblingEdges=sharedSiblingEdges(personId,allEdges);
  const sharedParentRelationships:Relationship[]=[];
  relationships.push(...siblingEdges);
  const relatedPersonIds=new Set(relationships.map(e=>e.related_person_id));

  const { data: relatedPeopleData } = relatedPersonIds.size
    ? await supabase
        .from("people")
        .select("id, linked_user_id, created_by_user_id, first_name, last_name, display_name, birth_date, death_date, is_living, profile_photo_path")
        .in("id", [...relatedPersonIds])
    : { data: [] };

  const peopleById = new Map<string, Person>([
    [typedPerson.id, typedPerson],
    ...((relatedPeopleData ?? []) as unknown as Person[]).map((relatedPerson) => [
      relatedPerson.id,
      synchronizeProfile(relatedPerson,shared),
    ] as const),
  ]);

  const familySections = buildFamilySections(
    personId,
    relationships,
    sharedParentRelationships,
    peopleById
  );

  const {data:taggedRows}=await taggedRowsPromise;

  const memoryEntryIds = [
    ...new Set((taggedRows ?? []).map((row) => row.journal_entry_id as string)),
  ];

  const [{data:entriesData},{data:imagesData}]=await Promise.all([memoryEntryIds.length
    ? supabase
        .from("journal_entries")
        .select("id, title, body, created_at, entry_date")
        .eq("user_id", user.id)
        .in("id", memoryEntryIds)
        .order("entry_date", { ascending: false })
        .limit(6)
    : { data: [] },memoryEntryIds.length
    ? supabase
        .from("journal_entry_images")
        .select("id, journal_entry_id, storage_path, file_name, created_at")
        .eq("user_id", user.id)
        .in("journal_entry_id", memoryEntryIds)
        .order("created_at", { ascending: true })
    : { data: [] }]);

  const firstImageByEntryId = new Map<string, JournalEntryImage>();

  ((imagesData ?? []) as JournalEntryImage[]).forEach((image) => {
    if (!firstImageByEntryId.has(image.journal_entry_id)) {
      firstImageByEntryId.set(image.journal_entry_id, image);
    }
  });

  const memories=((entriesData??[]) as JournalEntry[]).map(entry=>({...entry,thumbnailUrl:thumbnailUrl(user.id,"journal-images",firstImageByEntryId.get(entry.id)?.storage_path,"memory")}));
  const {data:documentsData}=await documentsDataPromise;

  const {data:alternateNamesData}=await alternateNamesDataPromise;

  const {data:lifeEventsData}=await lifeEventsDataPromise;

  const constellationMembers = dedupeFamilyMembers(Object.values(familySections).flat()).slice(0, 8);
  const familyPhotos=new Map<string,string>();
  for(const {person} of constellationMembers){
    const path=photoPath(peopleById.get(person.id));
    const url=thumbnailUrl(user.id,"person-photos",path,"avatar");
    if(path&&url)familyPhotos.set(path,url);
  }
  const own=await ownPromise;
  const ownBadges=own?.[0]??[],postedMedia=own?.[1].items??[];
  const galleryImages=((imagesData??[]) as JournalEntryImage[]).slice(0,12);
  const directGallery=await getPersonGalleryPhotos(supabase,user.id,personId,6);
  const [galleryUrls,history]=await Promise.all([signStoragePaths(supabase,"journal-images",galleryImages.map(i=>i.storage_path),3600),profileHistoryPromise]);
  const profilePhotoHistory=((history.data??[]) as PersonProfilePhoto[]).map(photo=>({...photo,signedUrl:thumbnailUrl(user.id,"person-photos",photo.storage_path,"avatar")}));
  const userName =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") ||
    profile?.first_name ||
    "LegacyLink";
  const personName = getPersonName(typedPerson);
  const todayMonthDay=new Date().toISOString().slice(5,10);
  const memorialBirthday=isPersonDeceased(typedPerson)&&typedPerson.birth_date?.slice(5,10)===todayMonthDay&&typedPerson.death_date?.slice(5,10)!==todayMonthDay;

  return (
    <AppShell
      active={isOwnProfile ? "profile" : "tree"}
      userName={userName}
      userEmail={user.email}
      profileHref={profileHref}
      contentClassName="bg-sand"
    >
      <section className="mx-auto max-w-7xl px-6 py-8 lg:px-10 lg:py-10">
        {isOwnProfile ? <AccountSections active="profile" profileHref={profileHref}/> :
          <Link href="/tree" className="text-sm font-semibold text-night-sky/65 hover:text-sky-depth">Back to family tree</Link>}

        <ProfileHeader
          person={typedPerson as EditablePerson}
          userId={user.id}
          canEdit={canEdit}
          personName={personName}
          initials={getInitials(typedPerson)}
          isDeceased={isPersonDeceased(typedPerson)}
          isOnline={isPersonOnline(typedPerson, user.id)}
          showAccountLink={false}
          profilePhotoUrl={profilePhotoUrl}
          coverPhotoUrl={coverPhotoUrl}
          profilePhotoHistory={
            profilePhotoHistory as ProfilePhotoHistoryItem[]
          }
        />

        {isPersonDeceased(typedPerson)&&<Link href={`/moments/${personId}?occasion=${memorialBirthday?"birthday":"remembrance"}`} className="my-5 flex items-center justify-between gap-3 rounded-xl bg-sunshine p-5 text-night-sky"><span><span className="block font-semibold text-xl">Remembering {personName}{memorialBirthday?" on their birthday":""}</span><span className="text-sm">Watch a slideshow of family photographs</span></span><span aria-hidden="true">▶</span></Link>}
        {typedPerson.sharedProfile&&<p className="mt-3 text-sm text-night-sky/70">Connected family profile · Shared account details are shown alongside your own family history.</p>}
        <nav aria-label="Profile sections" className="my-5 flex flex-wrap gap-x-5 gap-y-2 rounded-xl border border-night-sky/10 bg-white px-5 py-3 text-sm font-bold text-forest">
          { [["About","about"],["Life story","life-story"],["Family","family"],["Photos","photos"],["Milestones","milestones"],...(isOwnProfile?[["Trophy case","trophies"]]:[])].map(([label,id])=><Link key={id} href={id==="photos"?`/people/${personId}/photos`:`#${id}`} className="hover:underline">{label}</Link>) }
        </nav>
        <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-6">
            <div id="about" className="scroll-mt-24"><CoreFactsCard
              person={localPerson as EditablePerson}
              syncedPerson={typedPerson}
              canEdit={canEdit}
            /></div>

            <div id="life-story" className="scroll-mt-24"><LifeStoryCard
              person={typedPerson as EditablePerson}
              canEdit={canEdit}
            /></div>
            <div id="milestones" className="scroll-mt-24">
              <InfoCard title="Life milestones">
                <MilestonesTimeline key={personId} personId={personId} events={(lifeEventsData??[]) as LifeEvent[]} birth={{date:typedPerson.birth_date,place:typedPerson.birth_place||[typedPerson.birth_city,typedPerson.birth_state].filter(Boolean).join(", ")}} death={{date:typedPerson.death_date,place:typedPerson.death_place}} canEdit={canEdit}/>
               </InfoCard>
            </div>
            <div id="photos" className="scroll-mt-24"><InfoCard title="Photo gallery">
              {directGallery.photos.length>0&&<div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">{directGallery.photos.map(photo=><Link href={`/people/${personId}/photos`} key={photo.id}><img src={thumbnailUrl(user.id,"legacy-gallery-photos",photo.storage_path)!} alt={photo.file_name} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg object-cover"/></Link>)}</div>}
              {galleryImages.some(i=>galleryUrls.has(i.storage_path)) ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{galleryImages.map(i=>{const url=galleryUrls.get(i.storage_path); return url?<a href={url} target="_blank" rel="noreferrer" key={i.id}><Image src={thumbnailUrl(user.id,"journal-images",i.storage_path)!} alt={i.file_name||"Tagged journal photograph"} width={400} height={300} loading="lazy" decoding="async" className="aspect-[4/3] w-full rounded-lg object-cover" unoptimized /></a>:null;})}</div> : directGallery.photos.length===0?<EmptyState>Add photographs to this person’s gallery, or tag them in existing memories.</EmptyState>:null}
              {isOwnProfile&&postedMedia.length>0&&<><h3 className="mt-5 text-lg font-semibold">From your posts</h3><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{postedMedia.slice(0,12).map(m=>m.video?<DeferredVideo key={m.path} src={m.url} className="aspect-[4/3] w-full rounded-lg object-cover"/>:<a key={m.path} href={m.url} target="_blank" rel="noreferrer"><img src={thumbnailUrl(user.id,"home-feed-private",m.path)!} loading="lazy" decoding="async" width={480} height={480} alt="Photo shared in your feed" className="aspect-[4/3] w-full rounded-lg object-cover"/></a>)}</div></>}
              <div className="mt-4 flex flex-wrap items-center gap-3"><Link href={`/people/${personId}/photos`} className="rounded-full bg-sky px-5 py-2.5 text-sm font-semibold text-night-sky">+ Add photos</Link><Link href={`/people/${personId}/photos`} className="home-link">Open photo gallery →</Link>{isOwnProfile&&<Link href="/profile/gallery" className="home-link">View all account media →</Link>}</div>
            </InfoCard></div>
            {isOwnProfile&&<FullTrophyCase items={ownBadges}/>}
            <InfoCard title="Stories & memories">
              {memories.length === 0 ? (
                <EmptyState>
                  No memories have been added yet. This could be the first
                  breadcrumb on the trail.
                </EmptyState>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {memories.map((memory) => (
                    <Link
                      key={memory.id}
                      href={`/journal/${memory.id}/edit`}
                      className="group overflow-hidden rounded-xl border border-night-sky/10 bg-white transition hover:-translate-y-0.5 hover:shadow-sm"
                    >
                      {memory.thumbnailUrl && (
                        <Image
                          src={memory.thumbnailUrl}
                          alt=""
                          width={240}
                          height={160}
                          className="h-36 w-full object-cover"
                          unoptimized
                        />
                      )}
                      <div className="p-4">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-night-sky/45">
                          {formatDate(memory.entry_date ?? memory.created_at)}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold text-night-sky group-hover:text-sky-depth">
                          {memory.title}
                        </h3>
                        <p className="mt-2 text-sm leading-6 text-night-sky/65">
                          {getPreview(memory.body)}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </InfoCard>

            <PersonDocumentsPanel
              personId={typedPerson.id}
              userId={user.id}
              documents={(documentsData ?? []) as PersonDocument[]}
            />

            <div id="life-details" className="scroll-mt-24"><OtherInformationCard
              person={typedPerson as EditablePerson}
              userId={user.id}
              canEdit={canEdit}
              alternateNames={(alternateNamesData ?? []) as AlternateName[]}
              lifeEvents={(lifeEventsData ?? []) as LifeEvent[]}
            /></div>
          </div>

          <aside className="space-y-6">
            <div id="family" className="scroll-mt-24"><InfoCard title="Family constellation">
              <FamilyConstellation center={{name:personName,photo:profilePhotoUrl}} members={constellationMembers.map(({person,relationship})=>({id:person.id,name:getPersonName(person),relation:getRelationshipLabel(relationship.relationship_type),photo:familyPhotos.get(photoPath(peopleById.get(person.id))??"")??null}))}/>
            </InfoCard></div>
            <InfoCard title="Family members">
              <div className="space-y-6">
                <FamilySection
                  title="Parents"
                  members={familySections.parents}
                />
                <FamilySection
                  title="Siblings"
                  members={familySections.siblings}
                />
                <FamilySection
                  title="Spouse/spouses"
                  members={familySections.spouses}
                />
                <FamilySection
                  title="Children"
                  members={familySections.children}
                />
              </div>
            </InfoCard>
          </aside>
        </div>
      </section>
    </AppShell>
  );
}

function InfoCard({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-night-sky/10 bg-white p-6 shadow-sm">
      <h2 className="text-2xl font-semibold text-night-sky">{title}</h2>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl bg-sand px-4 py-5 text-sm leading-6 text-night-sky/65">
      {children}
    </p>
  );
}

function FamilySection({
  title,
  members,
}: {
  title: string;
  members: FamilyMember[];
}) {
  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-night-sky">{title}</h3>
        <span className="rounded-full bg-sand px-3 py-1 text-xs font-semibold text-night-sky/55">
          {members.length}
        </span>
      </div>

      {members.length === 0 ? (
        <p className="mt-3 text-sm leading-6 text-night-sky/55">
          Nothing connected here yet.
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          {members.map(({ person, relationship }) => (
            <Link
              key={`${relationship.id}-${person.id}`}
              href={`/people/${person.id}`} prefetch={false}
              className="block rounded-xl border border-night-sky/10 px-4 py-3 transition hover:border-sky/50 hover:bg-sand/55"
            >
              <p className="font-semibold text-night-sky">
                {getPersonName(person)}
              </p>
              <p className="mt-1 text-xs uppercase tracking-[0.14em] text-night-sky/45">
                {getRelationshipLabel(relationship.relationship_type)}
              </p>
              <p className="mt-1 text-xs text-night-sky/55">
                {[getYear(person.birth_date), getYear(person.death_date)]
                  .filter(Boolean)
                  .join(" - ") || "Dates unknown"}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
