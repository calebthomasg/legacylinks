import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import AppShell from "@/components/layout/AppShell";
import Center from "@/components/notifications/Center";

export default async function Notifications({searchParams}:{searchParams:Promise<{demo?:string}>}){
 const demo=process.env.VERCEL_ENV!=="production" && (await searchParams).demo==="1";
 if(demo)return <AppShell demoNotifications><Center full demo/></AppShell>;
 const sb=await createClient();
 const {data:{user}}=await sb.auth.getUser();
 if(!user)redirect("/login?next=/notifications");
 const [profileHref,admin,profile]=await Promise.all([getProfileNavHref(user.id),sb.rpc("is_legacy_link_admin"),sb.from("profiles").select("first_name").eq("id",user.id).maybeSingle()]);
 return <AppShell userEmail={user.email} userName={profile.data?.first_name||"LegacyLink"} profileHref={profileHref} isAdmin={!!admin.data}><Center full/></AppShell>;
}
