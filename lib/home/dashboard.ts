export type HomePerson = {
 id:string; linked_user_id:string|null; first_name:string; last_name:string|null; display_name:string|null;
 birth_date:string|null; death_date:string|null; is_living:boolean|null; profile_photo_path:string|null;
 cover_photo_path:string|null; cover_photo_position_x:number|null; cover_photo_position_y:number|null;
};
export type JournalDay = {id:string;title:string;entry_date:string|null;created_at:string};
export type LifeDate = {id:string;person_id:string;event_type:string;title:string;event_date:string|null};
export type SpecialDate = {id:string;personId:string;label:string;kind:"birthday"|"remembrance"|"anniversary";date:string;days:number};
export type Trophy = {key:string;title:string;description:string;icon:"journal"|"photos"|"trail"|"family";earned:boolean;current:number;target:number};
export function personName(p:Pick<HomePerson,"display_name"|"first_name"|"last_name">) {
 return p.display_name || [p.first_name,p.last_name].filter(Boolean).join(" ") || "Family member";
}
const dayMs=86400000;
export function isoDay(date:Date) { return date.toISOString().slice(0,10); }
function dayValue(date:string) {return Date.parse(date+"T00:00:00Z");}
export function journalDay(entry:JournalDay) {return entry.entry_date || entry.created_at.slice(0,10);}
export function journalStats(entries:JournalDay[],today:string) {
 const days=new Map<string,number>();
 for(const entry of entries){ const key=journalDay(entry);days.set(key,(days.get(key)??0)+1); }
 let cursor=dayValue(today),streak=0;
 while(days.has(isoDay(new Date(cursor)))){streak++;cursor-=dayMs;}
 const week=Array.from({length:7},(_,i)=>{const date=new Date(dayValue(today)-(6-i)*dayMs);return {date:isoDay(date),label:date.toLocaleDateString("en-US",{weekday:"short",timeZone:"UTC"}).slice(0,1),count:days.get(isoDay(date))??0};});
 return {streak,week,weekDays:week.filter(d=>d.count>0).length};
}
export function nextOccurrence(value:string,today:string):{date:string;days:number}|null {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(dayValue(value))||value>today)return null;
 const year=Number(today.slice(0,4)),month=Number(value.slice(5,7)),day=Number(value.slice(8,10));
 for(let y=year;y<=year+8;y++){
 const d=new Date(Date.UTC(y,month-1,day));
 if(d.getUTCMonth()!==month-1)continue;
 const date=isoDay(d);
 if(date>=today)return {date,days:Math.round((dayValue(date)-dayValue(today))/dayMs)};
 }
 return null;
}
export function upcomingDates(people:HomePerson[],events:LifeDate[],today:string):SpecialDate[]{
 const result:SpecialDate[]=[];
 const lookup=new Map(people.map(p=>[p.id,p]));
 function add(id:string,personId:string,label:string,kind:SpecialDate["kind"],value:string|null){
  if(!value)return; const next=nextOccurrence(value,today);if(next&&next.days<=365)result.push({id,personId,label,kind,...next});
 }
 for(const p of people){
  if(p.is_living!==false&&!p.death_date)add("birth-"+p.id,p.id,personName(p)+"’s birthday","birthday",p.birth_date);
  if(p.death_date)add("death-"+p.id,p.id,"Remembering "+personName(p),"remembrance",p.death_date);
 }
 for(const e of events){const p=lookup.get(e.person_id);if(p&&e.event_type==="marriage")add(e.id,p.id,personName(p)+" · "+(e.title||"Marriage anniversary"),"anniversary",e.event_date);}
 return result.sort((a,b)=>a.days-b.days||a.label.localeCompare(b.label));
}
export function trophies(stats:{journal:number;photos:number;finds:number;connections:number},earned:Set<string>):Trophy[]{
 const rows:Omit<Trophy,"earned">[]=[
 {key:"first-journal",title:"First chapter",description:"Write your first journal entry",icon:"journal",current:stats.journal,target:1},
 {key:"ten-journals",title:"Story keeper",description:"Write 10 journal entries",icon:"journal",current:stats.journal,target:10},
 {key:"first-photo",title:"Moment captured",description:"Add your first journal photograph",icon:"photos",current:stats.photos,target:1},
 {key:"first-find",title:"Trailblazer",description:"Find your first Trailhead treasure",icon:"trail",current:stats.finds,target:1},
 {key:"five-finds",title:"Explorer",description:"Find five different treasures",icon:"trail",current:stats.finds,target:5},
 {key:"first-connection",title:"Connected",description:"Connect with a family member",icon:"family",current:stats.connections,target:1},
 ];
 return rows.map(row=>({...row,earned:earned.has(row.key)||row.current>=row.target}));
}
