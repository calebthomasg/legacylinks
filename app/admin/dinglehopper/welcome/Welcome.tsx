"use client";
import {useState} from "react";
import Link from "next/link";
import Pilot from "@/app/profile/devices/activate/Pilot";
import {Scan} from "../simulator/Pairing";
import s from "./welcome.module.css";
const choices=[
 {id:"a",name:"Avery",linked:true,assigned:false},
 {id:"b",name:"Miles",linked:true,assigned:true},
 {id:"c",name:"Sky",linked:false,assigned:false}
];
function Valley(){
 return <svg className={s.art} viewBox="0 0 480 480" aria-hidden="true">
  <defs>
   <linearGradient id="sky" x2="0" y2="1"><stop stopColor="#101f51"/><stop offset=".34" stopColor="#15577a"/><stop offset=".56" stopColor="#4fc8c5"/><stop offset=".7" stopColor="#ffce86"/></linearGradient>
   <linearGradient id="light" x2="0" y2="1"><stop stopColor="#fff7cc"/><stop offset="1" stopColor="#ffaf3e"/></linearGradient>
   <path id="pine" d="M0 0l-8 20h4l-9 14h6l-10 15h14v8h6v-8h14L7 34h6L4 20h4Z"/>
  </defs>
  <path fill="url(#sky)" d="M0 0h480v480H0z"/>
  <g fill="#fff5d7">{[[69,136],[365,98],[300,43],[114,75],[402,154],[265,78],[62,210],[342,63],[153,52],[183,89]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3+1}/>)}</g>
  <g className={s.star} fill="#ffd667"><path d="M240 38q2 23 19 25-17 2-19 24-3-22-20-24 17-2 20-25"/><path d="M218 39l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"/></g>
  <g className={s.sun}><circle cx="240" cy="298" r="79" fill="#ffeaac" opacity=".18"/><circle cx="240" cy="298" r="61" fill="#ffe098" opacity=".32"/><circle cx="240" cy="298" r="47" fill="url(#light)"/></g>
  <path fill="#72aeba" d="M0 303 150 230l106 85 104-94 120 67v100H0Z"/>
  <path fill="#285582" d="M0 280 99 179l151 151 125-139 105 81v100H0Z"/>
  <path fill="#dff7ed" d="m54 225 45-46 56 56-43-24-6 16-16-20Zm279 13 42-47 52 40-40-15-11 15-9-12Z"/>
  <path fill="#296b87" d="m99 179 151 151-87-34-51-85 43 24Z"/>
  <path fill="#3d9a9a" d="M0 257Q112 237 238 314q114-54 242-64v147H0Z"/>
  <path fill="#0c696d" d="M0 285q92-22 228 43 187-89 252-51v190H0Z"/>
  <path fill="#0b434e" d="M0 279q78 3 200 72 175-31 280-66v195H0Z"/>
  <g fill="#0b434e">{[[32,190,2.2],[75,242,1.6],[105,281,.85],[405,243,1.5],[443,207,2],[365,288,.7]].map(([x,y,z],i)=><use key={i} href="#pine" transform={`translate(${x} ${y}) scale(${z})`}/>)}</g>
  <path fill="#082844" d="M0 327q190 84 480-12v165H0Z"/>
  <path fill="#ffd078" d="M235 307q92 13 9 28t22 35q119 20-1 110h-95q184-67 79-100-107-31-10-49 76-12-4-24"/>
 </svg>
}
export default function Welcome({practice=false}:{practice?:boolean}){
 const [phase,set]=useState<"welcome"|"scan"|"pin"|"confirm"|"done">(practice?"pin":"welcome");
 const [person,assign]=useState("");
 const reset=()=>{set("welcome");assign("")};
 const done=phase==="done",qr=phase==="scan"||phase==="pin",confirming=phase==="confirm";
 return <main className={s.shell}>
  <nav><Link href="/admin/dinglehopper">‹ Inventory</Link><b>Setup preview</b><button onClick={reset}>Start over</button></nav>
  <div className={s.pair}>
   <section className={s.unit}>
    <div className={s.dial}><div className={s.face} key={qr?"qr":phase}>
     {qr?<div className={s.scan}><b>Scan with your phone</b><Scan url={"https://legacylinks-git-preview-simulator-0d6bf1-calebthomasgs-projects.vercel.app"+"/admin/dinglehopper/welcome?practice=1"}/><strong>PIN 4827 1306</strong></div>:
     confirming?<div className={s.confirm}><h2>Same code on<br/>your phone?</h2><strong>A4F209</strong><button onClick={()=>set("done")}>Confirm link</button><button className={s.decline} onClick={()=>{assign("");set("scan")}}>Decline</button></div>:
     <><Valley/><h1>{done?<>You’re ready!</>:<>Hello,<br/>Trailblazer!</>}</h1>
      {done?<p>Time to explore.</p>:<button className={s.start} onClick={()=>set("scan")}>Get started <span>→</span></button>}</>}
    </div></div>
    <small>Practice Dinglehopper</small>
   </section>
   <section className={s.phone}>
    {phase==="welcome"||phase==="scan"?<div className={s.hint}>
     <small>Practice mode</small>
     <h2>{qr?"Try the phone step":"A first look at setup"}</h2>
     <p>{qr?"Select Simulate scan below. Then type the eight digits shown on the round display.":"Tap Get started on the round display. This preview uses sample names and won’t connect a real device."}</p>
     {qr&&<button onClick={()=>set("pin")}>Simulate scan</button>}
    </div>:<Pilot key={done?"done":"practice"} demo={name=>{assign(name);set("confirm")}} initial={done?{state:"active",assigned:person}:{state:"ready",choices}} email="parent@example.com" ticket="practice"/>}
   </section>
  </div>
 </main>;
}
