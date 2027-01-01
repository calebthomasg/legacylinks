"use client";

import Link from "next/link";
import Image from "next/image";
import Center,{Bell,DemoContext,type Inbox,sample} from "@/components/notifications/Center";
import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/utils/supabase/client";
import { ChatPresenceHeartbeat } from "@/components/chat/useChatActivity";
import LogoutButton from "@/components/auth/LogoutButton";

type AppShellProps = {
  active?: "home"|"journal"|"trailhead"|"tree"|"gallery"|"family"|"find-family"|"family-chat"|"profile"|"blog"|"petopia"|null;
  demoNotifications?:boolean; userEmail?: string|null; userName?: string|null; profileHref?: string; isAdmin?: boolean; children:React.ReactNode; contentClassName?:string;
};
function getPrimaryLinks(profileHref:string){return [{href:"/dashboard",label:"Home",active:"home"},{href:"/trailhead",label:"Trailhead",active:"trailhead"},{href:"/family-chat",label:"Family Chat",active:"family-chat"},{href:"/journal",label:"Journal",active:"journal"},{href:"/tree",label:"Family Tree",active:"tree"},{href:"/gallery",label:"Memories",active:"gallery"},{href:"/blog",label:"Blog",active:"blog"},{href:"/petopia",label:"Petopia",active:"petopia"},{href:profileHref,label:"Profile",active:"profile"},{href:"/family",label:"Manage Family",active:"family"},{href:"/family/connect",label:"Find Family",active:"find-family"}] as const}
export default function AppShell({active,demoNotifications=false,userEmail,userName="LegacyLink",profileHref="/family",isAdmin=false,children,contentClassName="bg-sand"}:AppShellProps) {
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const shellRef = useRef<HTMLElement>(null);
  const isFamilyChat = active === "family-chat";
  const primaryLinks = getPrimaryLinks(profileHref);
  const live = useNavigationCounts(userEmail);
  const [example,setExample]=useState<Inbox|null>(null);
  const [open,setOpen]=useState(false);
  const close=useCallback(()=>setOpen(false),[]);
  const preview:Counts={fresh:example?.fresh??6};
  if(demoNotifications)for(const n of example?.items??[])if(!n.opened)preview[n.area]=(preview[n.area]||0)+1;
  const counts=demoNotifications?preview:live;
  if(demoNotifications&&example)preview["family-chat"]=1+example.items.filter(n=>n.area==="family-chat"&&n.kind!=="message"&&!n.opened).length;
  const bell=<Bell count={counts.fresh??0} open={open} toggle={()=>{
    if(!open&&demoNotifications)setExample(prev=>({...prev??sample(),fresh:0}));
    setOpen(v=>!v);
  }}/>;

  useEffect(() => {
    const shell = shellRef.current;
    const viewport = window.visualViewport;
    if (!isFamilyChat || !shell || !viewport) return;
    let frame = 0;

    function updateViewport() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!viewport || !shell) return;
        // Match the absolute frame to the visible area in document coordinates.
        // Safari can scroll the document and pan the visual viewport on focus.
        shell.style.setProperty("--chat-viewport-top", `${Math.max(0, viewport.pageTop)}px`);
        shell.style.setProperty("--chat-viewport-height", `${viewport.height}px`);
      });
    }

    updateViewport();
    viewport.addEventListener("resize", updateViewport);
    viewport.addEventListener("scroll", updateViewport);
    window.addEventListener("resize", updateViewport);
    window.addEventListener("scroll", updateViewport, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      viewport.removeEventListener("resize", updateViewport);
      viewport.removeEventListener("scroll", updateViewport);
      window.removeEventListener("resize", updateViewport);
      window.removeEventListener("scroll", updateViewport);
      shell.style.removeProperty("--chat-viewport-top");
      shell.style.removeProperty("--chat-viewport-height");
    };
  }, [isFamilyChat]);

  useEffect(() => {
    if (!isMobileNavOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    if (isFamilyChat) return () => window.removeEventListener("keydown", closeOnEscape);

    const scrollY = window.scrollY;
    const { style } = document.body;
    const previous = { position: style.position, top: style.top, width: style.width, overflow: style.overflow };
    style.position = "fixed";
    style.top = `-${scrollY}px`;
    style.width = "100%";
    style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", closeOnEscape);
      Object.assign(style, previous);
      window.scrollTo(0, scrollY);
    };
  }, [isFamilyChat, isMobileNavOpen]);
const accountFooter = (
  <>
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-night-sky">{userName}</p>
        {userEmail && <p className="truncate text-xs text-night-sky/60">{userEmail}</p>}
      </div>
      <Link href="/profile" aria-label="Account settings" title="Account settings"
        onClick={() => setIsMobileNavOpen(false)}
        className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-night-sky/70 hover:bg-sand hover:text-night-sky focus-visible:outline-2 focus-visible:outline-teal">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831 2.34 2.34 0 0 1 2.33-4.033 2.34 2.34 0 0 0 3.32-1.915Z"/>
          <circle cx="12" cy="12" r="3"/>
        </svg>
      </Link>
    </div>
    <div className="mt-4"><LogoutButton/></div>
  </>
);
const nav=()=><div className="space-y-1">{primaryLinks.map(link=><SidebarLink key={link.href} href={link.href} active={active===link.active} onClick={()=>{setIsMobileNavOpen(false)}}>{link.label}<ActivityBadge count={counts[link.active]} mobile /></SidebarLink>)}<SidebarLink href="/profile/devices" onClick={()=>setIsMobileNavOpen(false)}>My devices <span className="text-xs font-normal">Coming soon</span></SidebarLink>{isAdmin&&<SidebarLink href="/admin" onClick={()=>setIsMobileNavOpen(false)}>Admin</SidebarLink>}</div>;
const topLinks=primaryLinks.slice(0,8);
return <main ref={shellRef} data-family-chat-viewport={isFamilyChat || undefined} className={`min-h-screen bg-white text-night-sky ${isFamilyChat ? "max-lg:absolute max-lg:inset-x-0 max-lg:top-[var(--chat-viewport-top,0px)] max-lg:h-[var(--chat-viewport-height,100dvh)] max-lg:min-h-0 max-lg:overflow-hidden" : ""}`}>{userEmail && <ChatPresenceHeartbeat />}<div className={`flex min-h-screen flex-col ${isFamilyChat ? "max-lg:h-full max-lg:min-h-0" : ""}`}>
<header className="sticky top-0 z-40 hidden h-16 shrink-0 items-center gap-4 border-b border-night-sky/10 bg-white px-5 shadow-sm lg:flex xl:px-8">
  <Link href="/dashboard" className="shrink-0"><Image src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" width={224} height={45} className="h-auto w-32 xl:w-44 2xl:w-56" priority/></Link>
  <nav aria-label="Main navigation" className="flex min-w-0 flex-1 items-center justify-end gap-0 self-stretch xl:gap-2 2xl:gap-5">{topLinks.map(link=><Link key={link.href} href={link.href} aria-current={active===link.active?"page":undefined} className={`home-nav-link relative flex shrink-0 items-center gap-1 px-1 text-sm font-semibold transition xl:px-2 xl:text-base 2xl:px-3 2xl:text-lg ${active===link.active?"text-night-sky":"text-night-sky hover:underline"}`}>{link.active==="petopia"?<Image src="/images/dashboard/petopia-wordmark.svg" alt="Petopia" width={102} height={31} className="h-auto w-[78px] 2xl:w-[102px]"/>:link.label}<ActivityBadge count={counts[link.active]} /></Link>)}</nav>{bell}
</header>
<section className={`min-w-0 flex-1 ${contentClassName} ${isFamilyChat ? "max-lg:relative max-lg:flex max-lg:h-full max-lg:flex-col max-lg:overflow-hidden" : ""}`}><header data-family-chat-navigation={isFamilyChat || undefined} className={`z-[60] border-b border-night-sky/10 bg-white px-4 py-4 shadow-sm lg:hidden ${isFamilyChat ? "relative shrink-0" : "fixed inset-x-0 top-0"}`}><div className="grid grid-cols-[44px_1fr_44px] items-center gap-3"><button type="button" onClick={()=>setIsMobileNavOpen(true)} className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-night-sky/15 bg-white text-night-sky shadow-sm" aria-label="Open navigation" aria-expanded={isMobileNavOpen}><span className="flex w-5 flex-col gap-1.5"><span className="h-0.5 rounded-full bg-current"/><span className="h-0.5 rounded-full bg-current"/><span className="h-0.5 rounded-full bg-current"/></span></button><Link href="/dashboard" className="block"><Image src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" width={224} height={45} className="mx-auto h-auto w-40" priority/></Link>{bell}</div></header>{!isFamilyChat && <div className="h-[77px] lg:hidden" aria-hidden="true"/>}<div className={`${isFamilyChat ? "absolute" : "fixed"} inset-0 z-[70] lg:hidden ${isMobileNavOpen?"pointer-events-auto":"pointer-events-none"}`} aria-hidden={!isMobileNavOpen}><button type="button" onClick={()=>setIsMobileNavOpen(false)} className={`absolute inset-0 bg-night-sky/40 transition-opacity ${isMobileNavOpen?"opacity-100":"opacity-0"}`} aria-label="Close navigation"/><aside className={`relative flex ${isFamilyChat ? "h-full" : "h-dvh"} w-[min(82vw,320px)] flex-col overflow-hidden border-r border-night-sky/10 bg-white shadow-2xl transition-transform duration-300 ${isMobileNavOpen?"translate-x-0":"-translate-x-full"}`}><div className="shrink-0 border-b border-night-sky/10 px-6 py-6"><div className="flex items-center justify-between gap-4"><Link href="/dashboard" className="block" onClick={()=>setIsMobileNavOpen(false)}><Image src="/images/dashboard/legacylink-wordmark.svg" alt="LegacyLink" width={224} height={45} className="h-auto w-44" priority/></Link><button type="button" onClick={()=>setIsMobileNavOpen(false)} className="flex h-10 w-10 items-center justify-center rounded-full border border-night-sky/15 text-xl leading-none text-night-sky" aria-label="Close navigation">×</button></div></div><nav className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-4 py-6" aria-label="Main navigation">{nav()}</nav><div className="shrink-0 border-t border-night-sky/10 bg-white px-6 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{accountFooter}</div></aside></div><DemoContext.Provider value={{example,setExample}}>{open&&<Center close={close} demo={demoNotifications}/>}{children}</DemoContext.Provider></section></div></main>}
function SidebarLink({href,children,active=false,disabled=false,onClick}:{href:string;children:React.ReactNode;active?:boolean;disabled?:boolean;onClick?:()=>void}){if(disabled)return <div className="flex items-center justify-between rounded-2xl px-4 py-3 text-[15px] font-medium text-night-sky/40"><span>{children}</span></div>;return <Link href={href} onNavigate={onClick} className={`flex items-center justify-between rounded-2xl px-4 py-3 text-[15px] font-medium transition ${active?"bg-night-sky text-white":"text-night-sky/75 hover:bg-sand hover:text-night-sky"}`}><span className="flex w-full items-center gap-2">{children}</span></Link>}

type Counts = Record<string, number>;
const emptyCounts: Counts = {};

function ActivityBadge({ count, mobile, menu }: { count?: number; mobile?: boolean; menu?: boolean }) {
  if (!count) return null;
  const position = mobile ? "ml-auto" : menu ? "absolute -right-2 -top-2" : "absolute right-0 top-1";
  return (
    <span className={`${position} inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-coral px-1 text-[11px] font-bold leading-none tabular-nums text-white`}>
      <span aria-hidden="true" style={{textBox:"trim-both cap alphabetic"} as React.CSSProperties}>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{count} unread</span>
    </span>
  );
}

function useNavigationCounts(userEmail: string|null|undefined) {
  const [result, setResult] = useState<{ account: string; counts: Counts } | null>(null);

  useEffect(() => {
    if (!userEmail) return;
    const supabase = createClient();
    let active = true;
    let refreshing = false;
    let needsAnotherCount = false;
    let timer: number | undefined;

    async function refresh() {
      if (!active || document.hidden || !navigator.onLine) return;
      if (refreshing) {
        needsAnotherCount = true;
        return;
      }
      refreshing = true;
      try {
        const {data,error}=await supabase.rpc("notification_center",{command:"counts"});
        if (!active) return;
        if (!error && data) {

          setResult({ account: userEmail!, counts: data });
        } else if (error?.code === "PGRST202") {
          // Preserve existing message badges during a staggered migration.
          const fallback = await supabase.rpc("count_unread_chat_messages");
          if (active && !fallback.error) setResult({ account: userEmail!, counts: { "family-chat": fallback.data } });
        }
      } finally {
        refreshing = false;
        if (active && needsAnotherCount) {
          needsAnotherCount = false;
          scheduleRefresh();
        }
      }
    }

    function scheduleRefresh() {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void refresh(), 150);
    }

    const channel = supabase.channel("family-chat-navigation-unread")
      .on("postgres_changes", { schema: "public", table: "inbox_revisions", event: "INSERT" }, scheduleRefresh)
      .on("postgres_changes", { schema: "public", table: "inbox_revisions", event: "UPDATE" }, scheduleRefresh)
      .on("postgres_changes", { schema: "public", table: "chat_messages", event: "*" }, scheduleRefresh)
      .on("postgres_changes", { schema: "public", table: "chat_thread_members", event: "*" }, scheduleRefresh)
      .subscribe((status) => { if (status === "SUBSCRIBED") scheduleRefresh(); });

    void refresh();
    document.addEventListener("visibilitychange", scheduleRefresh);
    window.addEventListener("focus", scheduleRefresh);
    window.addEventListener("legacy:inbox", scheduleRefresh);
    const fallback = window.setInterval(refresh, 30000);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.clearInterval(fallback);
      document.removeEventListener("visibilitychange", scheduleRefresh);
      window.removeEventListener("focus", scheduleRefresh);
      window.removeEventListener("legacy:inbox", scheduleRefresh);
      void supabase.removeChannel(channel);
    };
  }, [userEmail]);

  return result && result.account===userEmail ? result.counts : emptyCounts;
}
