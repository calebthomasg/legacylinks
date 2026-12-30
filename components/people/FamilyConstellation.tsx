import Link from "next/link";
import Image from "next/image";
type Member={name:string;photo:string|null};
type Relative=Member&{id:string;relation:string};
function Portrait({person,size}:{person:Member;size:number}){
 return <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-teal/15 text-sm font-bold text-forest ring-2 ring-white shadow-sm" style={{width:size,height:size}}>{person.photo?<Image src={person.photo} alt="" width={size} height={size} unoptimized className="h-full w-full object-cover"/>:person.name.split(" ").filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase()}</span>;
}
export default function FamilyConstellation({center,members}:{center:Member;members:Relative[]}){
 const positions=members.map((m,i)=>{const a=-Math.PI/2+i*2*Math.PI/members.length;return {...m,x:50+36*Math.cos(a),y:50+36*Math.sin(a)};});
 return <><div className="relative mx-auto aspect-square max-w-[320px] rounded-full bg-[radial-gradient(circle_at_center,#c6e5dd_0%,#f4f8f6_35%,#fff_72%)]">
 <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="36" stroke="#d5e4de" fill="none" strokeDasharray="2 2" strokeWidth=".5"/>{positions.map(m=><line key={m.id} x1="50" y1="50" x2={m.x} y2={m.y} stroke="#7db9a9" strokeWidth=".6"/>)}</svg>
 <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"><Portrait person={center} size={64}/><p className="mt-1 max-w-24 truncate text-xs font-extrabold">{center.name}</p></div>
 {positions.map(m=><Link key={m.id} href={`/people/${m.id}`} prefetch={false} aria-label={`${m.name}, ${m.relation}`} title={`${m.name} · ${m.relation}`} className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg focus-visible:outline-2 focus-visible:outline-forest" style={{left:`${m.x}%`,top:`${m.y}%`}}><Portrait person={m} size={44}/><span className="mt-1 max-w-[80px] truncate rounded bg-white/90 px-1 text-[10px] font-bold">{m.name.split(" ")[0]}</span></Link>)}
 </div>{members.length?<p className="mt-2 text-center text-xs text-night-sky/60">Select a family member to explore their story. More connections are listed below.</p>:<p className="text-center text-sm text-night-sky/65">Add relatives to your family tree to grow your constellation.</p>}</>;
}
