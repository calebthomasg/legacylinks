export type SharedProfileFacts={account_id:string;first_name:string|null;last_name:string|null;display_name:string|null;birth_month:number|null;birth_day:number|null;full_birth_date:string|null;birth_city:string|null;birth_state:string|null;birth_place:string|null;city:string|null;state:string|null};
export type SyncMetadata={sharedProfile:boolean;syncedFields:string[];sharedBirthdayLabel:string|null;birthYearFromTree:boolean};
type LocalProfile={id:string;linked_user_id:string|null;first_name:string|null;last_name:string|null;display_name:string|null;birth_date:string|null;death_date:string|null;is_living:boolean|null;birth_city?:string|null;birth_state?:string|null;birth_place?:string|null;city?:string|null;state?:string|null};
const clean=(v:string|null|undefined)=>v?.trim()||null;
export function indexSharedProfiles(rows:SharedProfileFacts[]){return new Map(rows.map(row=>[row.account_id,row]));}
export function birthdayLabel(month:number|null,day:number|null):string|null{
 if(!month||!day||!Number.isInteger(month)||!Number.isInteger(day)||month<1||month>12||day<1||day>31)return null;
 const d=new Date(Date.UTC(2000,month-1,day));if(d.getUTCMonth()!==month-1||d.getUTCDate()!==day)return null;
 return d.toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"});
}
// Create a read-time projection, never mutate the original row or save the projection.
export function synchronizeProfile<T extends LocalProfile>(local:T,shared:Map<string,SharedProfileFacts>):T&SyncMetadata{
 const source=local.linked_user_id?shared.get(local.linked_user_id):undefined;
 const result={...local,sharedProfile:!!source,syncedFields:[] as string[],sharedBirthdayLabel:null as string|null,birthYearFromTree:false};
 if(!source)return result;
 function apply(field:"first_name"|"last_name"|"display_name"|"birth_date"|"birth_city"|"birth_state"|"birth_place"|"city"|"state",value:string|null|undefined){if(clean(value)){Object.assign(result,{[field]:value});result.syncedFields.push(field);}}
 apply("first_name",source.first_name);apply("last_name",source.last_name);
 if(clean(source.display_name))apply("display_name",source.display_name);
 else if(clean(source.first_name)||clean(source.last_name))apply("display_name",[result.first_name,result.last_name].filter(Boolean).join(" "));
 if(source.full_birth_date){apply("birth_date",source.full_birth_date);}
 else {
  const label=birthdayLabel(source.birth_month,source.birth_day);
  if(label){result.sharedBirthdayLabel=label;result.syncedFields.push("birthday");
   // Do not combine a corrected day/month with a possibly incorrect year.
   if(local.birth_date&&Number(local.birth_date.slice(5,7))===source.birth_month&&Number(local.birth_date.slice(8,10))===source.birth_day)result.birthYearFromTree=true;
   else result.birth_date=null;
  }
 }
 // Keep each local field if the member didn't share a value. A shared location replaces a stale legacy free-text place.
 if(clean(source.birth_city)||clean(source.birth_state)||clean(source.birth_place)){
  Object.assign(result,{birth_city:clean(source.birth_city),birth_state:clean(source.birth_state),birth_place:clean(source.birth_place)});result.syncedFields.push("birthplace");
 }
 if(clean(source.city)||clean(source.state)){Object.assign(result,{city:clean(source.city),state:clean(source.state)});result.syncedFields.push("hometown");}
 // This RPC returns only a living self-authored record for a confirmed account. Display that status rather than stale local death facts.
 result.is_living=true;result.death_date=null;result.syncedFields.push("living_status");
 return result;
}
export function displaySyncedBirthday(person:{birth_date:string|null;sharedBirthdayLabel?:string|null;birthYearFromTree?:boolean}):string|null{
 if(person.sharedBirthdayLabel)return person.birthYearFromTree&&person.birth_date?person.sharedBirthdayLabel+" · "+person.birth_date.slice(0,4)+" (year from your tree)":person.sharedBirthdayLabel+" · year not shared";
 if(!person.birth_date)return null;
 const d=new Date(person.birth_date+"T12:00:00Z");return Number.isNaN(d.getTime())?null:d.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
}
