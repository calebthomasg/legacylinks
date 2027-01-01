import {redirect} from "next/navigation";
import {createClient} from "@/utils/supabase/server";
import Claim from "./Claim";
import Phone from "./Phone";

export default async function Page({searchParams}:{searchParams:Promise<{t?:string;test?:string}>}){
  const {t,test}=await searchParams;
  if(typeof t!=="string"||!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(t))
    return <main className="p-8">Scan a new QR code on the simulator to start.</main>;
  const client=await createClient();
  const {data:{user}}=await client.auth.getUser();
  if(!user)redirect("/login?next="+encodeURIComponent("/profile/devices/simulator?t="+t+(test==="1"?"&test=1":"")));
  const {data,error}=await client.rpc("sim_registration",{op:"check",token:t});
  if(error)return <main className="p-8">Couldn’t check activation. Refresh to retry.</main>;
  if(test==="1"||data?.state!=="unknown")return <Claim key={t} token={t} initial={data} email={user.email??"Signed in"}/>;
  return <Phone key={t} ticket={t} email={user.email??"Signed in"}/>;
}

