import {createClient} from "@/utils/supabase/server";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import {trophies,monthlyTrophies,isoDay,type JournalDay} from "./dashboard";
type Client=Awaited<ReturnType<typeof createClient>>;
export async function ownTrophies(sb:Client,id:string){
 const [j,p,f,c,a]=await Promise.all([sb.from("journal_entries").select("id,entry_date,created_at").eq("user_id",id),sb.from("journal_entry_images").select("id",{count:"exact",head:true}).eq("user_id",id),sb.rpc("get_my_treasure_box_find_history"),sb.rpc("chat_connected_user_ids"),sb.from("home_trophy_awards").select("trophy_key,earned_at").eq("user_id",id)]);
 const rows=(a.data??[]) as {trophy_key:string;earned_at:string}[],keys=new Set(rows.map(r=>r.trophy_key)),dates=new Map(rows.map(r=>[r.trophy_key,r.earned_at]));
 const entries=(j.data??[]) as JournalDay[];
 return [...trophies({journal:entries.length,photos:p.count??0,finds:new Set(((f.data??[]) as {cache_id:string}[]).map(x=>x.cache_id)).size,connections:new Set(((c.data??[]) as string[]).filter(x=>x!==id)).size},keys).map(t=>({...t,earnedAt:dates.get(t.key)})),...monthlyTrophies(entries,isoDay(new Date()),rows)];
}
export async function ownFeedGallery(sb:Client,id:string){
 const result=await sb.from("home_feed_posts").select("id,image_path,media_paths,created_at").eq("author_id",id).order("created_at",{ascending:false});
 const old=result.error?await sb.from("home_feed_posts").select("id,image_path,created_at").eq("author_id",id).order("created_at",{ascending:false}):null;
 const rows=(old?.data??result.data??[]) as {id:string;image_path:string|null;media_paths?:string[]}[];
 const paths=[...new Set(rows.flatMap(r=>[...(r.media_paths??[]),...(r.image_path?[r.image_path]:[])]))];
 const urls=await signStoragePaths(sb,"home-feed-private",paths,3600);
 return paths.flatMap(path=>{const url=urls.get(path);return url?[{path,url,video:/\.(mp4|mov|webm)$/i.test(path)}]:[]});
}
