/** Curated, locally hosted SVGator template exports. Never render user-provided SVG URLs. */
export const HOME_STICKERS = [
 ["tears-of-joy","Tears of joy"],["heart-eyes","Heart eyes"],["fire","Fire"],["mind-blown","Mind blown"],
 ["melting","Melting"],["party","Party"],["crying","Crying"],["dead","Dead"],
 ["hundred","100"],["clapping","Clapping"],["eyes","Eyes"],["salute","Salute"],
 ["thinking","Thinking"],["eye-roll","Eye roll"],["star-struck","Star-struck"],["cool","Cool"],
] as const;
export type HomeStickerKey = typeof HOME_STICKERS[number][0];
export const MAX_HOME_STICKERS = 4;
const labels = new Map<string,string>(HOME_STICKERS);
export function validHomeStickers(value:unknown):HomeStickerKey[] {
 return Array.isArray(value)?value.filter((key):key is HomeStickerKey=>typeof key==="string"&&labels.has(key)).slice(0,MAX_HOME_STICKERS):[];
}
export function homeStickerLabel(key:HomeStickerKey):string {return labels.get(key)!;}
export function homeStickerSrc(key:HomeStickerKey):string {return "/images/stickers/"+key+".svg";}
