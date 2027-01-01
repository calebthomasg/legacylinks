import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import Pilot from "./Pilot";
export default async function Page({searchParams}:{searchParams:Promise<{t?:string}>}){
 const {t}=await searchParams;
 if(typeof t!=="string"||!/^[0-9a-f]{32}$/.test(t))return <main className="p-8">Scan the QR code on your Dinglehopper.</main>;
 const client=await createClient();
 const {data:{user}}=await client.auth.getUser();
 if(!user)redirect("/login?next="+encodeURIComponent("/profile/devices/activate?t="+t));
 const {data,error}=await client.rpc("dh_pilot_phone",{op:"check",t});
 if(error)return <main className="p-8">Unable to check this device. Refresh to retry.</main>;
 return <Pilot key={t} initial={data} ticket={t} email={user.email??"Signed in"}/>;
}
