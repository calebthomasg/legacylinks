import Link from "next/link";
import { redirect } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import { createClient } from "@/utils/supabase/server";
import { getProfileNavHref } from "@/utils/people/getProfileNavHref";

type Row = { source: string; action: string; section: string; total: number };
const sections: Record<string,string> = {
  header:"Top navigation", hero:"Opening banner", trailhead:"Trailhead",
  "family-chat":"Family Chat", memories:"Memories", "say-hello":"Closing invitation"
};
const channels: Record<string,string> = {
  facebook:"Facebook", instagram:"Instagram", linkedin:"LinkedIn", email:"Email",
  messenger:"Messenger", sms:"Text message", whatsapp:"WhatsApp", other:"Other websites",
  internal:"LegacyLink", direct_or_unknown:"Direct or unknown"
};
function label(key:string) {
  const name = key.replace(/_link$/,"");
  return (channels[name] || name) + (key.endsWith("_link") ? " · tagged" : "");
}
const fmt = (n:number) => n.toLocaleString("en-US");
const panel = "rounded-2xl border border-night-sky/10 bg-white p-5 shadow-sm";
export default async function Analytics({searchParams}:{searchParams:Promise<{days?:string;source?:string}>}) {
  const supabase = await createClient();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/admin/analytics");
  const {data:admin} = await supabase.rpc("is_legacy_link_admin");
  if (!admin) redirect("/dashboard");
  const q = await searchParams;
  const days = [1,7,30,90].includes(Number(q.days)) ? Number(q.days) : 30;
  const [{data,error},profileHref,{data:profile}] = await Promise.all([
    supabase.rpc("homepage_report",{p_days:days}),getProfileNavHref(user.id),
    supabase.from("profiles").select("first_name").eq("id",user.id).maybeSingle()
  ]);
  const rows = (data || []) as Row[];
  const sum = (list:Row[],action:string) => list.reduce((n,r)=>n+(r.action===action?Number(r.total):0),0);
  const sources = Array.from(new Set(rows.map(r=>r.source))).map(key=>{
    const group = rows.filter(r=>r.source===key);
    return {key,views:sum(group,"view"),clicks:sum(group,"signup_click")};
  }).sort((a,b)=>b.views-a.views || b.clicks-a.clicks);
  const source = sources.find(s=>s.key===q.source)?.key;
  const selected = source ? rows.filter(r=>r.source===source) : rows;
  const views = sum(selected,"view"), clicks = sum(selected,"signup_click");
  const ranked = Object.entries(sections).map(([key,name])=>({
    name,count:sum(selected.filter(r=>r.section===key),"signup_click")
  })).sort((a,b)=>b.count-a.count);
  return <AppShell userName={profile?.first_name||"LegacyLink Admin"} userEmail={user.email} profileHref={profileHref} isAdmin contentClassName="bg-sand">
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-8 text-night-sky sm:px-8">
      <Link className="text-sm font-semibold underline" href="/admin">← Admin portal</Link>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-4xl">Homepage analytics</h1>
          <p className="mt-2 text-sm">Includes today · Central time</p></div>
        <form className="flex items-center gap-2" action="/admin/analytics">
          <select key={days} aria-label="Reporting period" name="days" defaultValue={days} className="rounded-lg border border-night-sky/20 bg-white p-2">
            {[1,7,30,90].map(n=><option key={n} value={n}>{n===1?"Today":"Last "+n+" days"}</option>)}
          </select>
          {source && <input type="hidden" name="source" value={source}/>}
          <button className="button-primary">Refresh</button>
        </form>
      </div>
      {error ? <p role="alert" className={panel}>Couldn’t load the report. Try refreshing.</p> : <>
        {source && <p className="font-semibold">{label(source)} <Link href={"?days="+days} className="ml-3 text-sm underline">Show all sources</Link></p>}
        <div className="grid grid-cols-2 gap-3">
          {([["Page views",views],["Sign-up clicks",clicks]] as const).map(([name,n])=>
            <div key={name} className={panel}><p className="text-sm font-semibold">{name}</p><p className="mt-2 text-4xl font-semibold tabular-nums">{fmt(n)}</p></div>)}
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={panel}>
            <h2 className="text-2xl">Traffic sources</h2>
            <p className="mt-2 text-sm">Select a source to filter totals and section clicks.</p>
            {!sources.length ? <p className="mt-6">No activity in this period yet.</p> :
            <table className="mt-4 w-full text-right text-sm tabular-nums"><thead><tr><th className="text-left">Source</th><th>Views</th><th>Clicks</th></tr></thead>
              <tbody>{sources.map(s=><tr key={s.key} className={source===s.key?"bg-sky/20":"border-t border-night-sky/10"}>
                <th scope="row" className="py-3 text-left"><Link className="underline underline-offset-4" href={"?days="+days+"&source="+s.key}>{label(s.key)}</Link></th>
                <td>{fmt(s.views)}</td><td>{fmt(s.clicks)}</td></tr>)}</tbody>
            </table>}
          </section>
          <section className={panel}><h2 className="text-2xl">Sign-up clicks by section</h2>
            <p className="mt-2 text-sm">Share of clicks · {source?label(source):"All sources"}</p>
            {ranked.map(r=><div key={r.name} className="mt-4">
              <div className="flex justify-between gap-2 text-sm"><span>{r.name}</span><strong>{fmt(r.count)}</strong></div>
              <div className="mt-1.5 h-2 rounded-full bg-sand"><div className="h-full rounded-full bg-teal" style={{width:(clicks?100*r.count/clicks:0)+"%"}}/></div>
            </div>)}
          </section>
        </div>
        <p className="text-sm leading-relaxed">Views include repeat visits. Clicks count presses of sign-up buttons, even if the person didn’t complete registration. Tagged links take priority over the referring site. A missing referrer appears as direct or unknown.</p>
      </>}
    </div>
  </AppShell>;
}
