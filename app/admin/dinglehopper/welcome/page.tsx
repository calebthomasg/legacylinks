import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import Welcome from "./Welcome";

export default async function Page({searchParams}:{searchParams:Promise<{practice?:string}>}){
 const db=await createClient();
 const {data:{user}}=await db.auth.getUser();
 if(!user)redirect("/login?next=/admin/dinglehopper/welcome");
 const {data:admin}=await db.rpc("is_legacy_link_admin");
 if(admin!==true)redirect("/dashboard");
 return <Welcome practice={(await searchParams).practice==="1"}/>;
}
