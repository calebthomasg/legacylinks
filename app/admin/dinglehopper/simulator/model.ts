// Browser model for trailhead/petopia-0.1.42 (c613d50). No physical device IDs or tag data.
export const menu = ["Home","Friends","Wi-Fi","Account","Settings","Clock","Trailhead","Petopia"] as const;
export type Screen = typeof menu[number] | "Firmware" | "Door" | "Passport" | "Lock" | "Off" | "Intro" | "Shop" | "Confirm" | "Gift" | "Room" | "Food" | "Pet" | "Walk" | "Found" | "Updates" | "Time" | "Alarms" | "Sensors";
export type Pet = { id?:string; cat:number; name:string; fed:boolean };
export type Save = { pet:Pet|null; found:boolean };
export const empty: Save = {pet:null,found:false};
export const names = ["Biscuit","Pepper","Juniper","Maple","Pebble","Clover","Pippin","Mochi","Fig","Bean","Pickle","Waffles","Dumpling","Olive","Sprout","Poppy"];
export function restore(raw:string|null):Save {
  if (!raw) return empty;
  const value = JSON.parse(raw);
  const pet = value?.pet;
  if (typeof value?.found !== "boolean" || (pet !== null &&
    ((pet?.id!==undefined && (typeof pet.id!=="string" || !/^[a-f0-9-]{36}$/.test(pet.id))) || !Number.isInteger(pet?.cat) || pet.cat<0 || pet.cat>=5 || !names.includes(pet.name) || typeof pet.fed !== "boolean"))) {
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
