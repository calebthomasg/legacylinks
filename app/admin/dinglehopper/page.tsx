import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import AppShell from "@/components/layout/AppShell";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import Inventory from "./Inventory";

export default async function Page(){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)redirect("/login?next=/admin/dinglehopper");
 const {data:admin}=await db.rpc("is_legacy_link_admin");
 if(!admin)redirect("/dashboard");
 const [profileHref,profile,units]=await Promise.all([getProfileNavHref(user.id),db.from("profiles").select("first_name").eq("id",user.id).maybeSingle(),db.rpc("sim_registration",{op:"inventory"})]);
 return <AppShell isAdmin profileHref={profileHref} userName={profile.data?.first_name||"Admin"} userEmail={user.email} contentClassName="bg-sand">
  <Inventory initial={units.error?null:units.data}/>
 </AppShell>;
}
