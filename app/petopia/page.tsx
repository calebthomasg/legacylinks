import Invitations from "./Invitations";
import Trailblazer from "./Trailblazer";
import {createClient} from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import PetHub from "@/components/dashboard/PetHub";
import Link from "next/link";
import Image from "next/image";
export default async function PetopiaPage(){
 const sb=await createClient();
 const {data:{user}}=await sb.auth.getUser();
 if(!user)return <Teaser/>;
 const [admin,profileHref,profile]=await Promise.all([sb.rpc("is_legacy_link_admin"),getProfileNavHref(user.id),sb.from("profiles").select("first_name").eq("id",user.id).maybeSingle()]);
 const access=await sb.rpc("petopia_access");
 if(access.data!==true&&!(admin.data===true&&access.error?.code==="PGRST202"))return <Teaser/>;
 if(admin.data!==true){
   const {data}=await sb.rpc("petopia_desktop");
   return <AppShell active="petopia" isAdmin={false} profileHref={profileHref} userEmail={user.email} userName={profile.data?.first_name??"LegacyLink"}>
     <section className="mx-auto max-w-6xl px-4 py-7 sm:p-10">
       <Link href="/dashboard" className="home-link">← Back to Home</Link>
       <h1 className="home-section-title my-5">Petopia</h1>
       <Trailblazer owner={user.id} initial={data?.state==="active"?data.trail:null}/>
     </section>
   </AppShell>;
 }
 return <AppShell active="petopia" isAdmin profileHref={profileHref} userEmail={user.email} userName={profile.data?.first_name??"LegacyLink"}>
   <section className="mx-auto max-w-6xl px-4 py-7 sm:p-10">
     <Link href="/dashboard" className="home-link">← Home</Link>
     <div className="my-5 flex flex-wrap items-center justify-between gap-4">
       <h1 className="font-serif text-4xl">Petopia</h1>
       <div className="flex flex-wrap gap-5 text-sm font-bold">
         <Link className="home-link" href="/profile/devices">My devices</Link>
         <Link className="home-link" href="/profile/devices#parental-controls">Parental controls</Link>
       </div>
     </div>
     <PetHub owner={user.id}/>
     {access.data===true&&<Invitations/>}
   </section>
 </AppShell>;
}
function Teaser(){return <main className="min-h-screen bg-sand px-5 py-10 text-night-sky"><div className="mx-auto max-w-3xl"><Link href="/dashboard" className="home-link">← Back to Home</Link><div className="mt-6 overflow-hidden rounded-xl bg-white"><Image src="/images/dashboard/petopia-ad.png" width={550} height={310} alt="Petopia — Every trail needs a tail" className="h-auto w-full"/><div className="p-7"><h1 className="font-serif text-4xl">Petopia is coming.</h1><p className="mt-3">A little companion for every adventure. The full Petopia experience is still in development.</p></div></div></div></main>}
