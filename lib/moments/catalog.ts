export const MOMENT_TRACKS = [
 {id:"first-light",title:"First Light",mood:"Gentle instrumental",description:"A quiet, hopeful soundtrack",src:"/audio/moments/first-light-preview.mp3",seconds:48},
 {id:"golden-afternoons",title:"Golden Afternoons",mood:"Warm & nostalgic",description:"Acoustic guitar and piano",src:"/audio/moments/golden-afternoons.mp3",seconds:48},
 {id:"always-with-us",title:"Always With Us",mood:"Reflective & comforting",description:"Felt piano and soft strings",src:"/audio/moments/always-with-us.mp3",seconds:48},
 {id:"none",title:"No music",mood:"Silent slideshow",description:"Watch without a soundtrack",src:null,seconds:0}
] as const;
export type MomentTrackId=typeof MOMENT_TRACKS[number]["id"];
export function momentTrack(id:string|undefined){return MOMENT_TRACKS.find(t=>t.id===id)??MOMENT_TRACKS[0];}
export type MomentRef={bucket:string;path:string};
export type SharedMemoryMoment={scope:"account"|"person";subjectId:string;name:string;version:number;trackId:MomentTrackId;photos:MomentRef[];updatedAt?:string};
export function parseMemoryMoment(raw:unknown):SharedMemoryMoment|null{
 if(!raw||typeof raw!=="object")return null;
 const r=raw as Partial<SharedMemoryMoment>;
 if((r.scope!=="person"&&r.scope!=="account")||typeof r.subjectId!=="string"||typeof r.name!=="string"||!Number.isInteger(r.version)||!Array.isArray(r.photos))return null;
 return {...r,trackId:momentTrack(r.trackId).id} as SharedMemoryMoment;
}
export function photoRef(id:string):MomentRef|null{
 const i=id.indexOf(":");if(i<1||i===id.length-1)return null;return {bucket:id.slice(0,i),path:id.slice(i+1)};
}
