"use client";

import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from "react";
import {useGpsRoute} from "./gps";
import {useMileage} from "./mileage";
import {milesText,usePassports} from "@/components/dashboard/PetPassport";
import DressedCat,{Dialogue,Label} from "./DressedCat";
import DeviceGame,{copyPet,mergeDevice,type DeviceSave} from "./DeviceGame";
import base from "./firmware/baseline.json";
import {FirmwareProvider,FirmwareStatus,useFirmware} from "./Firmware";
import {labels} from "./catalog.json";
import Link from "next/link";
import { empty, menu, names, restore, scan, unlock, type Pet, type Save, type Screen } from "./model";
import { usePairing } from "./Pairing";
import { samePet, syncPet } from "./cloud";
import css from "./sim.module.css";

// Draw from the predecoded sheet before paint, including the first frame of a transition.
function Tile({image,row=0,col=0}:{image:HTMLImageElement;row?:number;col?:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const ctx=ref.current?.getContext("2d");
    if(!ctx)return;
    ctx.clearRect(0,0,480,480);
    ctx.drawImage(image,480*col,480*row,480,480,0,0,480,480);
  },[image,row,col]);
  return <canvas aria-hidden ref={ref} className={css.picture} style={{width:"100%",height:"100%"}} width={480} height={480}/>;
}

function art(index:number) {
  return {backgroundImage:"url(/dinglehopper/device.webp)",backgroundSize:"600% 600%",backgroundPosition:(index%6)*20+"% "+Math.floor(index/6)*20+"%"};
}

export default function Simulator({storageKey,clean,child,petStart}:{petStart:boolean;storageKey:string;clean:boolean;child?:string}) {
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
  return <FirmwareProvider>
    <div hidden={demo}><Device petStart={petStart} child={child} clean={clean} storageKey={storageKey} demo={false} paused={demo} toggle={toggle}/></div>
    {demo && <Device key={run} storageKey="" demo paused={false} toggle={toggle}/>}
  </FirmwareProvider>;
}

function Device({storageKey:accountKey,demo,paused,toggle,clean=false,child,petStart=false}:{petStart?:boolean;child?:string;clean?:boolean;storageKey:string;demo:boolean;paused:boolean;toggle:()=>void}){
  const [screen,show]=useState<Screen>("Lock");
  const [now,time]=useState<Date|null>(null);
  const [save,setSave]=useState<Save>(empty);
  const [sync,setSync]=useState("Checking cloud save…");
  const lastCloud=useRef<Pet|null>(null);
  const [confirmed,setConfirmed]=useState<Save|null>(null);
  const [emptyCloud,setEmptyCloud]=useState(false);
  const [retry,retrySync]=useState(0);
  const [blocked,block]=useState(false);
  const [error,warn]=useState("");
  const [replay,setReplay]=useState(false);
  const [pet,setPet]=useState<Pet|null>(null);
  const [slide,slideTo]=useState<{from:number;dir:number}|null>(null);
  useEffect(()=>{
    if(!slide)return;
    const id=window.setTimeout(()=>slideTo(null),225);
    return ()=>window.clearTimeout(id);
  },[slide]);
  const [cat,pick]=useState(0);
  const {sheets,failed,retry:reloadArt,source,report,checking,check:checkFirmware}=useFirmware();
  const artState=failed?"failed":sheets["rooms.png"]?"ready":"loading";
  const [step,frame]=useState(0);
  useEffect(()=>{
    if(artState!=="ready"||screen!=="Intro"||step!==-1)return;
    const id=window.setTimeout(()=>frame(0),1540);
    return ()=>window.clearTimeout(id);
  },[artState,screen,step]);
  const [fix,gps]=useState(true);
  const [connected,wifi]=useState(true);
  const [matching,tag]=useState(true);
  const [heading,turn]=useState(45);
  const [distance,move]=useState(966);
  const [walking,walk]=useState(false);
  const [battery,charge]=useState(86);
  const [brightness,light]=useState(100);
  const testSave=useRef<DeviceSave|null>(null);
  const [engine,setEngine]=useState<{startPassport?:boolean;cloud:boolean;profile:string;save:DeviceSave;fail:boolean;direct:boolean;run:number}|null>(null);
  const [testName,setTestName]=useState("");
  const [fail,setFail]=useState(false);
  const [leaving,leave]=useState(false);
  useEffect(()=>{
    if(!leaving||screen!=="Pet")return;
    const timeout=window.setTimeout(()=>{leave(false);show("Room")},220);
    return ()=>window.clearTimeout(timeout);
  },[leaving,screen]);
  const [notice,say]=useState("");
  const [finishedMeal,finishMeal]=useState(false);
  useEffect(()=>{
    if(notice!=="Fed")return;
    const timer=window.setTimeout(()=>finishMeal(true),2650);
    return ()=>window.clearTimeout(timer);
  },[notice]);
  const [snap,snapshot]=useState<Save|null>(null);
  const start=useRef<{x:number;y:number;id:number}|null>(null);
  const [rehearsal,setRehearsal]=useState([0,0,0,0]);
  const [sandbox,setSandbox]=useState([0,0,0,0]);
  const last=useRef(0);
  const [loaded,setLoaded]=useState("");
  const activation=usePairing(!demo&&!paused,connected,()=>{
    setFail(false);snapshot(null);setPet(null);setReplay(false);walk(false);show("Lock");
    // Reset activation only. Preserve unsynced profile data for re-linking.
    setSave(empty);
  },()=>go("Home"));
  const trail=activation.link?.trail;
  const lost=activation.link?.lost===true;
  const rules=activation.link?.controls;
  const managed=!!rules;
  const needsCheck=managed&&(!connected||!activation.verified||(now?.getTime()??0)-activation.verified>20000);
  const childMismatch=!!child&&(!managed||child!==trail);
  const reason=childMismatch?"Profile unavailable":needsCheck?"Connect to check play settings":rules?.paused?"Play paused":rules?.quiet?"Quiet hours":rules?.archived?"Profile archived":"";
  const allowPet=!reason&&(rules?.petopia??true);
  const allowWalk=!reason&&(rules?.trailhead??true);
  const storageKey=accountKey+":"+(lost?"lost":trail??"guest");
  const legacy=activation.link?.legacy===true;
  const ready=loaded===storageKey;

  useEffect(()=>{
    const init=setTimeout(()=>{
      time(new Date());
      let cached=empty;
      block(false);
      if(!demo&&!clean&&trail&&!lost)try{
        let raw=localStorage.getItem(storageKey);
        if(raw===null&&legacy){
          raw=localStorage.getItem(accountKey);
          if(raw!==null){restore(raw);localStorage.setItem(storageKey,raw);}
        }
        cached=restore(raw);
        if(cached.pet?.id&&!cached.pet.look&&cached.pet.revision===undefined){
          const look=copyPet(cached.pet,false,storageKey).look;
          if(look.some(Boolean)){
            cached.pet={...cached.pet,look:Array.from(look),revision:0};
            localStorage.setItem(storageKey,JSON.stringify(cached));
          }
        }
      }catch{block(true);}
      setEngine(null);testSave.current=null;
      setConfirmed(null);setSave(cached);setLoaded(storageKey);snapshot(null);setPet(null);setReplay(false);
      setSync("Checking cloud save…");setEmptyCloud(false);show(petStart&&trail?"Petopia":"Lock");walk(false);say("");warn("");
    },0);
    const timer=setInterval(()=>time(new Date()),10000);
    return ()=>{clearTimeout(init);clearInterval(timer);};
  },[demo,storageKey,clean,accountKey,legacy,trail,lost,petStart]);
  function persist(next:Save,reset=false) {
    try{
      if(!demo&&!clean){
        if(!ready||lost||!trail)throw Error();
        if(reset){const latest=restore(localStorage.getItem(storageKey));if(!samePet(latest.pet,save.pet)||latest.found!==save.found)throw Error();}
        if(!reset && (blocked || fail)) throw Error();
        localStorage.setItem(storageKey,JSON.stringify(next));
      }
      block(false);setSave(next);warn("");return true;
    }catch{warn("Couldn’t save. Progress unchanged.");return false;}
  }
  const ticket=!lost&&activation.link?.state==="active"?activation.link.ticket:null;

  useEffect(()=>{
    if(!ready||demo||paused||blocked||!connected||!ticket||reason)return;
    let cancelled=false;
    let running=false;
    async function refresh(){
      if(cancelled||running||!ticket||!trail)return;
      running=true;
      try{
        const result=await syncPet(accountKey.split(":")[1],ticket,trail,allowWalk&&!clean&&save.found,clean||!allowPet?null:save.pet);
        if(cancelled)return;
        setConfirmed(result.status==="saved"||result.status==="empty"?{pet:result.status==="saved"?result.pet:null,found:result.found}:null);
        setEmptyCloud(result.status==="empty"&&!save.pet);
        if(result.found&&!save.found){
          if(!clean){
            const latest=restore(localStorage.getItem(storageKey));
            localStorage.setItem(storageKey,JSON.stringify({...latest,found:true}));
          }
          setSave(current=>({...current,found:true}));
        }
        if(result.status==="restricted"){
          setSync("Petopia restricted by parental controls.");
        }else if(result.status==="saved"){
          const remote=result.pet;
          if(!samePet(lastCloud.current,remote))channel?.postMessage("updated");
          lastCloud.current=remote;
          if(!samePet(save.pet,remote)){
            if(!clean){
              const latest=restore(localStorage.getItem(storageKey));
              if(!samePet(latest.pet,save.pet)){
                setSync("Another tab changed your save. Restart to reload it.");
                return;
              }
              localStorage.setItem(storageKey,JSON.stringify({...latest,pet:remote}));
            }
            setSave(current=>({...current,pet:remote}));
            // Acknowledging our own save must not restart animations. Refresh only
            // when a different browser actually changed what the device displays.
            if(save.pet&&((save.pet.home?.room??"sand")!==remote.home?.room||(save.pet.home?.bed??"green")!==remote.home?.bed||
                save.pet.fed!==remote.fed||save.pet.look?.join()!==remote.look?.join()||
                save.pet.traits?.join()!==remote.traits?.join())){
              setEngine(old=>old?.cloud&&old.profile===storageKey?
                {...old,run:old.run+1,startPassport:false,save:copyPet(remote,allowWalk&&(save.found||result.found),"")}:old);
            }
            if(!replay)setPet(remote);
          }
          setSync(result.homeStale?"Home changed elsewhere. Loaded the newer room and bed.":result.stale?"Outfit changed elsewhere or unavailable. Loaded the cloud outfit.":remote.name+(clean?" · Restored from cloud":" · Synced to LegacyLink"));
        }else if(result.status==="conflict"){
          setSync("Different pets found. Both saves kept. Open the cloud test to see your account pet.");
        }else if(result.status==="unlinked"){
          setSync("Sync paused. Link this simulator to your own admin account.");
        }else{
          setSync(save.pet?"Cloud pet unavailable. Local copy kept.":"No cloud pet yet.");
        }
      }catch{if(!cancelled)setSync("Cloud unavailable. Save unchanged. Retrying…");}
      finally{running=false;}
    }
    void refresh();
    const channel=typeof BroadcastChannel==="function"?new BroadcastChannel("petopia:"+storageKey):null;
    if(channel)channel.onmessage=refresh;
    const timer=setInterval(refresh,20000);
    window.addEventListener("focus",refresh);
    return ()=>{channel?.close();cancelled=true;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[reason,allowPet,allowWalk,ticket,trail,accountKey,save.found,connected,ready,blocked,demo,paused,clean,storageKey,save.pet,replay,retry]);
  const records=usePassports(!!save.pet?.id&&!!ticket&&allowPet&&!demo&&!replay&&connected&&!paused);
  const origin=save.pet?.id&&records[save.pet.id]?.trail===trail?records[save.pet.id]:null;
  const moving=allowWalk&&!paused&&walking&&screen==="Walk"&&fix&&distance>0&&!lost&&ready;
  const mileage=useMileage({scope:storageKey,pet:save.pet?.id,ticket,trail,online:connected,
    enabled:ready&&allowPet&&allowWalk&&!paused&&!demo&&!clean&&!blocked&&!fail&&!lost,
    active:moving,cloud:origin?.meters??0});
  const passport=origin?{...origin,meters:mileage.meters}:null;
  const receiver=useGpsRoute(moving,distance,storageKey+":"+save.pet?.id+":"+mileage.temporary,
    mileage.step,move,()=>walk(false));
  const pendingPet=!!save.pet&&!save.pet.id;
  const canClear=ready&&connected&&!lost&&!!ticket&&!!confirmed&&samePet(confirmed.pet,save.pet)&&confirmed.found===save.found;
  const canStart=demo||(!clean&&ready&&emptyCloud&&connected&&!!ticket&&!blocked);
  function openCloud(startPassport=false){
    if(!ready||lost||!allowPet||(!save.pet&&!canStart))return;
    setReplay(false);
    const state=copyPet(save.pet,allowWalk&&save.found,"");
    setEngine(old=>({run:(old?.run??0)+1,cloud:true,startPassport,profile:storageKey,save:state,fail:fail||blocked||clean,direct:true}));
    go("Firmware");
  }
  function saveCloud(state:DeviceSave){
    if(!engine?.cloud||engine.profile!==storageKey||!ready||lost||!allowPet||clean||!state.record)return;
    try{
      if(!demo){
        const latest=restore(localStorage.getItem(storageKey));
        if(!samePet(latest.pet,save.pet)||latest.found!==save.found)throw Error();
      }
      const next=mergeDevice(save.pet,state);
      if(!persist({...save,pet:next})){go("Petopia");warn("Save failed. Reopen Petopia.");return;}
      
      setSync("Saving "+next.name+"…");
    }catch{
      go("Petopia");warn("Save changed. Restart to reload your pet.");
    }
  }
  function runDevice(mode:"copy"|"fresh"|"restart"){
    if(managed||child||!allowPet||!ready||lost)return;
    const state=mode==="restart"&&testSave.current?testSave.current:copyPet(mode==="copy"?save.pet:null,save.found,storageKey);
    testSave.current=state;
    setTestName(state.record?new TextDecoder().decode(state.record.slice(14)).split("\0")[0]:"New pet");
    setReplay(false);setEngine(old=>({run:(old?.run??0)+1,cloud:false,profile:storageKey,save:state,fail,direct:mode==="copy"}));
    go("Firmware");
  }
  function go(next:Screen){
    if(next!=="Firmware"){setEngine(null);testSave.current=null;}
    leave(false);activation.close();
    say("");warn("");walk(false);show(next);
    if(next==="Petopia"){setReplay(false);setPet(save.pet);}
  }
  function intro(temporary:boolean,skip=false){
    setRehearsal([0,0,0,0]);
    setReplay(temporary);setPet(null);pick(0);frame(skip?0:-1);go(skip?"Shop":"Intro");
  }
  function adopt(){
    if(!allowPet)return;
    if(!replay&&(!canStart||save.pet)){go("Petopia");return;}
    const next={cat,name:names[Math.floor(Math.random()*names.length)],fed:false};
    if(!replay && !persist({...save,pet:next})) return;
    setPet(next);frame(0);go("Gift");
  }
  function feed(){
    if(!allowPet||!pet || pet.fed || (clean&&!replay)||lost)return;
    const next={...pet,fed:true};
    if(!replay && !persist({...save,pet:next})) return;
    setPet(next);go("Room");finishMeal(false);say("Fed");
  }
  function checkIn(){
    if(!allowWalk||lost)return;
    if(mileage.temporary){say("Practice miles only");return;}
    const result=scan(fix,distance,matching,save.found);
    if(result){say(result);return;}
    if(persist({...save,found:true}))go("Found");
  }
  function hit(label:string,x:number,y:number,w:number,h:number,action:()=>void,content?:ReactNode){
    return <button key={label} aria-label={label} title={label} className={css.hit}
      style={{left:x/4.8+"%",top:y/4.8+"%",width:w/4.8+"%",height:h/4.8+"%"}}
      onClick={()=>{warn("");action();}}>{content}</button>;
  }
  const navIcon=(next:boolean)=><span style={{display:"block",width:"35.55556%",height:"45.45455%",backgroundImage:"url("+(sheets["nav.png"]?.src??"/dinglehopper/nav.png")+")",backgroundSize:"100% 200%",backgroundPosition:next?"0 100%":"0 0",transform:next?"translateX(12.5%)":"translateX(-12.5%)"}}/>;
  const back=(dest:Screen="Home")=>hit("Back",0,185,90,110,()=>go(dest),navIcon(false));
  const arrow=(right:boolean,fn:()=>void)=>hit(right?"Next":"Previous",right?390:0,185,90,110,fn);
  const pair=(no:()=>void,yes:()=>void)=> <>{hit("Cancel",114,342,106,106,no)}{hit("Confirm",260,342,106,106,yes)}</>;
  const action=(label:string,fn:()=>void)=><button className={css.action} onClick={fn}>{label}</button>;
  const panel=(title:string,body:ReactNode,dest:Screen="Home")=><><section className={css.panel}><h2>{title}</h2>{body}</section>{back(dest)}</>;
  const board=(n:number)=><Tile image={sheets["boards-"+Math.floor(n/4)+".webp"]} row={n%4}/>;
  const picture=(n:number)=>n>=23?<div className={css.picture} style={art(n)}/>:board(n);
  const roomPicture=(tile:number)=><Tile image={sheets["rooms.png"]} col={tile}/>;
  const coat=pet?.cat===4?1:pet?.cat??0;
  const date=now?.toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
  const clock=now?.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",hour12:true}).split(" ")[0];
  const status=fix?distance<=10?"In range":distance+" m":"No GPS fix";
  const power=()=>go(screen==="Off"?"Lock":"Off");
  function display(){
    if(reason && screen!=="Off")return <section className={css.panel}><h2>{reason}</h2><small>{needsCheck?"An adult can reconnect Wi-Fi.":rules?.quiet&&!rules.paused?"Play resumes at "+rules.end+" · "+rules.zone:"Ask your parent to resume play."}</small></section>;
    if(screen==="Firmware"&&engine&&engine.profile===storageKey&&allowPet&&(engine.cloud||(!managed&&!child)))
      return <DeviceGame key={engine.run} session={engine} passport={engine.cloud&&connected&&ticket?passport:null} startPassport={engine.startPassport} paused={paused} fail={fail||(engine.cloud&&(clean||blocked))}
       onSave={engine.cloud?saveCloud:s=>{testSave.current=s;if(s.record)setTestName(new TextDecoder().decode(s.record.slice(14)).split("\0")[0]);}}
       onExit={()=>go("Home")}/>;
    if(screen==="Firmware")return panel("Petopia",<small>Reopen Petopia to continue.</small>,"Home");
    if(!allowPet&&["Door","Passport","Petopia","Intro","Shop","Confirm","Gift","Room","Food","Pet"].includes(screen))return panel("Petopia",<small>Ask your parent to turn on Petopia.</small>);
    if(!allowWalk&&["Trailhead","Walk","Found"].includes(screen))return panel("Trailhead",<small>Ask your parent to turn on Trailhead.</small>);
    if(managed&&["Friends","Settings","Updates","Sensors","Wi-Fi"].includes(screen))return panel("Parent settings",<small>Ask your parent for help.</small>);
    if(artState!=="ready"&&["Door","Passport","Petopia","Intro","Shop","Confirm","Gift","Room","Food","Pet"].includes(screen)){
      return panel("Petopia",artState==="loading"?<small>Loading artwork…</small>:<><small>Artwork unavailable</small>{action("Retry",reloadArt)}</>);
    }
    switch(screen){
      case "Off":return hit("Power on",50,50,380,380,power);
      case "Lock":return <>{picture(23)}<button className={css.swipe} aria-label="Swipe up" onClick={e=>{if(e.detail===0)go("Home");}}>⌃<br/>Swipe up</button></>;
      case "Home":return <>{picture(24)}
        <div className={css.clock}>{date}　{battery}%<strong>{clock}</strong>What will you discover today?</div>
        {menu.map((item,i)=>hit(item,206-Math.round(200*Math.sin(i*Math.PI/4)),206+Math.round(200*Math.cos(i*Math.PI/4)),68,68,()=>go(item)))}</>;
      case "Petopia":{
        const index=(managed?2:0)+(save.pet?0:1);
        return <><Tile image={sheets["menus.webp"]} row={index}/>
        {save.pet?hit("Continue",117,162,246,48,()=>openCloud()):canStart?hit("Start Game",117,162,246,48,()=>openCloud()):<p style={{...{top:"33.75%",height:"10%",left:"22%",width:"56%"},background:"#f7f3ef",fontSize:"3.3cqw",color:"#0f1d3a"}}>{clean?"Waiting for cloud pet":"Connect and sync before adopting"}</p>}
        {!managed&&hit("Replay Intro",117,270,246,48,()=>intro(true))}{back()}</>;
      }
      case "Intro":return step<0?<>{board(23)}<div className={css.titleFade}/></>:<>{picture(step)}{step===0&&<div className={css.fade} style={{animationDuration:"300ms"}}/>}{step>0&&arrow(false,()=>frame(step-1))}{arrow(true,()=>step===9?go("Shop"):frame(step+1))}</>;
      case "Shop":case "Confirm":{
        const browse=(dir:number)=>{if(slide)return;if(screen==="Shop")slideTo({from:cat,dir});pick((cat+dir+5)%5);go("Shop");};
        const sprite=(index:number,out:boolean)=><div key={index+"-"+out} className={css.cat+(slide?" "+css.slide:"")}
          style={{left:"28.54167%",width:"45.83333%",backgroundImage:"url("+sheets["pet-layers.png"].src+")",backgroundSize:"500% 400%",backgroundPosition:index*25+"% 0%",
            "--from":(slide&&!out?slide.dir*350/4.8:0)+"cqw","--to":(slide&&out?-slide.dir*350/4.8:0)+"cqw"} as React.CSSProperties}/>;
        return <>{picture(screen==="Shop"?10:11)}{slide&&sprite(slide.from,true)}{sprite(cat,false)}
        {arrow(false,()=>browse(-1))}{arrow(true,()=>browse(1))}
        {screen==="Shop"?hit("Choose cat",172,335,136,118,()=>{if(!slide)go("Confirm");}):<>{hit("Cancel",119,348,100,98,()=>go("Shop"))}{hit("Confirm",261,348,100,98,adopt)}</>}</>;
      }
      case "Gift":return <>{picture(step<2?12+step:step===2?14+coat:18+coat)}
        {step===0&&Array.from({length:6},(_,i)=><span key={i} className={css.spark} style={{left:(i%2?356+i*6:94-i*9)/4.8+"%",top:(198+19*i)/4.8+"%",animationDelay:i*75+"ms",color:(i%2?356+i*6:94-i*9)%3?"#ffdc47":"white"}}>{[0,1,2,3,4].map(k=><i key={k} style={{gridArea:"1/1",background:"currentColor",width:(4+4*k)/24*100+"%",height:(24-4*k)/24*100+"%",borderRadius:".416667cqw"}}/>)}</span>)}
        {step===1&&<Dialogue name={pet?.name} kind={0}/>}
        {step===3?<><Dialogue name={pet?.name} kind={1}/>{hit("Pack ’Em Up",85,308,310,104,()=>go("Door"))}</>:<>
        {step>0&&arrow(false,()=>frame(step-1))}{arrow(true,()=>frame(step+1))}</>}</>;
      case "Door":return <>{roomPicture(2)}{hit("Next",390,185,90,110,()=>go("Room"),navIcon(true))}<div className={css.fade} style={{animationDuration:"280ms"}}/></>;
      case "Room":case "Pet":{
        const close=screen==="Pet";
        return <>{roomPicture(close?1:0)}
          <DressedCat found={save.found} img={sheets["pet-layers.png"]} gear={sheets["closet.webp"]} key={JSON.stringify([close,storageKey,replay,pet?.id,clean,source.sha])}
            storage={!clean&&pet?.id?storageKey+":wardrobe:"+pet.id:""} practice={replay?rehearsal:demo?sandbox:undefined} remember={replay?setRehearsal:setSandbox}
            fail={fail} done={()=>go("Room")} cat={pet?.cat??0} close={close} charged={!!pet?.fed} meal={notice==="Fed"} leaving={leaving} bag={!pet?.fed}>
          {close&&<div className={css.fade} style={{background:"rgba(15,29,58,.62745)"}}/>}
          {notice==="Fed"&&!finishedMeal?null:close?hit("Return to room",0,0,480,480,()=>leave(true)):<>
            {(!clean||replay)&&!pet?.fed&&hit("Food bag",107,129,94,90,()=>go("Food"))}
            {!replay&&passport&&hit("Pet passport",307,285,110,88,()=>openCloud(true),<span style={{width:"100%",height:"46%",background:"#fff9eb",borderRadius:"4cqw",boxShadow:"0 2px 6px #0003"}}><span style={{position:"absolute",width:"436.364%",height:"545.455%",left:0,top:"38%"}}><Label row={labels.length-1} x={0} y={0} w={110} color="#0a264f"/></span></span>)}
            {hit("Visit pet",143,288,146,145,()=>go("Pet"))}{back(replay?"Petopia":"Home")}
            </>}</DressedCat></>;
      }
      case "Food":return <>{picture(22)}<Dialogue name={pet?.name} kind={2}/><div className={css.snack} style={{backgroundImage:"url("+sheets["pet-layers.png"].src+")",backgroundSize:"1714.285714% 1454.545455%",backgroundPosition:(coat*240/1130*100)+"% "+(720/894*100)+"%"}}/>{pair(()=>go("Room"),feed)}</>;
      case "Trailhead":return panel("Trailhead",<><small>North Shore Trail · Demo</small><b>The Lost Scout</b><span>{save.found?"Discovered":"0.6 mi · Grapevine Lake"}</span>{action("Open compass",()=>go("Walk"))}</>);
      case "Walk":return panel("The Lost Scout",<>
        <div className={css.compass}><span style={{transform:"rotate("+(45-heading)+"deg)"}}>▲</span></div>
        <b>{notice||status}</b>
        {!fix?action("Restore GPS",()=>gps(true)):distance>10||walking?action(walking?"Pause":"Walk route",()=>{say("");walk(!walking);}):action("Scan tag",checkIn)}
        </>,"Trailhead");
      case "Found":return panel("You found it!",<><strong className={css.star}>★</strong>The Lost Scout<b>Discovery recorded</b>{action("Done",()=>go("Home"))}</>,"Trailhead");
      case "Settings":return panel("Settings",<>{action("Wi-Fi",()=>go("Wi-Fi"))}{action("Firmware Updates",()=>go("Updates"))}{action("Diagnostics",()=>go("Sensors"))}
        <label>Brightness <input aria-label="Brightness" type="range" min="30" max="100" value={brightness} onChange={e=>light(+e.target.value)}/></label></>);
      case "Wi-Fi":return panel("Wi-Fi",<>{connected?"Demo network · Connected":"Offline"}{action(connected?"Disconnect":"Connect",()=>wifi(!connected))}</>);
      case "Updates":return panel("Firmware Updates",<>Simulator · v{source.version}{action("Check for updates",()=>connected?checkFirmware():say("Cannot reach update catalog"))}<small>{!connected?notice:checking?"Checking…":report?.issue??(report?.source?.sha===source.sha?"Assets synced":"Unverified")}</small></>,"Settings");
      case "Sensors":return panel("Diagnostics",<>GPS · {status}<br/>Heading · {heading}°<br/>Battery · {battery}%<br/>NFC · {matching?"Test tag":"Unknown tag"}</>,"Settings");
      case "Clock":return panel("Clock",<>{action("Time",()=>go("Time"))}{action("Alarm Clock",()=>go("Alarms"))}</>);
      case "Time":return panel("Clock",<>{date}<b>{clock}</b></>,"Clock");
      case "Alarms":return panel("Alarm Clock",<>2:59 am · Off<br/>3:00 am · Off<br/>6:45 am · On<br/>6:15 am · Off<br/>7:00 am · Off</>,"Clock");
      case "Friends":return panel("Friends",<>Pops<br/>Mom<br/>Atticus<br/>Carmen<br/>Dad</>);
      case "Account":return !demo&&activation.link?.state==="active"?panel("Linked",<><b>{activation.link.player}</b><small>{activation.link.serial}</small>Simulator only</>):panel("Account",<>Profile<br/>Connected Account<br/>Parental Settings<br/>Sync to LegacyLink<small>Preview only</small></>);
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
  return <main className={css.shell+" "+(demo||child?css.demo:"")}>
    <header>{!demo&&!child&&<Link href={petStart?"/petopia":"/admin"}>{petStart?"‹ Petopia":"‹ Admin"}</Link>}<h1>Dinglehopper <span>{child?"Child preview":"Simulator"}</span></h1>
      {!managed&&!child&&<button onClick={toggle}>{demo?"Exit presentation":"Present ↗"}</button>}</header>
    <div className={css.layout}>
      <section className={css.stage}>
        <div className={css.device}>
          <button aria-label="Device power" className={css.power} onClick={power}/>
          <div className={css.face} style={{filter:"brightness("+brightness+"%)"}}
            onPointerDown={e=>{
              if(activation.face||screen!=="Lock"||!e.isPrimary)return;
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
            onClickCapture={e=>{
              if(activation.face)return;
              if(!["Intro","Shop","Confirm","Gift","Room","Food","Pet"].includes(screen))return;
              if(e.detail && performance.now()-last.current<160)e.stopPropagation();
              else last.current=performance.now();
            }}>
            {now&&(lost?<section className={css.panel}><h2>Device paused</h2><small>Recover this simulator in Devices.</small></section>:childMismatch?<section className={css.panel}><h2>{activation.link?"Profile unavailable":"Checking profile…"}</h2><small>{activation.link?"Ask a parent to check the assignment.":""}</small></section>:(!child&&activation.face)||(ready&&display()))}
            {error&&<p role="alert" className={css.error}>{error}</p>}
          </div>
        </div>
        <nav>{demo||child?<>{shortcuts}{child&&passport&&allowPet&&<button onClick={()=>openCloud(true)}>Passport</button>}</>:<><button onClick={power}>{screen==="Off"?"Power on":"Power off"}</button>
          <button onClick={()=>screen==="Firmware"&&!engine?.cloud?runDevice("restart"):window.location.reload()}>Restart</button><button onClick={()=>go("Home")}>Home</button></>}</nav>
      </section>
      {!demo&&!child&&<aside>
        <div className={css.status}><b>Developer controls</b><span>{screen}</span></div>
        <FirmwareStatus/>
        {!managed&&allowPet&&ready&&!lost&&<section className={css.engine}>
          <strong>Petopia · Device test</strong>
          <div>Firmware v{base.version} · 480 × 480 · LVGL</div>
          {source.sha!==base.sha&&<div role="alert">This test uses its own pinned artwork. A rebuild is needed for newer firmware.</div>}
          {screen==="Firmware"&&engine?.cloud?<><p>{mileage.temporary?"Practice miles · Distance is temporary":clean?"Read-only cloud restore":"Playing with your LegacyLink save"} · Shared engine</p><div><button onClick={()=>go("Petopia")}>Exit game</button></div></>:screen==="Firmware"?<>
            <p>{testName} · Temporary save. Restart keeps this session. Leaving discards it.</p>
            <div><button onClick={()=>runDevice("restart")}>Restart test</button><button onClick={()=>go("Petopia")}>Exit test</button></div>
          </>:<>
            <p>Continue or Start Game uses your LegacyLink save. These tests use temporary copies.</p>
            <div>{save.pet&&<button onClick={()=>runDevice("copy")}>Test with {save.pet.name}</button>}
            <button onClick={()=>runDevice("fresh")}>Fresh start</button></div>
          </>}
        </section>}
        <Link className="mt-3 block font-bold text-forest underline" href="/profile/devices">Manage devices &amp; Trailblazers →</Link>
        {managed&&<><h2>Managed play · {activation.link?.player}</h2>
        <p>{reason||[allowPet?"Petopia on":"Petopia off",allowWalk?"Trailhead on":"Trailhead off"].join(" · ")}</p>
        <p>Parent preview only. Stay signed in as the adult and supervise this session.</p></>}
        <h2>Petopia · {clean?"Cloud restore test":"Cloud save"}</h2>
        <p role="status">{reason||(!connected?"Offline · Local changes sync when Wi-Fi returns":!ticket?"Waiting for a linked account":sync)}</p>
        {allowPet&&!replay&&save.pet&&(save.pet.id?<div className="my-2 text-sm">{passport&&<><b>Pet ID · {passport.number}</b><div className={css.grid}><button onClick={()=>{setPet(save.pet);openCloud(true);}}>Open passport</button></div></>}<Link className="underline" href="/petopia">Ownership history →</Link></div>:<p role="alert">Adoption pending. Stay connected until LegacyLink confirms your pet ID.</p>)}
        {clean?<p>Read-only pet test. Local saves are ignored. <a className="underline" href="/admin/dinglehopper/simulator">Return to simulator</a></p>:<>
          <p>{screen==="Firmware"&&engine?.cloud&&passport?"Passport · Tap either side or swipe to turn pages. Swipe down or tap the bottom chevron to return.":"Pets and discoveries sync with the assigned Trailblazer."}</p>
          <p><button className="underline" disabled={!ticket||!connected} onClick={()=>{setSync("Checking cloud save…");retrySync(v=>v+1);}}>Sync now</button> · <a className="underline" href="?restore=cloud" target="_blank" rel="noreferrer">Test cloud restore</a></p>
        </>}
        {clean||managed?<p>{activation.link?.serial} · {activation.link?.player}</p>:activation.controls}
        {blocked&&<p role="alert">Save unavailable. Check browser storage or reset the simulator.</p>}
        <h2>Open a screen</h2>
        <div className={css.grid}>{shortcuts}
          {!managed&&<><button onClick={()=>intro(true)}>Replay Intro</button>
          <button onClick={()=>intro(true,true)}>Try adoption</button>
          <button onClick={()=>{setRehearsal([0,0,0,0]);setReplay(true);setPet({cat:3,name:"Maple",fed:false});go("Room");}}>Try feeding</button>
          <button onClick={()=>go("Settings")}>Settings</button></>}
        </div>
        {allowPet&&<p>{replay?"Practice session · No pet changes saved":save.pet?save.pet.name+(save.pet.fed?" · Charged":" · Snack available"):"Practice shortcuts leave saved pets alone."}</p>}
        {allowWalk&&<><h2>The Lost Scout</h2>
        {save.pet?.id&&allowPet&&<div className="my-2 text-sm">
          <b>{save.pet.name} · {milesText(mileage.meters)} mi traveled</b>
          <p>{mileage.temporary?"Practice miles only · Not saved":mileage.status||"Walk route tracks simulated GPS movement."}</p>
          {receiver.report&&<p aria-live="polite">{receiver.report}</p>}
          {!managed&&!clean&&<div className={css.grid}>
            {mileage.temporary&&<>
              <button disabled={moving||receiver.running} onClick={()=>void receiver.practice(true)}>120 m loop</button>
              <button disabled={moving||receiver.running} onClick={()=>void receiver.practice(false)}>GPS drift test</button>
            </>}
            {mileage.temporary?<><button onClick={()=>{walk(false);mileage.test(16093);}}>Near 10 miles</button><button onClick={()=>{walk(false);mileage.test(null);}}>End practice</button></>:
              <button onClick={()=>{walk(false);mileage.test(0);}}>Practice miles</button>}
          </div>}
        </div>}
        {slider("Distance to box",distance,966," m",v=>{say("");walk(false);move(v);})}
        {slider("Heading",heading,359,"°",turn)}
        <div className={css.grid}>
          <button onClick={()=>{go("Walk");move(0);}}>Arrive</button>
          <button onClick={()=>{if(screen!=="Walk")go("Walk");checkIn();}}>Scan tag</button>
          <button onClick={()=>{route();}}>Restart walk</button>
        </div>
        </>}<h2>Device conditions</h2>
        <div className={css.checks}>
          {check("GPS fix",fix,v=>{gps(v);say("");})}{check("Matching tag",matching,v=>{tag(v);say("");})}
          {check("Wi-Fi",connected,v=>{wifi(v);say("");})}{check("Fail saves",fail,v=>{setFail(v);warn("");})}
        </div>
        {slider("Battery",battery,100,"%",charge)}
        {!clean&&!managed&&<><h2>Local progress</h2>
        <div className={css.grid}>
          <button onClick={()=>snapshot(save)}>Bookmark</button>
          <button disabled={!canClear||!snap||lost||pendingPet||snap.pet?.id!==save.pet?.id} onClick={()=>{if(snap&&persist(snap))go("Home");}}>Restore</button>
          <button disabled={!canClear} onClick={()=>{if(confirm("Clear local progress? Your linked cloud pet and discoveries will return on sync.")&&persist(empty,true)){setFail(false);go("Lock");}}}>Clear</button>
        </div>
        <p>Bookmarks only restore progress for the same pet. Clearing local data keeps account pets.</p></>}
      </aside>}
    </div>
  </main>;
}
