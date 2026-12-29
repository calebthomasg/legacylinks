import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import Phone from "./Phone";

export default async function Page({searchParams}:{searchParams:Promise<{t?:string}>}){
  const t=(await searchParams).t;
  if(typeof t!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(t))
    return <main className="p-8">Scan a new QR code on the simulator to start.</main>;
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user)redirect("/login?next="+encodeURIComponent("/profile/devices/simulator?t="+t));
  return <Phone key={t} ticket={t} email={user.email??"Signed in"}/>;
}
