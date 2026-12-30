import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import {ownFeedGallery} from "@/lib/home/profile";
export default async function GalleryPage(){
 const sb=await createClient();const {data:{user}}=await sb.auth.getUser();if(!user)redirect("/login?next=/profile/gallery");
 const [profileHref,media,images]=await Promise.all([getProfileNavHref(user.id),ownFeedGallery(sb,user.id),sb.from("journal_entry_images").select("id,storage_path,file_name").eq("user_id",user.id)]);
 const photos=images.data??[];const urls=await signStoragePaths(sb,"journal-images",photos.map(x=>x.storage_path),3600);
 return <AppShell active="profile" userName="My profile" userEmail={user.email} profileHref={profileHref} contentClassName="bg-sand"><main className="home-wrap"><Link className="home-link" href={profileHref}>← Back to profile</Link><h1 className="home-welcome">Photo gallery</h1><section className="home-card"><h2 className="mb-5 text-2xl">Your shared photos and videos</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{media.map(m=>m.video?<video key={m.path} src={m.url} controls preload="metadata" className="aspect-square w-full rounded-lg object-cover"/>:<a key={m.path} href={m.url} target="_blank" rel="noreferrer"><img src={m.url} alt="Shared photograph" className="aspect-square w-full rounded-lg object-cover"/></a>)}</div>{!media.length&&<p className="home-muted">Photos and videos you post will appear here automatically.</p>}<h2 className="mb-5 mt-8 text-2xl">Your journal photos</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{photos.map(p=>{const url=urls.get(p.storage_path);return url?<a key={p.id} href={url} target="_blank" rel="noreferrer"><img src={url} alt={p.file_name||"Journal photo"} className="aspect-square w-full rounded-lg object-cover"/></a>:null})}</div>{!photos.length&&<p className="home-muted">Your journal photographs will appear here.</p>}</section></main></AppShell>;
}
