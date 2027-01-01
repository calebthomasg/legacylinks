import PetHub from "@/components/dashboard/PetHub";
import Link from "next/link";
import {indexSharedProfiles,synchronizeProfile,type SharedProfileFacts} from "@/lib/family/profileSync";
import PetopiaAd from "@/components/dashboard/PetopiaAd";
import {redirect} from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import {createClient} from "@/utils/supabase/server";
import {isTemporarySessionError,SessionRetry} from "@/components/auth/SessionRetry";
import {signStoragePaths} from "@/utils/images/signStoragePaths";
import {getProfileNavHref} from "@/utils/people/getProfileNavHref";
import {personName,isoDay,upcomingDates,trophies,monthlyTrophies,type HomePerson,type LifeDate,type JournalDay,type ConnectedBirthday} from "@/lib/home/dashboard";
import {validHomeStickers} from "@/lib/home/stickers";
import HomeFeed,{type FeedPost,type PersonalActivity,type Highlight,type Reaction} from "@/components/dashboard/HomeFeed";
import {Avatar,Friends,TrophyCase,JournalStreak,type RecentChat} from "@/components/dashboard/HomeWidgets";
import {HomeIcon} from "@/components/dashboard/HomeIcons";
import TrailheadWidget,{type HuntFind,type HuntCandidate} from "@/components/dashboard/TrailheadWidget";

type PostRow={id:string;author_id:string;body:string;image_path:string|null;media_paths?:string[];highlight_theme?:Highlight|null;created_at:string};
type CommentRow={id:string;post_id:string;author_id:string;body:string;created_at:string};
type ChatThread={id:string;title:string|null;thread_type:string;last_message_at:string|null;deleted_at:string|null};
type Membership={thread_id:string;chat_threads:ChatThread|ChatThread[]|null};
function dateText(date:string,options:Intl.DateTimeFormatOptions) {return new Date(date+"T12:00:00Z").toLocaleDateString("en-US",{...options,timeZone:"UTC"});}
const mediaPaths=(p:PostRow)=>[...new Set([...(p.media_paths??[]),...(p.image_path?[p.image_path]:[])])];
const isVideo=(path:string)=>/\.(mp4|webm|mov)$/i.test(path);
export default async function DashboardPage({searchParams}:{searchParams:Promise<{post?:string}>}){
 const requested=(await searchParams).post;
 const focusPost=requested&&/^[0-9a-f-]{36}$/i.test(requested)?requested:undefined;
 const sb=await createClient();
 const {data:{user},error:authError}=await sb.auth.getUser();
 if(!user&&isTemporarySessionError(authError))return <SessionRetry href="/dashboard"/>;
 if(!user)redirect("/login?next=/dashboard");
 const [profile,peopleResult,journal,images,eventsResult,connections,findResult,cachesResult,admin,profileHref,postResult,awardsResult,memberships,ownMedia,stickerResult,connectedBirthdays,sharedFacts,petopiaAccess]=await Promise.all([
  sb.from("profiles").select("first_name,last_name").eq("id",user.id).maybeSingle(),
  sb.from("people").select("id,linked_user_id,first_name,last_name,display_name,birth_date,death_date,is_living,profile_photo_path,cover_photo_path,cover_photo_position_x,cover_photo_position_y").eq("created_by_user_id",user.id),
  sb.from("journal_entries").select("id,title,entry_date,created_at,source_home_post_id").eq("user_id",user.id).order("entry_date",{ascending:false}),
  sb.from("journal_entry_images").select("id",{count:"exact",head:true}).eq("user_id",user.id),
  sb.from("person_life_events").select("id,person_id,event_type,title,event_date").eq("created_by_user_id",user.id),
  sb.rpc("chat_connected_user_ids"),sb.rpc("get_my_treasure_box_find_history"),sb.rpc("get_trailhead_caches"),
  sb.rpc("is_legacy_link_admin"),getProfileNavHref(user.id),
  sb.from("home_feed_posts").select("id,author_id,body,image_path,media_paths,highlight_theme,created_at").order("created_at",{ascending:false}).limit(40),
  sb.from("home_trophy_awards").select("trophy_key,earned_at").eq("user_id",user.id).order("earned_at",{ascending:false}),
  sb.from("chat_thread_members").select("thread_id,chat_threads(id,title,thread_type,last_message_at,deleted_at)").eq("user_id",user.id).is("left_at",null),
  sb.from("home_feed_posts").select("id,author_id,body,image_path,media_paths,created_at").eq("author_id",user.id),
  sb.from("home_feed_posts").select("id,sticker_keys").order("created_at",{ascending:false}).limit(40),
  sb.rpc("get_connected_family_birthdays"),sb.rpc("get_connected_family_profile_facts"),sb.rpc("petopia_access")
 ]);
 const canPlay=petopiaAccess.data===true||(admin.data===true&&petopiaAccess.error?.code==="PGRST202");
 const enhanced=!postResult.error&&!journal.error;
 // Preserve existing journal and feed reads until the additive database migration is available.
 const [oldJournal,oldPosts]=await Promise.all([
  journal.error?sb.from("journal_entries").select("id,title,entry_date,created_at").eq("user_id",user.id).order("entry_date",{ascending:false}):Promise.resolve(null),
  postResult.error?sb.from("home_feed_posts").select("id,author_id,body,image_path,created_at").order("created_at",{ascending:false}).limit(40):Promise.resolve(null)
 ]);
 const shared=indexSharedProfiles((sharedFacts.data??[]) as SharedProfileFacts[]);
 const people=((peopleResult.data??[]) as HomePerson[]).map(local=>{const synced=synchronizeProfile(local,shared);return {...local,first_name:synced.first_name,last_name:synced.last_name,display_name:synced.display_name};});
 const self=people.find(p=>p.linked_user_id===user.id);
 const first=profile.data?.first_name||self?.first_name||"";
 const name=self?personName(self):[first,profile.data?.last_name].filter(Boolean).join(" ")||"LegacyLink member";
 const entries=(oldJournal?.data??journal.data??[]) as (JournalDay&{source_home_post_id?:string|null})[];
 const finds=((findResult.data??[]) as HuntFind[]).sort((a,b)=>b.found_at.localeCompare(a.found_at));
 const distinctFinds=new Set(finds.map(f=>f.cache_id)).size;
 const connectionIds=[...new Set((connections.data??[]) as string[])].filter(id=>id!==user.id);
 const eventRows=(eventsResult.data??[]) as LifeDate[];
 const today=isoDay(new Date());
 const special=upcomingDates(people.filter(p=>p.linked_user_id!==user.id),eventRows,today,((connectedBirthdays.data??[]) as ConnectedBirthday[]).filter(p=>p.account_id!==user.id&&connectionIds.includes(p.account_id)));
 const awardRows=(awardsResult.data??[]) as {trophy_key:string;earned_at:string}[];
 const awardKeys=new Set(awardRows.map(a=>a.trophy_key));const awardDate=new Map(awardRows.map(a=>[a.trophy_key,a.earned_at]));
 const photoCount=(images.count??0)+((ownMedia.data??[]) as PostRow[]).reduce((sum,p)=>sum+mediaPaths(p).filter(path=>!isVideo(path)).length,0);
 const trophyRows=[...trophies({journal:entries.length,photos:images.count??0,finds:distinctFinds,connections:connectionIds.length},awardKeys).map(t=>({...t,earnedAt:awardDate.get(t.key)})),...monthlyTrophies(entries,today,awardRows)];
 const newTrophies=trophyRows.filter(t=>t.earned&&!awardKeys.has(t.key)&&(!t.challenge||enhanced));
 if(!awardsResult.error&&newTrophies.length){const {error}=await sb.from("home_trophy_awards").upsert(newTrophies.map(t=>({user_id:user.id,trophy_key:t.key})),{onConflict:"user_id,trophy_key",ignoreDuplicates:true});if(!error)for(const t of newTrophies)t.earnedAt=new Date().toISOString();}
 const posts=(oldPosts?.data??postResult.data??[]) as PostRow[];if(focusPost&&!posts.some(p=>p.id===focusPost)){
   const {data}=await sb.from("home_feed_posts").select("id,author_id,body,image_path,media_paths,highlight_theme,created_at").eq("id",focusPost).maybeSingle();
   if(data)posts.push(data as PostRow);
 }
 const postIds=posts.map(p=>p.id);
 const threads=((memberships.data??[]) as Membership[]).flatMap(m=>{const t=Array.isArray(m.chat_threads)?m.chat_threads[0]:m.chat_threads;return t&&!t.deleted_at&&t.last_message_at?[t]:[];}).sort((a,b)=>(b.last_message_at??"").localeCompare(a.last_message_at??"")).slice(0,5);
 const [likes,comments,photo,cover,feedImages,threadMembers]=await Promise.all([
  postIds.length?sb.from("home_feed_likes").select(enhanced?"post_id,user_id,kind":"post_id,user_id").in("post_id",postIds):Promise.resolve({data:[],error:null}),
  postIds.length?sb.from("home_feed_comments").select("id,post_id,author_id,body,created_at").in("post_id",postIds).order("created_at",{ascending:true}).limit(500):Promise.resolve({data:[],error:null}),
  self?.profile_photo_path?sb.storage.from("person-photos").createSignedUrl(self.profile_photo_path,3600):Promise.resolve({data:null}),
  self?.cover_photo_path?sb.storage.from("person-cover-photos").createSignedUrl(self.cover_photo_path,3600):Promise.resolve({data:null}),
  signStoragePaths(sb,"home-feed-private",posts.flatMap(mediaPaths),3600),
  threads.length?sb.from("chat_thread_members").select("thread_id,user_id").in("thread_id",threads.map(t=>t.id)).is("left_at",null):Promise.resolve({data:[]})
 ]);
 const avatar=photo.data?.signedUrl??null,coverUrl=cover.data?.signedUrl??null, commentRows=(comments.data??[]) as CommentRow[];
 const members=(threadMembers.data??[]) as {thread_id:string;user_id:string}[];
 const ids=[...new Set([user.id,...connectionIds,...posts.map(p=>p.author_id),...commentRows.map(c=>c.author_id),...members.map(m=>m.user_id)])];
 const [namesResult,photosResult]=await Promise.all([sb.rpc("read_chat_names",{user_ids:ids}),sb.rpc("read_chat_profile_photos",{user_ids:ids})]);
 const names=new Map(((namesResult.data??[]) as {id:string;first_name:string|null;last_name:string|null}[]).map(p=>[p.id,[p.first_name,p.last_name].filter(Boolean).join(" ")]));
 const ownPeopleByUser=new Map(people.filter(p=>p.linked_user_id).map(p=>[p.linked_user_id!,personName(p)]));
 const resolveName=(id:string)=>id===user.id?name:ownPeopleByUser.get(id)||names.get(id)||"Family member";
 const paths=(photosResult.data??[]) as {user_id:string;photo_path:string}[];
 const signed=await signStoragePaths(sb,"person-photos",paths.map(p=>p.photo_path),3600);
 const avatars=new Map(paths.map(p=>[p.user_id,signed.get(p.photo_path)??null]));avatars.set(user.id,avatar);
 const friends:RecentChat[]=threads.map(t=>{const participants=members.filter(m=>m.thread_id===t.id&&m.user_id!==user.id).map(m=>m.user_id);return {id:t.id,name:t.title||participants.map(resolveName).join(", ")||"Family chat",url:participants.length===1?avatars.get(participants[0])??null:null,members:participants};});
 const reactions=(likes.data??[]) as unknown as {post_id:string;user_id:string;kind?:Reaction}[];
 const saved=new Set(entries.map(e=>e.source_home_post_id).filter(Boolean));
 const stickerMap=new Map((stickerResult.data??[]).map(p=>[p.id,validHomeStickers(p.sticker_keys)]));
 const feed:FeedPost[]=posts.map(p=>{
  const rs=reactions.filter(l=>l.post_id===p.id), own=rs.find(l=>l.user_id===user.id), media=mediaPaths(p);
  return {id:p.id,authorId:p.author_id,author:resolveName(p.author_id),avatar:avatars.get(p.author_id)??null,body:p.body,stickerKeys:stickerMap.get(p.id)??[],date:p.created_at,mediaPaths:media,media:media.flatMap(path=>{const url=feedImages.get(path);return url?[{path,url,video:isVideo(path)}]:[]}),highlight:p.highlight_theme??null,likeCount:rs.filter(l=>!l.kind||l.kind==="like").length,heartCount:rs.filter(l=>l.kind==="heart").length,reaction:own?(own.kind??"like"):null,journalSaved:saved.has(p.id),comments:commentRows.filter(c=>c.post_id===p.id).map(c=>({id:c.id,authorId:c.author_id,author:resolveName(c.author_id),body:c.body,date:c.created_at}))};
 });
 const trophyHref=profileHref.startsWith("/people/")?`${profileHref}#trophies`:"/profile/trophies";
 const activities:PersonalActivity[]=[
  ...entries.slice(0,6).map(e=>({id:e.id,title:"You wrote a journal entry",date:e.created_at,kind:"journal" as const,href:`/journal/${e.id}/edit`,shareText:null})),
  ...finds.slice(0,6).map(f=>({id:f.find_id,title:`You discovered ${f.title}`,date:f.found_at,kind:"trail" as const,href:`/trailhead?find=${f.find_id}`,shareText:`I discovered ${f.title} on Trailhead!`})),
  ...awardRows.slice(0,6).flatMap(a=>{const t=trophyRows.find(t=>t.key===a.trophy_key);return t?[{id:a.trophy_key,title:`You earned ${t.title}`,date:a.earned_at,kind:"trophy" as const,href:trophyHref,shareText:`I earned the ${t.title} badge on LegacyLink!`}]:[];})
 ];
 return <AppShell active="home" userName={name} userEmail={user.email} profileHref={profileHref} isAdmin={Boolean(admin.data)} contentClassName="bg-sand">
 <div className="home-wrap"><h1 className="home-welcome">Welcome back{first?<>, <em>{first}.</em></>:"."}</h1>
 <div className="home-grid">
 <aside className="home-left min-w-0 space-y-5 md:space-y-7">
 <section className="home-card home-profile overflow-hidden !p-0"><div className="relative h-32 bg-forest md:h-36">{coverUrl?<img src={coverUrl} alt="" className="h-full w-full object-cover" style={{objectPosition:`${self?.cover_photo_position_x??50}% ${self?.cover_photo_position_y??50}%`}}/>:<div className="absolute inset-0 bg-[url('/images/topo-background-teal.webp')] bg-cover opacity-70"/>}</div><div className="relative px-4 pb-4 pt-12"><div className="absolute -top-10 left-1/2 -translate-x-1/2 rounded-full border-4 border-night-sky"><Avatar name={name} url={avatar} size="h-[72px] w-[72px]"/></div><div className="text-center"><h2 className="text-2xl">{name}</h2><Link className="home-view-profile" href={profileHref}>View profile <HomeIcon name="chevron" className="h-3 w-3"/></Link></div>
 <div className="my-3 grid grid-cols-3 gap-1 text-center">{[{v:connections.error?"—":connectionIds.length,n:"Connections",href:"/family"},{v:images.error?"—":photoCount,n:"Photos",href:profileHref.startsWith("/people/")?`${profileHref}#photos`:"/profile/gallery"},{v:eventsResult.error?"—":eventRows.filter(e=>e.person_id===self?.id).length,n:"Milestones",href:profileHref+"#milestones"}].map(s=><Link href={s.href} key={s.n}><p className="text-xl font-bold tabular-nums">{s.v}</p><p className="text-[11px] font-medium text-night-sky/75">{s.n}</p></Link>)}</div><div className="divide-y divide-night-sky/40 text-sm font-medium"><Link href="/profile" className="flex items-center gap-2 py-3"><HomeIcon name="user"/><span className="flex-1">Account settings</span><HomeIcon name="chevron" className="h-4 w-4"/></Link><Link href="/profile/devices" className="flex items-center gap-2 py-3"><HomeIcon name="device"/><span className="flex-1">My devices {admin.data!==true&&<span className="ml-1 text-[10px] font-normal">Coming soon</span>}</span><HomeIcon name="chevron" className="h-4 w-4"/></Link>{canPlay&&<Link href="/petopia" className="flex items-center gap-2 py-3"><span aria-hidden className="text-lg">🐾</span><span className="flex-1">Petopia</span><HomeIcon name="chevron" className="h-4 w-4"/></Link>}</div></div></section>
 <JournalStreak entries={entries} today={today} available={!journal.error||!oldJournal?.error}/>
 <TrophyCase items={trophyRows} href={trophyHref}/>
 <section className="home-card"><div className="home-card-heading"><h2>Upcoming moments</h2></div>{special.length?special.slice(0,5).map(e=><Link href={e.personId?`/moments/${e.personId}?occasion=${e.kind}`:e.accountId?`/moments/${e.accountId}?account=1&occasion=${e.kind}`:"/family/connect"} key={e.id} className="mb-3 flex items-center gap-3 last:mb-0"><span className={`grid w-11 shrink-0 place-items-center rounded-lg p-1.5 ${e.kind==="remembrance"?"bg-night-sky/5":e.kind==="anniversary"?"bg-coral/15":"bg-sunshine/60"}`}><span className="text-[10px] font-bold uppercase">{dateText(e.date,{month:"short"})}</span><span className="text-lg font-bold">{Number(e.date.slice(-2))}</span></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold">{e.label}</span><span className="text-xs text-night-sky/65">{e.days===0?"Today":e.days===1?"Tomorrow":`In ${e.days} days`} · {e.kind==="remembrance"?"In remembrance":e.kind}</span></span></Link>):<p className="home-muted">Birthdays, anniversaries and remembrance dates from your family tree and connected family appear here.</p>}</section>
 </aside>
 <div className="home-center min-w-0">{focusPost&&!postIds.includes(focusPost)&&<p role="status" className="home-card">This post is no longer available.</p>}<HomeFeed key={focusPost||"feed"} focusPost={focusPost} userId={user.id} name={name} avatar={avatar} posts={feed} activities={activities} available={!(oldPosts?.error??postResult.error)&&!likes.error&&!comments.error} enhanced={enhanced} stickersAvailable={!stickerResult.error}/></div>
 <aside className="home-right min-w-0 space-y-5 md:space-y-7"><Friends people={friends}/><TrailheadWidget finds={finds} caches={(cachesResult.data??[]) as HuntCandidate[]} today={today} available={!findResult.error&&!cachesResult.error}/>{canPlay&&admin.data===true?<PetHub compact/>:<PetopiaAd/>}</aside>
 </div></div></AppShell>;
}
