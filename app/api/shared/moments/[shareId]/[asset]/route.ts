import {getPublicShare} from "@/lib/moments/publicShare";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export async function GET(_request:Request,{params}:{params:Promise<{shareId:string;asset:string}>}){
 const {shareId,asset}=await params;if(!["video","poster","download"].includes(asset))return new Response(null,{status:404,headers});
 const share=await getPublicShare(shareId);if(!share)return new Response(null,{status:404,headers});
 const target=new URL(asset==="poster"?share.posterUrl:share.videoUrl);
 if(asset==="download")target.searchParams.set("download","LegacyLink-memory."+(share.mime==="video/mp4"?"mp4":"webm"));
 // Redirect to the private bucket's explicit signed export, allowing byte-range playback without proxying large video files through Vercel.
 return new Response(null,{status:307,headers:{...headers,Location:target.toString()}});
}
