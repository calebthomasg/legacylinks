import Link from "next/link";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {isTemporarySessionError,SessionRetry} from "@/components/auth/SessionRetry";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {personName,isoDay,journalStats,upcomingDates,trophies,type HomePerson,type LifeDate,type JournalDay} from "@/lib/home/dashboard";
import HomeFeed,{type FeedPost,type PersonalActivity} from "@/components/dashboard/HomeFeed";
import {Avatar,Friends,TrophyCase} from "@/components/dashboard/HomeWidgets";

type Find={find_id:string;cache_id:string;title:string;found_at:string};
type PostRow={id:string;author_id:string;body:string;image_path:string|null;created_at:string};
type CommentRow={id:string;post_id:string;author_id:string;body:string;created_at:string};
type Pet={id:string;name:string;pet:string|null;fed:boolean|null;found:boolean};
function dateText(date:string,options:Intl.DateTimeFormatOptions) {return new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{...options,timeZone:"UTC"});}
function Progress({value,total,color}:{value:number;total:number;color:string}){return <div className="home-progress" role="progressbar" aria-valuenow={Math.min(value,total)} aria-valuemin={0} aria-valuemax={total}><span style={{width:`${Math.min(100,value/total*100)}%`,background:color}}/></div>;}
export default async function DashboardPage(){
 const sb=await createClient();
 const {data:{user},error:authError}=await sb.auth.getUser();
 if(!user&&isTemporarySessionError(authError))return <SessionRetry href="/dashboard"/>;
 if(!user)redirect("/login?next=/dashboard");
 const [profile,peopleResult,journal,images,eventsResult,connections,findResult,sim,admin,profileHref,postResult,awardsResult]=await Promise.all([
  sb.from("profiles").select("first_name,last_name").eq("id",user.id).maybeSingle(),
  sb.from("people").select("id,linked_user_id,first_name,last_name,display_name,birth_date,death_date,is_living,profile_photo_path,cover_photo_path,cover_photo_position_x,cover_photo_position_y").eq("created_by_user_id",user.id),
  sb.from("journal_entries").select("id,title,entry_date,created_at").eq("user_id",user.id).order("entry_date",{ascending:false}),
  sb.from("journal_entry_images").select("id",{count:"exact",head:true}).eq("user_id",user.id),
  sb.from("person_life_events").select("id,person_id,event_type,title,event_date").eq("created_by_user_id",user.id),
  sb.rpc("chat_connected_user_ids"),
  sb.rpc("get_my_treasure_box_find_history"),
  sb.rpc("sim_dashboard"),
  sb.rpc("is_legacy_link_admin"),
  getProfileNavHref(user.id),
  sb.from("home_feed_posts").select("id,author_id,body,image_path,created_at").order("created_at",{ascending:false}).limit(40),
  sb.from("home_trophy_awards").select("trophy_key,earned_at").eq("user_id",user.id)
 ]);
 const people=(peopleResult.data??[]) as HomePerson[];
 const self=people.find(p=>p.linked_user_id===user.id);
 const first=profile.data?.first_name||self?.first_name||"";
 const name=self?personName(self):[first,profile.data?.last_name].filter(Boolean).join(" ")||"LegacyLink member";
 const entries=(journal.data??[]) as JournalDay[];
 const finds=(findResult.data??[]) as Find[];
 const distinctFinds=new Set(finds.map(f=>f.cache_id)).size;
 const connectionIds=[...new Set((connections.data??[]) as string[])].filter(id=>id!==user.id);
 const eventRows=(eventsResult.data??[]) as LifeDate[];
 const today=isoDay(new Date());
 const stats=journalStats(entries,today);
 const special=upcomingDates(people.filter(p=>p.id!==self?.id),eventRows,today);
 const awardRows=(awardsResult.data??[]) as {trophy_key:string;earned_at:string}[];
 const awardKeys=new Set(awardRows.map(a=>a.trophy_key));
 const trophyRows=trophies({journal:entries.length,photos:images.count??0,finds:distinctFinds,connections:connectionIds.length},awardKeys);
 const newTrophies=trophyRows.filter(t=>t.earned&&!awardKeys.has(t.key));
 if(!awardsResult.error&&newTrophies.length){
  // Conflict-safe and independently verified by the award table's RLS.
  await sb.from("home_trophy_awards").upsert(newTrophies.map(t=>({user_id:user.id,trophy_key:t.key})),{onConflict:"user_id,trophy_key",ignoreDuplicates:true});
 }
 const posts=(postResult.data??[]) as PostRow[];const postIds=posts.map(p=>p.id);
 const [likes,comments,photo,cover,feedImages]=await Promise.all([
  postIds.length?sb.from("home_feed_likes").select("post_id,user_id").in("post_id",postIds):Promise.resolve({data:[],error:null}),
  postIds.length?sb.from("home_feed_comments").select("id,post_id,author_id,body,created_at").in("post_id",postIds).order("created_at",{ascending:true}).limit(500):Promise.resolve({data:[],error:null}),
  self?.profile_photo_path?sb.storage.from("person-photos").createSignedUrl(self.profile_photo_path,3600):Promise.resolve({data:null}),
  self?.cover_photo_path?sb.storage.from("person-cover-photos").createSignedUrl(self.cover_photo_path,3600):Promise.resolve({data:null}),
  signStoragePaths(sb,"home-feed-private",posts.flatMap(p=>p.image_path?[p.image_path]:[]),3600)
 ]);
 const avatar=photo.data?.signedUrl??null,coverUrl=cover.data?.signedUrl??null;
 const commentRows=(comments.data??[]) as CommentRow[];
 const ids=[...new Set([user.id,...connectionIds,...posts.map(p=>p.author_id),...commentRows.map(c=>c.author_id)])];
 const [namesResult,photosResult]=await Promise.all([sb.rpc("read_chat_names",{user_ids:ids}),sb.rpc("read_chat_profile_photos",{user_ids:ids})]);
 const names=new Map(((namesResult.data??[]) as {id:string;first_name:string|null;last_name:string|null}[]).map(p=>[p.id,[p.first_name,p.last_name].filter(Boolean).join(" ")]));
 const ownPeopleByUser=new Map(people.filter(p=>p.linked_user_id).map(p=>[p.linked_user_id!,personName(p)]));
 const resolveName=(id:string)=>id===user.id?name:ownPeopleByUser.get(id)||names.get(id)||"Family member";
 const paths=((photosResult.data??[]) as {user_id:string;photo_path:string}[]);
 const signed=await signStoragePaths(sb,"person-photos",paths.map(p=>p.photo_path),3600);
 const avatars=new Map(paths.map(p=>[p.user_id,signed.get(p.photo_path)??null]));avatars.set(user.id,avatar);
 const friends=connectionIds.map(id=>({id,name:resolveName(id),url:avatars.get(id)??null}));
 const feed:FeedPost[]=posts.map(p=>({id:p.id,authorId:p.author_id,author:resolveName(p.author_id),avatar:avatars.get(p.author_id)??null,body:p.body,date:p.created_at,imageUrl:feedImages.get(p.image_path??"")??null,imagePath:p.image_path,likeCount:(likes.data??[]).filter(l=>l.post_id===p.id).length,liked:(likes.data??[]).some(l=>l.post_id===p.id&&l.user_id===user.id),comments:commentRows.filter(c=>c.post_id===p.id).map(c=>({id:c.id,authorId:c.author_id,author:resolveName(c.author_id),body:c.body,date:c.created_at}))}));
 const activities:PersonalActivity[]=[
  ...entries.slice(0,6).map(e=>({id:e.id,title:"You wrote a journal entry",date:e.created_at,kind:"journal" as const,href:`/journal/${e.id}/edit`,shareText:null})),
  ...finds.slice(0,6).map(f=>({id:f.find_id,title:`You discovered ${f.title}`,date:f.found_at,kind:"trail" as const,href:"/trailhead",shareText:`I discovered ${f.title} on Trailhead!`})),
  ...awardRows.slice(0,6).flatMap(a=>{const t=trophyRows.find(t=>t.key===a.trophy_key);return t?[{id:a.trophy_key,title:`You earned ${t.title}`,date:a.earned_at,kind:"trophy" as const,href:"#trophies",shareText:`I earned the ${t.title} trophy on LegacyLink!`}]:[];})
 ];
 const pets=((sim.data as {players?:Pet[]}|null)?.players??[]).filter(p=>p.pet);
 const maximum=Math.max(1,...stats.week.map(d=>d.count));
 return <AppShell active="home" userName={name} userEmail={user.email} profileHref={profileHref} isAdmin={Boolean(admin.data)} contentClassName="bg-[#f4f5f3]">
 <div className="mx-auto max-w-[1540px] px-3 py-5 sm:px-5 lg:px-6 lg:py-6">
 <div className="mb-4 flex flex-wrap items-baseline justify-between gap-1"><h1 className="text-2xl font-extrabold sm:text-3xl">{first?`Welcome back, ${first}`:"Welcome back"}</h1><p className="text-sm font-semibold text-night-sky/60">{dateText(today,{weekday:"long",month:"long",day:"numeric"})}</p></div>
 <div className="home-grid">
 <aside className="home-left min-w-0 space-y-3">
 <section className="home-card overflow-hidden !p-0"><div className="relative h-28 bg-gradient-to-br from-forest to-teal/80">{coverUrl?<img src={coverUrl} alt="" className="h-full w-full object-cover" style={{objectPosition:`${self?.cover_photo_position_x??50}% ${self?.cover_photo_position_y??50}%`}}/>:<div className="absolute inset-0 bg-[url('/images/topo-background-teal.webp')] bg-cover opacity-70"/>}</div><div className="relative px-4 pb-4 pt-10"><div className="absolute -top-9 left-1/2 -translate-x-1/2 rounded-full border-4 border-white"><Avatar name={name} url={avatar} size="h-[72px] w-[72px]"/></div><div className="text-center"><h2 className="text-xl font-extrabold">{name}</h2><Link className="home-link" href={profileHref}>View profile →</Link></div><div className="my-4 grid grid-cols-3 divide-x divide-night-sky/10 text-center">{[{v:connections.error?"—":connectionIds.length,n:"Connections"},{v:images.error?"—":images.count??0,n:"Photos"},{v:eventsResult.error?"—":eventRows.filter(e=>e.person_id===self?.id).length,n:"Milestones"}].map(s=><div key={s.n}><p className="text-xl font-extrabold tabular-nums">{s.v}</p><p className="text-[11px] font-bold text-night-sky/60">{s.n}</p></div>)}</div><div className="divide-y divide-night-sky/10 border-t border-night-sky/10 text-sm font-bold"><Link href="/profile" className="flex justify-between py-3 hover:text-forest"><span>⚙ Account settings</span><span>›</span></Link><Link href="/profile/devices" className="flex justify-between py-3 hover:text-forest"><span>▣ My devices</span><span>›</span></Link></div></div></section>
 <section className="home-card"><div className="home-card-heading"><h2>Journal streak</h2><span className="text-xs font-bold text-night-sky/60">Last 7 days</span></div><p className="text-2xl font-extrabold">{journal.error?"—":stats.streak} <span className="text-sm font-bold">day streak</span></p><div className="mt-3 flex h-[90px] items-end gap-2" aria-label="Journal entries by day">{stats.week.map(d=><div className="flex h-full flex-1 flex-col justify-end gap-1 text-center" key={d.date} aria-label={`${d.date}: ${d.count} entries`}><div className="flex items-end justify-center h-full"><div title={`${d.date}: ${d.count} entries`} className="w-full max-w-8 rounded-t bg-teal/70" style={{height:`${Math.max(3,d.count/maximum*100)}%`}}/></div><span className="text-xs font-semibold">{d.label}</span></div>)}</div><p className="mt-2 home-muted">{stats.weekDays} of 7 days journaled</p><Link href="/journal" className="home-link mt-2 block">Open journal →</Link></section>
 <div id="trophies"><TrophyCase items={trophyRows}/></div>
 <section className="home-card"><div className="home-card-heading"><h2>Upcoming moments</h2><span aria-hidden className="text-forest">▦</span></div>{special.length?special.slice(0,5).map(e=><Link href={`/people/${e.personId}`} key={e.id} className="mb-3 flex items-center gap-3 last:mb-0"><span className={`grid w-11 shrink-0 place-items-center rounded-lg p-1.5 ${e.kind==="remembrance"?"bg-night-sky/5 text-night-sky/65":e.kind==="anniversary"?"bg-coral/10 text-coral":"bg-teal/10 text-forest"}`}><span className="text-[10px] font-extrabold uppercase">{dateText(e.date,{month:"short"})}</span><span className="text-lg font-extrabold">{Number(e.date.slice(-2))}</span></span><span className="min-w-0 flex-1"><span className="block text-sm font-extrabold">{e.label}</span><span className="text-xs font-medium text-night-sky/60">{e.days===0?"Today":e.days===1?"Tomorrow":`In ${e.days} days`} · {e.kind==="remembrance"?"In remembrance":e.kind}</span></span></Link>):<p className="home-muted">Dates from your family tree will appear here. Add birthdays, marriage dates or remembrance dates to family profiles.</p>}</section>
 </aside>
 <div className="home-center min-w-0"><HomeFeed userId={user.id} name={name} avatar={avatar} posts={feed} activities={activities} available={!postResult.error&&!likes.error&&!comments.error}/></div>
 <aside className="home-right min-w-0 space-y-3"><Friends people={friends}/>
 <section className="home-card"><div className="home-card-heading"><h2>Explore Trailhead</h2><img src="/images/treasure-box-marker.svg" alt="" className="h-7 w-7"/></div><div className="flex items-start gap-3"><span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-sunshine/20 text-2xl">🧭</span><div className="min-w-0 flex-1"><h3 className="font-extrabold">{distinctFinds?"Your next adventure":"Your first adventure"}</h3><p className="home-muted">{findResult.error?"Find history unavailable":`${distinctFinds} unique treasure${distinctFinds===1?"":"s"} discovered`}</p><div className="mt-2"><Progress value={distinctFinds} total={distinctFinds>=5?10:5} color="#c99b34"/></div><p className="mt-1 text-xs text-night-sky/60">{Math.min(distinctFinds,distinctFinds>=5?10:5)}/{distinctFinds>=5?10:5} toward the next goal</p><Link href="/trailhead" className="home-action mt-3">Explore Trailhead</Link></div></div></section>
 <section className="home-card"><div className="home-card-heading"><h2 className="flex items-center gap-2"><span className="text-sky-depth">▤</span> Journal</h2></div><p className="font-extrabold text-sm">{stats.weekDays>=3?"Keep your story going":"Make time for a memory"}</p><p className="home-muted mt-1">Suggested goal: journal on 3 days this week.</p><div className="mt-3"><Progress value={stats.weekDays} total={3} color="#2998e9"/></div><div className="mt-2 flex items-center justify-between gap-2"><span className="text-xs font-semibold text-night-sky/60">{Math.min(3,stats.weekDays)}/3 days</span><Link href="/journal" className="home-action">Write an entry</Link></div></section>
 <section className="home-card"><div className="home-card-heading"><h2 className="flex items-center gap-2"><span aria-hidden className="text-lg text-[#9560bd]">🐾</span> Petopia</h2></div>{pets.length?pets.slice(0,3).map(p=><div key={p.id} className="mb-2 flex items-center gap-3"><span className="grid h-12 w-12 place-items-center rounded-xl bg-[#f4e8fa] text-2xl">🐱</span><div className="flex-1"><p className="text-sm font-extrabold">{p.pet}</p><p className="home-muted">{p.fed?"Starter snack completed":"Ready for a starter snack"} · {p.name}</p></div></div>):<p className="home-muted">Your connected Petopia companions will appear here when available.</p>}<Link href="/profile/devices" className="home-link mt-3 block">Manage connected devices →</Link></section>
 </aside></div></div></AppShell>;
}
