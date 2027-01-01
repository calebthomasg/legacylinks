import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import FindFamilyClient from "@/components/family/FindFamilyClient";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

export default async function ConnectFamilyPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    redirect("/login?next=/family/connect");
  }

  const profileHref = await getProfileNavHref(user.id);

  const { data: currentUserPerson } = await supabase
    .from("people")
    .select("id, first_name, last_name, display_name")
    .eq("linked_user_id", user.id)
    .eq("created_by_user_id", user.id)
    .order("updated_at",{ascending:false}).limit(1).maybeSingle();

  const { data: existingPeople } = await supabase
    .from("people")
    .select("id, first_name, last_name, display_name, linked_user_id, birth_date, death_date, is_living")
    .eq("created_by_user_id", user.id)
    .order("display_name", { ascending: true });

  const [{data: incomingRequests},{data:alternateNames},{data:relationships},{data:connectionRequests},{data:connectedBirthdays}] = await Promise.all([
    supabase.rpc("get_incoming_family_connection_requests"),
    supabase.from("person_alternate_names").select("person_id,name").eq("created_by_user_id",user.id),
    supabase.from("family_relationships").select("person_id,related_person_id,relationship_type").eq("created_by_user_id",user.id),
    supabase.from("family_connection_requests").select("requester_user_id,recipient_user_id,status").in("status",["accepted","pending"]),
    supabase.rpc("get_connected_family_birthdays")
  ]);

  return (
    <AppShell
      active="find-family"
      userEmail={user.email}
      profileHref={profileHref}
    >
      <section className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
        <p className="text-sm font-medium text-night-sky/60">Family</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-night-sky">
          Find Family
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-night-sky/70">
          Search for relatives on LegacyLink, send a family connection request,
          and link their account to someone in your family tree.
        </p>
        <Link href="/family/reconcile" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-sky px-4 py-2 text-sm font-semibold text-night-sky">Link existing family connections</Link>
        </div>

        <FindFamilyClient
          currentUserId={user.id}
          currentUserPersonId={currentUserPerson?.id ?? null}
          existingPeople={existingPeople ?? []}
          incomingRequests={incomingRequests ?? []}
          alternateNames={alternateNames ?? []}
          relationships={relationships ?? []}
          connectionRequests={connectionRequests ?? []}
          connectedBirthdays={connectedBirthdays ?? []}
        />
      </section>
    </AppShell>
  );
}
