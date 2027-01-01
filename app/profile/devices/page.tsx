import AccountSections from "@/components/layout/AccountSections";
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
 const [profileHref,profile,devices,admin]=await Promise.all([getProfileNavHref(user.id),sb.from("profiles").select("first_name").eq("id",user.id).maybeSingle(),sb.rpc("my_dinglehoppers"),sb.rpc("is_legacy_link_admin")]);
 return <AppShell isAdmin={admin.data===true} active="profile" userName={profile.data?.first_name??"LegacyLink"} userEmail={user.email} profileHref={profileHref}>
  <section className="mx-auto max-w-3xl px-5 py-8 sm:p-10">
   <AccountSections active="devices" profileHref={profileHref}/>
   <h1 className="home-section-title text-3xl">My Devices</h1>
   {devices.error ? <p role="alert" className="home-card mt-5">We couldn’t load your devices. <Link href="/profile/devices" className="home-link">Try again</Link></p> :
    devices.data?.length ? devices.data.map((device:{serial:string; assigned:string; backup:string|null; pet:string|null})=>(
     <article key={device.serial} className="home-card mt-5">
      <div className="flex items-center gap-3"><HomeIcon name="device"/><div>
       <h2 className="text-2xl font-semibold">Dinglehopper</h2>
       <p className="text-sm text-night-sky/70">{device.serial}</p>
      </div></div>
      <p className="mt-4">You manage this device for <strong>{device.assigned}</strong>.</p>
      <div className="mt-4 border-t border-night-sky/10 pt-4">
       <h3 className="font-semibold">{device.pet ? 'Petopia · '+device.pet : 'Petopia'}</h3>
       {device.backup ? <p className="mt-1 text-sm">Last cloud backup · <time dateTime={device.backup}>{new Date(device.backup).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit",timeZone:"America/Chicago",timeZoneName:"short"})}</time></p> :
       <p className="mt-1 text-sm">Waiting for the first pet save. Open Petopia on the Dinglehopper and connect it to Wi-Fi.</p>}
      </div>
     </article>
    )) : <div className="home-card mt-5"><h2 className="text-xl font-semibold">No devices linked yet</h2><p className="mt-2">When you activate a Dinglehopper with this account, it will appear here.</p></div>}
  </section>
 </AppShell>;
}
