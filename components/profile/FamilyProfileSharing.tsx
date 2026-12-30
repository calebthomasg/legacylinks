"use client";
import {useState} from "react";
import {createClient} from "@/utils/supabase/client";
type Preferences={share_birth_year:boolean;share_birthplace:boolean;share_hometown:boolean};
const options:[keyof Preferences,string,string][]=[
 ["share_birth_year","Full birth date","Include your birth year in addition to the birthday month and day."],
 ["share_birthplace","Birthplace","Share the birthplace details you've added to your profile."],
 ["share_hometown","Hometown","Share the city and state you've entered on your profile."]
];
export default function FamilyProfileSharing({userId,initial,available}:{userId:string;initial:Preferences;available:boolean}){
 const [value,setValue]=useState(initial);const [saving,setSaving]=useState(false);const [message,setMessage]=useState("");
 async function save(){setSaving(true);setMessage("");try{const {error}=await createClient().from("family_profile_sharing").upsert({user_id:userId,...value,updated_at:new Date().toISOString()},{onConflict:"user_id"});setMessage(error?"Unable to save sharing preferences. Please try again.":"Sharing preferences saved.");}catch{setMessage("Unable to save sharing preferences. Please try again.");}finally{setSaving(false);}}
 return <section className="mt-6 rounded-xl bg-white p-6 border border-night-sky/10">
  <h2 className="font-semibold text-xl text-night-sky">Family profile sharing</h2>
  <p className="mt-2 text-sm text-night-sky/70">Your name and birthday month/day can sync with accepted family connections. Choose any additional details you want to share with them. Private notes, journals, photos and life events are not shared by these settings.</p>
  {!available?<p className="mt-3 text-sm text-night-sky/70">Sharing preferences are temporarily unavailable.</p>:<><div className="mt-4 divide-y divide-night-sky/10">{options.map(([key,title,description])=><label key={key} className="flex items-start gap-3 py-3 cursor-pointer"><input className="h-5 w-5 mt-0.5 accent-forest" type="checkbox" checked={value[key]} disabled={saving} onChange={e=>{setValue(old=>({...old,[key]:e.target.checked}));setMessage("");}}/><span><span className="block font-semibold text-night-sky">{title}</span><span className="block text-sm text-night-sky/65">{description}</span></span></label>)}</div><button type="button" className="button-primary mt-4" disabled={saving} onClick={save}>{saving?"Saving…":"Save sharing preferences"}</button>{message&&<p role="status" className="mt-3 text-sm text-night-sky">{message}</p>}</>}
 </section>;
}
