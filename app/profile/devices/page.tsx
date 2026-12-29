import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";
import { createClient } from "@/utils/supabase/server";
import Dashboard from "./Dashboard";

export default async function DevicesPage(){
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user)redirect("/login?next=/profile/devices");
  const [profileHref,profile,devices]=await Promise.all([
    getProfileNavHref(user.id),
    client.from("profiles").select("first_name").eq("id",user.id).maybeSingle(),
    client.rpc("sim_dashboard")
  ]);
  return <AppShell active="profile" userName={profile.data?.first_name??"LegacyLink"} userEmail={user.email} profileHref={profileHref}>
    <section className="mx-auto max-w-5xl px-5 py-8 text-night-sky sm:p-10">
      <nav className="mb-7 flex gap-6 border-b border-night-sky/15 text-sm font-bold">
        <Link className="pb-3" href={profileHref}>Profile</Link>
        <Link className="pb-3" href="/profile">Account</Link>
        <span className="border-b-2 border-forest pb-3 text-forest" aria-current="page">Devices</span>
      </nav>
      {devices.error?<p role="alert">Couldn’t load your devices. Refresh to retry.</p>:<Dashboard initial={devices.data}/>}
    </section>
  </AppShell>;
}
