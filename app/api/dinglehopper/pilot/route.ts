import {createClient} from "@supabase/supabase-js";
export async function POST(request:Request){
 const fail=()=>new Response(null,{status:400});
 if(!request.headers.get("content-type")?.startsWith("application/json")||Number(request.headers.get("content-length")??9999)>512)return fail();
 try{
   const {device_key,ticket,pin,proof,progress}=await request.json();
   if(![device_key,ticket,pin,proof,progress].every(s=>typeof s==="string")||
      !/^[a-f0-9]{64}$/.test(device_key)||!/^([a-f0-9]{32})?$/.test(ticket)||!/^([0-9]{8})?$/.test(pin)||
      !/^([A-F0-9]{6})?$/.test(proof)||!/^([a-f0-9]{86})?$/.test(progress))return fail();
   const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}});
   const {data,error}=await client.rpc("dh_pilot_unit",{device_key,ticket,pin,proof,progress});
   if(error)return new Response(null,{status:503});
   return Response.json(data,{headers:{"Cache-Control":"no-store"}});
 }catch{return fail()}
}
