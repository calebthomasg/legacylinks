// Browser model for trailhead/petopia-0.1.42 (c613d50). No physical device IDs or tag data.
export const menu = ["Home","Friends","Wi-Fi","Account","Settings","Clock","Trailhead","Petopia"] as const;
export type Screen = typeof menu[number] | "Firmware" | "Door" | "Passport" | "Lock" | "Off" | "Intro" | "Shop" | "Confirm" | "Gift" | "Room" | "Food" | "Pet" | "Walk" | "Found" | "Updates" | "Time" | "Alarms" | "Sensors";
export const rooms=["sand","blush","peach","slate","rose"] as const;
export const beds=["green","yellow","blue","purple","orange"] as const;
type Home={room:typeof rooms[number];bed:typeof beds[number]};
export type Pet = { home?:Home; homeRevision?:number; id?:string; cat:number; name:string; fed:boolean; traits?:number[]; look?:number[]; revision?:number };
export function validSlots(value:unknown,max:number[]):value is number[]{
 return Array.isArray(value)&&value.length===4&&value.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=max[i]);
}
export type Save = { pet:Pet|null; found:boolean };
export const empty: Save = {pet:null,found:false};
export const names = ["Biscuit","Pepper","Juniper","Maple","Pebble","Clover","Pippin","Mochi","Fig","Bean","Pickle","Waffles","Dumpling","Olive","Sprout","Poppy"];
export function restore(raw:string|null):Save {
  if (!raw) return empty;
  const value = JSON.parse(raw);
  const pet = value?.pet;
  if (typeof value?.found !== "boolean" || (pet !== null &&
    ((pet?.traits!==undefined&&(!validSlots(pet.traits,[3,4,5,9])||pet.traits[0]!==pet.cat))||
     (pet?.look!==undefined&&!validSlots(pet.look,[14,11,11,12]))||
     (pet?.home!==undefined&&(!pet.home||!rooms.includes(pet.home.room)||!beds.includes(pet.home.bed)))||
     (pet?.homeRevision!==undefined&&(!Number.isSafeInteger(pet.homeRevision)||pet.homeRevision<0))||
     (pet?.revision!==undefined&&(!Number.isSafeInteger(pet.revision)||pet.revision<0))||
     (pet?.id!==undefined && (typeof pet.id!=="string" || !/^[a-f0-9-]{36}$/.test(pet.id))) || !Number.isInteger(pet?.cat) || pet.cat<0 || pet.cat>=5 || !names.includes(pet.name) || typeof pet.fed !== "boolean"))) {
    throw Error("Invalid simulator save");
  }
  return value;
}
export function unlock(x:number,y:number,endX:number,endY:number) {
  return y>=260 && y-endY>=65 && Math.abs(x-endX)<100;
}
export function scan(fix:boolean,remaining:number,matching:boolean,found:boolean) {
  if (!fix) return "Waiting for GPS";
  if (remaining>10) return "Move within 10 m";
  if (!matching) return "Wrong tag. Try again.";
  if (found) return "Already discovered";
  return "";
}
