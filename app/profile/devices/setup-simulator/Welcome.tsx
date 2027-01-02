"use client";
import {useState} from "react";
import Link from "next/link";
import Pilot from "@/app/profile/devices/activate/Pilot";
// Static practice code encodes only the words "Practice only".
const practiceCode = "M0 0h1v1h-1zM1 0h1v1h-1zM2 0h1v1h-1zM3 0h1v1h-1zM4 0h1v1h-1zM5 0h1v1h-1zM6 0h1v1h-1zM8 0h1v1h-1zM10 0h1v1h-1zM11 0h1v1h-1zM12 0h1v1h-1zM14 0h1v1h-1zM15 0h1v1h-1zM16 0h1v1h-1zM17 0h1v1h-1zM18 0h1v1h-1zM19 0h1v1h-1zM20 0h1v1h-1zM0 1h1v1h-1zM6 1h1v1h-1zM8 1h1v1h-1zM11 1h1v1h-1zM14 1h1v1h-1zM20 1h1v1h-1zM0 2h1v1h-1zM2 2h1v1h-1zM3 2h1v1h-1zM4 2h1v1h-1zM6 2h1v1h-1zM8 2h1v1h-1zM9 2h1v1h-1zM10 2h1v1h-1zM14 2h1v1h-1zM16 2h1v1h-1zM17 2h1v1h-1zM18 2h1v1h-1zM20 2h1v1h-1zM0 3h1v1h-1zM2 3h1v1h-1zM3 3h1v1h-1zM4 3h1v1h-1zM6 3h1v1h-1zM9 3h1v1h-1zM10 3h1v1h-1zM12 3h1v1h-1zM14 3h1v1h-1zM16 3h1v1h-1zM17 3h1v1h-1zM18 3h1v1h-1zM20 3h1v1h-1zM0 4h1v1h-1zM2 4h1v1h-1zM3 4h1v1h-1zM4 4h1v1h-1zM6 4h1v1h-1zM8 4h1v1h-1zM9 4h1v1h-1zM11 4h1v1h-1zM12 4h1v1h-1zM14 4h1v1h-1zM16 4h1v1h-1zM17 4h1v1h-1zM18 4h1v1h-1zM20 4h1v1h-1zM0 5h1v1h-1zM6 5h1v1h-1zM14 5h1v1h-1zM20 5h1v1h-1zM0 6h1v1h-1zM1 6h1v1h-1zM2 6h1v1h-1zM3 6h1v1h-1zM4 6h1v1h-1zM5 6h1v1h-1zM6 6h1v1h-1zM8 6h1v1h-1zM10 6h1v1h-1zM12 6h1v1h-1zM14 6h1v1h-1zM15 6h1v1h-1zM16 6h1v1h-1zM17 6h1v1h-1zM18 6h1v1h-1zM19 6h1v1h-1zM20 6h1v1h-1zM9 7h1v1h-1zM10 7h1v1h-1zM0 8h1v1h-1zM3 8h1v1h-1zM4 8h1v1h-1zM5 8h1v1h-1zM6 8h1v1h-1zM7 8h1v1h-1zM8 8h1v1h-1zM10 8h1v1h-1zM11 8h1v1h-1zM13 8h1v1h-1zM16 8h1v1h-1zM18 8h1v1h-1zM19 8h1v1h-1zM20 8h1v1h-1zM2 9h1v1h-1zM4 9h1v1h-1zM5 9h1v1h-1zM7 9h1v1h-1zM8 9h1v1h-1zM10 9h1v1h-1zM12 9h1v1h-1zM13 9h1v1h-1zM14 9h1v1h-1zM18 9h1v1h-1zM19 9h1v1h-1zM0 10h1v1h-1zM1 10h1v1h-1zM2 10h1v1h-1zM4 10h1v1h-1zM5 10h1v1h-1zM6 10h1v1h-1zM7 10h1v1h-1zM10 10h1v1h-1zM11 10h1v1h-1zM12 10h1v1h-1zM13 10h1v1h-1zM14 10h1v1h-1zM17 10h1v1h-1zM19 10h1v1h-1zM20 10h1v1h-1zM1 11h1v1h-1zM4 11h1v1h-1zM5 11h1v1h-1zM7 11h1v1h-1zM9 11h1v1h-1zM12 11h1v1h-1zM15 11h1v1h-1zM18 11h1v1h-1zM1 12h1v1h-1zM3 12h1v1h-1zM6 12h1v1h-1zM7 12h1v1h-1zM8 12h1v1h-1zM9 12h1v1h-1zM10 12h1v1h-1zM11 12h1v1h-1zM13 12h1v1h-1zM15 12h1v1h-1zM16 12h1v1h-1zM17 12h1v1h-1zM19 12h1v1h-1zM20 12h1v1h-1zM8 13h1v1h-1zM10 13h1v1h-1zM11 13h1v1h-1zM13 13h1v1h-1zM14 13h1v1h-1zM16 13h1v1h-1zM18 13h1v1h-1zM20 13h1v1h-1zM0 14h1v1h-1zM1 14h1v1h-1zM2 14h1v1h-1zM3 14h1v1h-1zM4 14h1v1h-1zM5 14h1v1h-1zM6 14h1v1h-1zM8 14h1v1h-1zM9 14h1v1h-1zM11 14h1v1h-1zM12 14h1v1h-1zM13 14h1v1h-1zM16 14h1v1h-1zM17 14h1v1h-1zM18 14h1v1h-1zM0 15h1v1h-1zM6 15h1v1h-1zM8 15h1v1h-1zM9 15h1v1h-1zM10 15h1v1h-1zM12 15h1v1h-1zM13 15h1v1h-1zM14 15h1v1h-1zM15 15h1v1h-1zM16 15h1v1h-1zM17 15h1v1h-1zM18 15h1v1h-1zM19 15h1v1h-1zM20 15h1v1h-1zM0 16h1v1h-1zM2 16h1v1h-1zM3 16h1v1h-1zM4 16h1v1h-1zM6 16h1v1h-1zM8 16h1v1h-1zM9 16h1v1h-1zM10 16h1v1h-1zM15 16h1v1h-1zM16 16h1v1h-1zM17 16h1v1h-1zM19 16h1v1h-1zM0 17h1v1h-1zM2 17h1v1h-1zM3 17h1v1h-1zM4 17h1v1h-1zM6 17h1v1h-1zM8 17h1v1h-1zM9 17h1v1h-1zM11 17h1v1h-1zM13 17h1v1h-1zM14 17h1v1h-1zM17 17h1v1h-1zM18 17h1v1h-1zM0 18h1v1h-1zM2 18h1v1h-1zM3 18h1v1h-1zM4 18h1v1h-1zM6 18h1v1h-1zM12 18h1v1h-1zM16 18h1v1h-1zM19 18h1v1h-1zM20 18h1v1h-1zM0 19h1v1h-1zM6 19h1v1h-1zM9 19h1v1h-1zM10 19h1v1h-1zM14 19h1v1h-1zM17 19h1v1h-1zM18 19h1v1h-1zM19 19h1v1h-1zM20 19h1v1h-1zM0 20h1v1h-1zM1 20h1v1h-1zM2 20h1v1h-1zM3 20h1v1h-1zM4 20h1v1h-1zM5 20h1v1h-1zM6 20h1v1h-1zM8 20h1v1h-1zM10 20h1v1h-1zM11 20h1v1h-1zM13 20h1v1h-1zM14 20h1v1h-1zM16 20h1v1h-1zM17 20h1v1h-1z";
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
export default function Welcome(){
 const [phase,set]=useState<"welcome"|"scan"|"pin"|"confirm"|"done">("welcome");
 const [person,assign]=useState("");
 const [cycle,restart]=useState(0);
 const [opening,showOpening]=useState(false);
 const reset=()=>{showOpening(false);restart(c=>c+1);set("welcome");assign("")};
 const done=phase==="done",qr=phase==="scan"||phase==="pin",confirming=phase==="confirm";
 return <main className={s.shell}>
  <nav><Link href="/profile/devices">‹ My Devices</Link><b className={s.brand} aria-label="Dinglehopper setup preview"/><button onClick={reset}>Start over</button></nav>
  <div className={s.pair}>
   <section className={s.unit}>
    <div className={s.dial}><div className={s.face} key={qr?"qr":phase+cycle}>
     {done&&opening?<div className={s.opening} role="img" aria-label="Dinglehopper by LegacyLink"><span>⌃<br/>Swipe up</span></div>:qr?<div className={s.scan}><b>Scan to set up</b><svg aria-label="Demo QR code" role="img" viewBox="-4 -4 29 29" style={{width:"49cqw",height:"49cqw"}} shapeRendering="crispEdges"><path d={practiceCode}/></svg><strong>PIN 4827 1306</strong></div>:
     confirming?<div className={s.confirm}><h2>Same code on<br/>your phone?</h2><strong>A4F209</strong><button onClick={()=>set("done")}>Confirm link</button><button className={s.decline} onClick={()=>{assign("");set("scan")}}>Decline</button></div>:
     <><Valley/><h1>{done?<>You’re ready!</>:<>Hello,<br/>Trailblazer!</>}</h1>
      {done?<p>Setup complete.</p>:<button className={s.start} onClick={()=>set("scan")}>Get started <span>→</span></button>}</>}
    </div></div>
    {done&&<button className={s.switchView} onClick={()=>showOpening(value=>!value)}>{opening?"Back to setup complete":"View opening screen"}</button>}
   </section>
   <section className={s.phone}>
    {phase==="welcome"||phase==="scan"?<div className={s.hint}>
     <small>Demo</small>
     <h2>{qr?"Setup with your phone":"A first look at setup"}</h2>
     <p>{qr?"Scan the QR code with your cell phone. Then type the eight digits shown on the display.":"Tap Get started on the round display to begin the setup sequence."}</p>
     {qr&&<button onClick={()=>set("pin")}>Simulate scan</button>}
    </div>:<Pilot unit="practice" key={done?"done":"practice"} demo={name=>{assign(name);set("confirm")}} initial={done?{state:"active",assigned:person}:{state:"ready",choices}} email="parent@example.com" ticket="practice"/>}
   </section>
  </div>
 </main>;
}
