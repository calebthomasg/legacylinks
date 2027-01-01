// Display titles are original LegacyLink labels. Original track labels and creator credits are retained from the supplied filenames.
export const MOMENT_TRACKS = [
 {"id":"first-light","title":"Quiet Mornings","mood":"Peaceful & gentle","description":"Calm instrumental","originalTitle":"Calm Calm Music","artist":"AndriiG","originalFile":"andriig-calm-calm-music-657821.mp3","seconds":141,"src":"/api/moments/soundtrack/first-light"},
 {"id":"golden-afternoons","title":"Days Gone By","mood":"Warm & nostalgic","description":"Sentimental instrumental","originalTitle":"Sentimental Nostalgic Music","artist":"AndriiG","originalFile":"andriig-sentimental-nostalgic-music-603993.mp3","seconds":128,"src":"/api/moments/soundtrack/golden-afternoons"},
 {"id":"always-with-us","title":"A Lifetime of Love","mood":"Tender & heartfelt","description":"Sentimental piano","originalTitle":"Sentimental Sentimental Piano Music","artist":"MaksymMalko","originalFile":"maksymmalko-sentimental-sentimental-piano-music-656902.mp3","seconds":140,"src":"/api/moments/soundtrack/always-with-us"},
 {"id":"brighter-days","title":"Brighter Days","mood":"Hopeful & uplifting","description":"Optimistic instrumental","originalTitle":"Optimistic Optimistic Music","artist":"AndriiG","originalFile":"andriig-optimistic-optimistic-music-653776.mp3","seconds":120,"src":"/api/moments/soundtrack/brighter-days"},
 {"id":"every-little-moment","title":"Every Little Moment","mood":"Reflective & heartfelt","description":"Emotional piano","originalTitle":"Emotional Piano","artist":"AtlasAudio","originalFile":"atlasaudio-emotional-piano-621564.mp3","seconds":154,"src":"/api/moments/soundtrack/every-little-moment"},
 {"id":"always-in-our-hearts","title":"Always in Our Hearts","mood":"Quiet & reflective","description":"Gentle, emotional instrumental","originalTitle":"Sad Emotional","artist":"AtlasAudio","originalFile":"atlasaudio-sad-emotional-640702.mp3","seconds":112,"src":"/api/moments/soundtrack/always-in-our-hearts"},
 {"id":"echoes-of-home","title":"Echoes of Home","mood":"Bittersweet & nostalgic","description":"Reflective instrumental","originalTitle":"Melancholic Nostalgic Sentimental Music","artist":"Starostin","originalFile":"starostin-melancholic-nostalgic-sentimental-music-263208.mp3","seconds":144,"src":"/api/moments/soundtrack/echoes-of-home"},
 {id:"none",title:"No music",mood:"Silent slideshow",description:"Watch without a soundtrack",src:null,seconds:0,artist:null,originalTitle:null,originalFile:null}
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

export function momentTrackCredit(id:string|undefined){const track=momentTrack(id);return track.artist&&track.originalTitle?track.originalTitle+" — "+track.artist:null;}
