import {createClient} from "@/utils/supabase/server";
import {MOMENT_TRACKS} from "@/lib/moments/catalog";

export const dynamic="force-dynamic";
const BUCKET="memory-moment-soundtracks";
const PATH_PREFIX="029454e4-163b-4ce4-a4eb-052eb927bf7e";
const responseHeaders={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Vary":"Cookie"};

export async function GET(_request:Request,{params}:{params:Promise<{trackId:string}>}){
 const {trackId}=await params;
 if(!MOMENT_TRACKS.some(t=>t.id===trackId&&t.src))return new Response(null,{status:404,headers:responseHeaders});
 const sb=await createClient();
 const {data:{user},error:authError}=await sb.auth.getUser();
 if(authError||!user)return new Response(null,{status:401,headers:responseHeaders});
 // The licensed originals are stored privately. Never put a raw public track URL in the catalog.
 // A short-lived signed URL lets the native audio element seek without proxying full files through Vercel.
 const {data,error}=await sb.storage.from(BUCKET).createSignedUrl(PATH_PREFIX+"/"+trackId+".mp3",600);
 if(error||!data?.signedUrl)return new Response(null,{status:404,headers:responseHeaders});
 return new Response(null,{status:307,headers:{...responseHeaders,Location:data.signedUrl}});
}
