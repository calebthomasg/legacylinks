import Registered from "./Registered";
import Dashboard from "./Dashboard";
import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {HomeIcon} from "@/components/dashboard/HomeIcons";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";

export default async function DevicesPage(){
 const sb=await createClient();
 const {data:{user}}=await sb.auth.getUser();
 if(!user)redirect("/login?next=%2Fprofile%2Fdevices");
 const [profileHref,profile,devices,registered,pilot]=await Promise.all([getProfileNavHref(user.id),sb.from("profiles").select("first_name").eq("id",user.id).maybeSingle(),sb.rpc("sim_parent"),sb.rpc("sim_registration",{op:"mine"}),sb.rpc("dh_pilot_phone",{op:"mine"})]);
 return <AppShell isAdmin={devices.data?.dashboard?.admin===true} active="profile" userName={profile.data?.first_name??"LegacyLink"} userEmail={user.email} profileHref={profileHref}>
  <section className="mx-auto max-w-3xl px-5 py-8 sm:p-10">
   <nav aria-label="Account sections" className="mb-7 flex gap-6 border-b border-night-sky/15 text-sm font-bold"><Link className="pb-3" href={profileHref}>Profile</Link><Link className="pb-3" href="/profile">Account</Link><span className="border-b-2 border-forest pb-3 text-forest" aria-current="page">Devices</span></nav>
   {pilot.data?.state==="active"&&<article className="home-card my-6 space-y-2">
     <h2 className="font-bold">Dinglehopper · {pilot.data.serial}</h2>
     <p>Physical device · Managed by me for {pilot.data.assigned}</p>
     <p>{pilot.data.backup?"Last cloud backup · "+new Date(pilot.data.backup).toISOString().replace("T"," ").slice(0,16)+" UTC":"Waiting for the first pet save"}</p>
   </article>}
   {registered.error?<p role="alert">Unable to load activation tests.</p>:registered.data?.length>0?<Registered initial={registered.data}/>:null}
   {devices.error?<p role="alert">Couldn’t load devices. Refresh to retry.</p>:devices.data?.dashboard?.admin?<><Link className="home-link mb-5 inline-block" href="/petopia">View Petopia →</Link><Dashboard initial={devices.data}/></>:registered.data?.length?null:<><h1 className="home-section-title text-3xl">My devices</h1>
   <div className="home-card mt-4"><HomeIcon name="device"/><h2 className="mt-3 text-2xl">Coming soon</h2><p className="mt-2 text-sm">Device management is still being developed. Your LegacyLink dashboard, journal and Trailhead are available now.</p><Link href="/dashboard" className="home-action mt-5 inline-flex">Back to Home</Link></div></>}
  </section>
 </AppShell>;
}
