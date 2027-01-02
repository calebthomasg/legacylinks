"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { empty, menu, restore, scan, unlock, type Pet, type Save, type Screen } from "./model";
import DeviceGame,{copyPet,mergeDevice,type Session} from "./DeviceGame";
import css from "./sim.module.css";

function art(index:number) {
  return {backgroundImage:"url(/dinglehopper/device.webp)",backgroundSize:"600% 600%",backgroundPosition:(index%6)*20+"% "+Math.floor(index/6)*20+"%"};
}

export default function Simulator({storageKey}:{storageKey:string}) {
  const [demo,setDemo] = useState(false);
  const [run,setRun] = useState(0);
  useEffect(()=>{
    const leave=()=>{ if (!document.fullscreenElement) setDemo(false); };
    const key=(e:KeyboardEvent)=>{ if(e.key==="Escape") setDemo(false); };
    document.addEventListener("fullscreenchange",leave);
    window.addEventListener("keydown",key);
    return ()=>{document.removeEventListener("fullscreenchange",leave);window.removeEventListener("keydown",key);};
  },[]);
  function toggle(){
    if(demo){
      if(document.fullscreenElement) void document.exitFullscreen().catch(()=>{});
    } else {
      void document.documentElement.requestFullscreen?.().catch(()=>{});
      setRun(n=>n+1);
    }
    setDemo(!demo);
  }
  return <>
    <div hidden={demo}><Device storageKey={storageKey} demo={false} paused={demo} toggle={toggle}/></div>
    {demo && <Device key={run} storageKey="" demo paused={false} toggle={toggle}/>}
  </>;
}

function Device({storageKey,demo,paused,toggle}:{storageKey:string;demo:boolean;paused:boolean;toggle:()=>void}){
  const [screen,show]=useState<Screen>("Lock");
  const [now,time]=useState<Date|null>(null);
  const [save,setSave]=useState<Save>(empty);
  const [blocked,block]=useState(false);
  const [error,warn]=useState("");
  const [session,startSession]=useState<Session|null>(null);
  const [fix,gps]=useState(true);
  const [connected,wifi]=useState(true);
  const [matching,tag]=useState(true);
  const [heading,turn]=useState(45);
  const [distance,move]=useState(966);
  const [walking,walk]=useState(false);
  const [battery,charge]=useState(86);
  const [brightness,light]=useState(100);
  const [fail,setFail]=useState(false);
  const [notice,say]=useState("");
  const [snap,snapshot]=useState<Save|null>(null);
  const start=useRef<{x:number;y:number;id:number}|null>(null);

  useEffect(()=>{
    const init=setTimeout(()=>{
      time(new Date());
      if(!demo) try{setSave(restore(localStorage.getItem(storageKey)));}
      catch{block(true);}
    },0);
    const timer=setInterval(()=>time(new Date()),10000);
    return ()=>{clearTimeout(init);clearInterval(timer);};
  },[demo,storageKey]);
  useEffect(()=>{
    if(paused || !walking || screen!=="Walk" || !fix || !distance) return;
    const timer=setTimeout(()=>move(x=>Math.max(0,x-12)),120);
    return ()=>clearTimeout(timer);
  },[paused,walking,screen,fix,distance]);
  function persist(next:Save,reset=false) {
    try{
      if(!demo){
        if(!reset && (blocked || fail)) throw Error();
        localStorage.setItem(storageKey,JSON.stringify(next));
      }
      block(false);setSave(next);warn("");return true;
    }catch{warn("Couldn’t save. Progress unchanged.");return false;}
  }
  function go(next:Screen){
    say("");warn("");walk(false);show(next);
    if(next==="Petopia")launch(save.pet,false);
    else startSession(null);
  }
  function launch(pet:Pet|null,practice:boolean,mode=1){
    warn("");walk(false);show("Petopia");
    startSession({save:copyPet(pet,save.found,storageKey),practice,mode,fail:fail||blocked});
  }
  function checkIn(){
    const result=scan(fix,distance,matching,save.found);
    if(result){say(result);return;}
    if(persist({...save,found:true}))go("Found");
  }
  function hit(label:string,x:number,y:number,w:number,h:number,action:()=>void,content?:ReactNode){
    return <button key={label} aria-label={label} title={label} className={css.hit}
      style={{left:x/4.8+"%",top:y/4.8+"%",width:w/4.8+"%",height:h/4.8+"%"}}
      onClick={()=>{warn("");action();}}>{content}</button>;
  }
  const back=(dest:Screen="Home")=>hit("Back",4,194,68,92,()=>go(dest),"‹");
  const action=(label:string,fn:()=>void)=><button className={css.action} onClick={fn}>{label}</button>;
  const panel=(title:string,body:ReactNode,dest:Screen="Home")=><><section className={css.panel}><h2>{title}</h2>{body}</section>{back(dest)}</>;
  const picture=(n:number)=><div className={css.picture} style={art(n)} />;
  const date=now?.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
  const clock=now?.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",hour12:true}).split(" ")[0];
  const status=fix?distance<=10?"In range":distance+" m":"No GPS fix";
  const power=()=>go(screen==="Off"?"Lock":"Off");
  function display(){
    switch(screen){
      case "Off":return hit("Power on",50,50,380,380,power);
      case "Lock":return <><div role="img" aria-label="Dinglehopper by LegacyLink" className={css.opening}/><button className={css.swipe} aria-label="Swipe up" onClick={e=>{if(e.detail===0)go("Home");}}>⌃<br/>Swipe up</button></>;
      case "Home":return <>{picture(24)}
        <div className={css.clock}>{date}　{battery}%<strong>{clock}</strong>What will you discover today?</div>
        {menu.map((item,i)=>hit(item,206-Math.round(200*Math.sin(i*Math.PI/4)),206+Math.round(200*Math.cos(i*Math.PI/4)),68,68,()=>go(item)))}</>;
      case "Petopia":return session&&<DeviceGame session={session} paused={paused} fail={fail||blocked}
        onExit={()=>go("Home")} onSave={state=>{
          if(session.practice||!state.record)return;
          try{
            if(!demo&&JSON.stringify(restore(localStorage.getItem(storageKey)))!==JSON.stringify(save))throw Error();
            if(!persist({...save,pet:mergeDevice(save.pet,state)})){startSession(null);show("Home");}
          }catch{startSession(null);show("Home");warn("Save changed. Reload the simulator to continue.");}
        }}/>;
      case "Trailhead":return panel("Trailhead",<><small>North Shore Trail · Demo</small><b>The Lost Scout</b><span>{save.found?"Discovered · 1 stamp":"0.6 mi · Grapevine Lake"}</span>{action("Open compass",()=>go("Walk"))}</>);
      case "Walk":return panel("The Lost Scout",<>
        <div className={css.compass}><span style={{transform:"rotate("+(45-heading)+"deg)"}}>▲</span></div>
        <b>{notice||status}</b>
        {!fix?action("Restore GPS",()=>gps(true)):distance>10?action(walking?"Pause":"Walk route",()=>{say("");walk(!walking);}):action("Scan tag",checkIn)}
        </>,"Trailhead");
      case "Found":return panel("You found it!",<><strong className={css.star}>★</strong>The Lost Scout<b>+1 trail stamp</b>{action("Done",()=>go("Home"))}</>,"Trailhead");
      case "Settings":return panel("Settings",<>{action("Wi-Fi",()=>go("Wi-Fi"))}{action("Firmware Updates",()=>go("Updates"))}{action("Diagnostics",()=>go("Sensors"))}
        <label>Brightness <input aria-label="Brightness" type="range" min="30" max="100" value={brightness} onChange={e=>light(+e.target.value)}/></label></>);
      case "Wi-Fi":return panel("Wi-Fi",<>{connected?"Demo network · Connected":"Offline"}{action(connected?"Disconnect":"Connect",()=>wifi(!connected))}</>);
      case "Updates":return panel("Firmware Updates",<>Browser simulator{action("Check for updates",()=>say(connected?"Up to date":"Cannot reach update catalog"))}<small>{notice}</small></>,"Settings");
      case "Sensors":return panel("Diagnostics",<>GPS · {status}<br/>Heading · {heading}°<br/>Battery · {battery}%<br/>NFC · {matching?"Test tag":"Unknown tag"}</>,"Settings");
      case "Clock":return panel("Clock",<>{action("Time",()=>go("Time"))}{action("Alarm Clock",()=>go("Alarms"))}</>);
      case "Time":return panel("Clock",<>{date}<b>{clock}</b></>,"Clock");
      case "Alarms":return panel("Alarm Clock",<>2:59 am · Off<br/>3:00 am · Off<br/>6:45 am · On<br/>6:15 am · Off<br/>7:00 am · Off</>,"Clock");
      case "Friends":return panel("Friends",<>Pops<br/>Mom<br/>Atticus<br/>Carmen<br/>Dad</>);
      case "Account":return panel("Account",<>Profile<br/>Connected Account<br/>Parental Settings<br/>Sync to LegacyLink<small>Preview only</small></>);
    }
  }
  function slider(label:string,value:number,max:number,unit:string,fn:(v:number)=>void){
    return <label className={css.slider}>{label}<output>{value}{unit}</output>
      <input type="range" aria-label={label} max={max} value={value} onChange={e=>fn(+e.target.value)}/></label>;
  }
  const check=(label:string,value:boolean,fn:(v:boolean)=>void)=>
    <label className={css.check}><input type="checkbox" checked={value} onChange={e=>fn(e.target.checked)}/>{label}</label>;
  function route(){
    gps(true);turn(45);move(966);tag(true);go("Trailhead");
  }
  const shortcuts=<>
    <button onClick={()=>go("Home")}>Home</button>
    <button onClick={()=>go("Petopia")}>Petopia</button>
    <button onClick={route}>Trailhead</button>
  </>;
  return <main className={css.shell+" "+(demo?css.demo:"")}>
    <header>{!demo&&<Link href="/admin">‹ Admin</Link>}<h1 className={css.brand}><i role="img" aria-label="Dinglehopper by LegacyLink"/> <span>Simulator</span></h1>
      <button onClick={toggle}>{demo?"Exit presentation":"Present ↗"}</button></header>
    <div className={css.layout}>
      <section className={css.stage}>
        <div className={css.device}>
          <button aria-label="Device power" className={css.power} onClick={power}/>
          <div className={css.face} style={{filter:"brightness("+brightness+"%)"}}
            onPointerDown={e=>{
              if(screen!=="Lock"||!e.isPrimary)return;
              const b=e.currentTarget.getBoundingClientRect();
              start.current={x:(e.clientX-b.left)*480/b.width,y:(e.clientY-b.top)*480/b.height,id:e.pointerId};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerCancel={()=>{start.current=null;}}
            onPointerUp={e=>{
              const p=start.current;
              if(!p||p.id!==e.pointerId||screen!=="Lock")return;
              start.current=null;
              const b=e.currentTarget.getBoundingClientRect();
              if(unlock(p.x,p.y,(e.clientX-b.left)*480/b.width,(e.clientY-b.top)*480/b.height))go("Home");
            }}
            >
            {now&&display()}
            {error&&<p role="alert" className={css.error}>{error}</p>}
          </div>
        </div>
        <nav>{demo?shortcuts:<><button onClick={power}>{screen==="Off"?"Power on":"Power off"}</button>
          <button onClick={()=>go("Lock")}>Restart</button><button onClick={()=>go("Home")}>Home</button></>}</nav>
      </section>
      {!demo&&<aside>
        <div className={css.status}><b>Test controls</b><span>{screen}</span></div>
        <p>Petopia · 480 × 480 · Local saves</p>
        {blocked&&<p role="alert">Save unavailable. Check browser storage or reset the simulator.</p>}
        <h2>Open a screen</h2>
        <div className={css.grid}>{shortcuts}
          <button onClick={()=>launch(null,true)}>Replay Intro</button>
          <button onClick={()=>launch(null,true,2)}>Try adoption</button>
          <button onClick={()=>{launch({cat:3,name:"Maple",fed:false},true);}}>Try feeding</button>
          <button onClick={()=>go("Settings")}>Settings</button>
        </div>
        <p>{session?.practice?"Practice session · No pet changes saved":save.pet?save.pet.name+(save.pet.fed?" · Charged":" · Snack available"):"Practice shortcuts leave saved pets alone."}</p>
        <h2>The Lost Scout</h2>
        {slider("Distance to box",distance,966," m",v=>{say("");walk(false);move(v);})}
        {slider("Heading",heading,359,"°",turn)}
        <div className={css.grid}>
          <button onClick={()=>{go("Walk");move(0);}}>Arrive</button>
          <button onClick={()=>{if(screen!=="Walk")go("Walk");checkIn();}}>Scan tag</button>
          <button onClick={()=>{if(persist({...save,found:false}))route();}}>Reset walk</button>
        </div>
        <h2>Device conditions</h2>
        <div className={css.checks}>
          {check("GPS fix",fix,v=>{gps(v);say("");})}{check("Matching tag",matching,v=>{tag(v);say("");})}
          {check("Wi-Fi",connected,v=>{wifi(v);say("");})}{check("Fail saves",fail,v=>{setFail(v);warn("");})}
        </div>
        {slider("Battery",battery,100,"%",charge)}
        <h2>Local progress</h2>
        <div className={css.grid}>
          <button onClick={()=>snapshot(save)}>Bookmark</button>
          <button disabled={!snap} onClick={()=>{if(snap&&persist(snap))go("Home");}}>Restore</button>
          <button onClick={()=>{if(confirm("Clear this simulator’s saved pet and discovery?")&&persist(empty,true)){setFail(false);go("Lock");}}}>Clear</button>
        </div>
        <p>Bookmark a pet and discovery until you close or reload this page. Present starts fresh each time.</p>
      </aside>}
    </div>
  </main>;
}
