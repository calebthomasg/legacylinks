import DeferredVideo from "@/components/gallery/DeferredVideo";
import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import {ownFeedGallery} from "@/lib/home/profile";
import {thumbnailUrl} from "@/utils/images/thumbnail";

const PAGE_SIZE = 16;
const FEED_PAGE_SIZE = 8;
function pageNumber(s: string | string[] | undefined) {
  const n = Number(typeof s === "string" ? s : "0");
  return Number.isSafeInteger(n) && n >= 0 && n < 10000 ? n : 0;
}

export default async function GalleryPage({searchParams}: {searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const params=await searchParams;
  const journalPage=pageNumber(params.journal), feedPage=pageNumber(params.feed);
  const sb=await createClient();
  const {data:{user}}=await sb.auth.getUser();
  if(!user)redirect("/login?next=/profile/gallery");
  const [profileHref,feed,images]=await Promise.all([
    getProfileNavHref(user.id),
    ownFeedGallery(sb,user.id,FEED_PAGE_SIZE,feedPage*FEED_PAGE_SIZE),
    sb.from("journal_entry_images").select("id,storage_path,file_name").eq("user_id",user.id)
      .order("created_at",{ascending:false}).order("id",{ascending:false})
      .range(journalPage*PAGE_SIZE,(journalPage+1)*PAGE_SIZE),
  ]);
  const photos=(images.data??[]).slice(0,PAGE_SIZE);
  const urls=await signStoragePaths(sb,"journal-images",photos.map(x=>x.storage_path),3600);
  const href=(j:number,f:number)=>"/profile/gallery?journal="+j+"&feed="+f;
  return <AppShell active="profile" userName="My profile" userEmail={user.email} profileHref={profileHref} contentClassName="bg-sand">
    <main className="home-wrap"><Link className="home-link" href={profileHref}>← Back to profile</Link><h1 className="home-welcome">Photo gallery</h1>
      <section className="home-card">
        <h2 className="mb-5 text-2xl">Your shared photos and videos</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{feed.items.map(m=>m.video?
          <DeferredVideo key={m.path} src={m.url} className="aspect-square w-full rounded-lg object-cover"/>:
          <a key={m.path} href={m.url} target="_blank" rel="noreferrer"><img src={thumbnailUrl(user.id,"home-feed-private",m.path)!} loading="lazy" decoding="async" width={480} height={480} alt="Shared photograph" className="aspect-square w-full rounded-lg bg-sand object-cover"/></a>)}</div>
        {feed.error?<p role="alert">Shared media could not be loaded. Please refresh to retry.</p>:!feed.items.length&&<p className="home-muted">No photos or videos on this page.</p>}
        <nav aria-label="Shared media pages" className="mt-4 flex gap-3">{feedPage>0&&<Link prefetch={false} className="button-secondary" href={href(journalPage,feedPage-1)}>Previous</Link>}{feed.hasMore&&<Link prefetch={false} className="button-secondary" href={href(journalPage,feedPage+1)}>More shared media</Link>}</nav>
        <h2 className="mb-5 mt-8 text-2xl">Your journal photos</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{photos.map(p=>{const url=urls.get(p.storage_path);return url?<a key={p.id} href={url} target="_blank" rel="noreferrer"><img src={thumbnailUrl(user.id,"journal-images",p.storage_path)!} loading="lazy" decoding="async" width={480} height={480} alt={p.file_name||"Journal photo"} className="aspect-square w-full rounded-lg bg-sand object-cover"/></a>:null})}</div>
        {images.error?<p role="alert">Journal photos could not be loaded. Please refresh to retry.</p>:!photos.length&&<p className="home-muted">No journal photos on this page.</p>}
        <nav aria-label="Journal photo pages" className="mt-4 flex gap-3">{journalPage>0&&<Link prefetch={false} className="button-secondary" href={href(journalPage-1,feedPage)}>Previous photos</Link>}{(images.data?.length??0)>PAGE_SIZE&&<Link prefetch={false} className="button-secondary" href={href(journalPage+1,feedPage)}>More photos</Link>}</nav>
      </section></main></AppShell>;
}
