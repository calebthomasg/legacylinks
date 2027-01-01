import "server-only";
import {createClient} from "@supabase/supabase-js";
import {parsePublicShare,UUID_RE,SHARE_BUCKET} from "./shareTypes";

export async function getPublicShare(id:string){
 if(!UUID_RE.test(id))return null;
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL!,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
 const sb=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await sb.rpc("read_public_memory_export",{p_id:id});
 const share=error?null:parsePublicShare(data);
 if(!share)return null;
 // Prevent arbitrary redirects even if a malformed record makes it through storage validation.
 for(const asset of [share.videoUrl,share.posterUrl]){
  try{const u=new URL(asset);if(u.origin!==new URL(url).origin||!u.pathname.startsWith("/storage/v1/object/sign/"+SHARE_BUCKET+"/")||!u.searchParams.has("token"))return null;}catch{return null;}
 }
 return share;
}
export function publicShareOrigin(){
 return process.env.VERCEL_ENV==="production"?"https://legacylinks.io":process.env.VERCEL_URL?"https://"+process.env.VERCEL_URL:"http://localhost:3000";
}
