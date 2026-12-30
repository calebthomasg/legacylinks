import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {FullTrophyCase} from "@/components/dashboard/HomeWidgets";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {ownTrophies} from "@/lib/home/profile";
export default async function TrophiesPage(){
 const sb=await createClient();const {data:{user}}=await sb.auth.getUser();if(!user)redirect("/login?next=/profile/trophies");
 const [profileHref,items]=await Promise.all([getProfileNavHref(user.id),ownTrophies(sb,user.id)]);
 return <AppShell active="profile" userName="My profile" userEmail={user.email} profileHref={profileHref} contentClassName="bg-sand"><main className="home-wrap"><Link href={profileHref} className="home-link mb-4">← Back to profile</Link><FullTrophyCase items={items}/></main></AppShell>;
}
