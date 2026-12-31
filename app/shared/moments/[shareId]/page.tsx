import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {getPublicShare,publicShareOrigin} from "@/lib/moments/publicShare";
import {EXPORT_WIDTH,EXPORT_HEIGHT} from "@/lib/moments/exportGeometry";
export const dynamic="force-dynamic";
type Props={params:Promise<{shareId:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {shareId}=await params,share=await getPublicShare(shareId);
 if(!share)return {title:"Memory no longer available | LegacyLink",robots:{index:false,follow:false}};
 const origin=publicShareOrigin(),media=origin+"/api/shared/moments/"+shareId,link=origin+"/shared/moments/"+shareId;
 return {title:share.title+" | LegacyLink",description:"A family memory shared through LegacyLink.",robots:{index:false,follow:false},referrer:"no-referrer",
 openGraph:{type:"video.other",title:share.title,description:"A family memory shared through LegacyLink.",url:link,siteName:"LegacyLink",
 images:[{url:media+"/poster",width:EXPORT_WIDTH,height:EXPORT_HEIGHT,alt:"Memory slideshow cover"}],
 ...(share.mime==="video/mp4"?{videos:[{url:media+"/video",secureUrl:media+"/video",type:share.mime,width:EXPORT_WIDTH,height:EXPORT_HEIGHT}]}:{})},
 twitter:{card:"summary_large_image",title:share.title,description:"A family memory shared through LegacyLink.",images:[media+"/poster"]}};
}
export default async function SharedMomentPage({params}:Props){
 const {shareId}=await params,share=await getPublicShare(shareId);if(!share)notFound();
 const media="/api/shared/moments/"+shareId;
 return <main className="min-h-screen bg-sand px-4 py-7 text-night-sky sm:py-12">
  <div className="mx-auto max-w-4xl">
   <Link href="/" aria-label="LegacyLink home"><img src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" className="h-auto w-44"/></Link>
   <h1 className="home-welcome mt-8 mb-5">{share.title}</h1>
   <div className="overflow-hidden rounded-xl bg-night-sky"><video controls playsInline preload="none" poster={media+"/poster"} className="aspect-video w-full" src={media+"/video"}/></div>
   <div className="mt-5 flex flex-wrap items-center gap-3"><a href={media+"/download"} className="rounded-full bg-sky px-6 py-3 font-semibold text-night-sky">Download video</a><Link href="/" className="rounded-full border border-night-sky/20 px-5 py-3 font-semibold">Explore LegacyLink</Link></div>
   <p className="mt-5 text-sm text-night-sky/70">A family memory shared through LegacyLink. This video is available to anyone with its link until the publisher removes it or the link expires.</p>
  </div>
 </main>;
}
