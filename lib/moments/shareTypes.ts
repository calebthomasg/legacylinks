export const SHARE_BUCKET="memory-slideshow-exports";
export const SHARE_EXPIRES_SECONDS=365*24*60*60;
export const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export type PublicMomentShare={id:string;title:string;mime:"video/mp4"|"video/webm";videoUrl:string;posterUrl:string;expiresAt:string};
export type OwnMomentShare={id:string;title:string;version:number;expiresAt:string;revokedAt:string|null;videoPath:string;posterPath:string};
export function sharePath(owner:string,id:string,extension:"mp4"|"webm"|"jpg"){return owner+"/"+id+"/"+(extension==="jpg"?"poster.jpg":"video."+extension);}
export function parsePublicShare(value:unknown):PublicMomentShare|null{
 if(!value||typeof value!=="object")return null;
 const s=value as Partial<PublicMomentShare>;
 if(typeof s.id!=="string"||!UUID_RE.test(s.id)||typeof s.title!=="string"||typeof s.videoUrl!=="string"||typeof s.posterUrl!=="string"||typeof s.expiresAt!=="string"||(s.mime!=="video/mp4"&&s.mime!=="video/webm"))return null;
 return s as PublicMomentShare;
}
