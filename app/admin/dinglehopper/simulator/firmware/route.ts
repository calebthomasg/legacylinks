import {createClient} from "@/utils/supabase/server";
import {assemble,channel,compare,discover,download} from "./source.mjs";
import bundled from "../catalog.json";
import base from "./baseline.json";

export const runtime="nodejs";
export const maxDuration=60;

async function check(verify:boolean){
 const [remote,release]=await Promise.allSettled([discover(base),channel()]);
 const test=release.status==="fulfilled"?release.value:null;
 const source=remote.status==="fulfilled"?remote.value:null;
 const info={test,source,checked:Date.now()};
 if(!source){
   console.warn("Simulator source check",remote.status==="rejected"?String(remote.reason):"no source");
   return {...info,issue:"Source unavailable"};
 }
 if(test&&compare(test,source.version)>0)return {...info,issue:"Waiting for matching source"};
 try{
   const assets=!verify&&source.sha===base.sha?{images:{}}:await assemble(await download(source),base,bundled);
   return {...info,...assets,verified:verify,issue:null};
 }catch(e){
   console.warn("Simulator artwork import",String(e));
   return {...info,issue:"Artwork needs review"};
 }
}
// Coalesce concurrent tabs and limit anonymous GitHub API usage per server instance.
let cached: {until:number;result:ReturnType<typeof check>}|undefined;
export async function GET(request:Request){
 const client=await createClient();
 const {data:{user}}=await client.auth.getUser();
 if(!user||(await client.rpc("is_legacy_link_admin")).data!==true)return new Response(null,{status:403});
 const verify=new URL(request.url).searchParams.get("verify")==="1";
 if(!cached||Date.now()>=cached.until||verify)cached={until:Date.now()+300000,result:check(verify)};
 return Response.json(await cached.result,{headers:{"Cache-Control":"private, no-store"}});
}
