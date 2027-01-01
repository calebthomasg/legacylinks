import Link from "next/link";

export default function AccountSections({active,profileHref}:{active:"profile"|"account"|"devices";profileHref:string}) {
  const sections = [["profile","Profile",profileHref],["account","Account","/profile"],["devices","My Devices","/profile/devices"]];
  return <nav aria-label="Account sections" className="my-5 flex flex-wrap gap-x-5 border-b border-night-sky/15 text-sm font-bold">
    {sections.map(([id,label,href])=>id===active
      ? <span key={id} aria-current="page" className="border-b-2 border-forest py-3 text-forest">{label}</span>
      : <Link key={id} href={href} className="py-3 hover:text-sky-depth">{label}</Link>)}
  </nav>;
}
