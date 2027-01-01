"use client";
import {useState,useEffect,useRef,useMemo} from "react";
import {pairing,type LinkState} from "@/lib/simulatorLink";
import QRCode from "./qr";
import css from "./sim.module.css";

export function Scan({url}:{url:string}){
  const {path,size}=useMemo(()=>{
    const matrix=new QRCode(0,0);
    matrix.addData(url);
    matrix.make();
    const n=matrix.getModuleCount();
    let path="";
    for(let y=0;y<n;y++)for(let x=0;x<n;x++)
      if(matrix.isDark(y,x))path+="M"+x+" "+y+"h1v1h-1z";
    return {path,size:n+8};
  },[url]);
  return <svg aria-label="Scan on your phone to activate" role="img" viewBox={`-4 -4 ${size} ${size}`} shapeRendering="crispEdges" style={{width:"49cqw",height:"49cqw",background:"white",flexShrink:0}}><path d={path}/></svg>;
}

export function usePairing(enabled:boolean,online:boolean,onReset:()=>void,onLink:()=>void){
  const [link,setLink]=useState<LinkState>();
  const [confirmAction,requestAction]=useState<{op:"reset"|"unlink";ticket:string}|null>(null);
  const [setup,setSetup]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [origin,setOrigin]=useState("");
  const [verified,setVerified]=useState(0);
  const version=useRef(0);
  const state=link?.state;
  const managed=!!link?.controls;

  useEffect(()=>{
    if(!enabled||!online)return;
    let closed=false;
    const refresh=async()=>{
      const seq=version.current;
      if(busy||closed)return;
      try{
        const data=await pairing("status");
        if(closed||seq!==version.current)return;
        setOrigin(window.location.origin);
        setVerified(Date.now());
        setLink(data);
        setError("");
        if(data.state==="pair"||data.state==="pending")setSetup(true);
      }catch{if(!closed&&seq===version.current){setVerified(0);setError("Couldn’t sync. Check your admin session.");}}
    };
    void refresh();
    window.addEventListener("focus",refresh);
    const timer=setInterval(refresh,state==="pair"||state==="pending"?3000:managed?5000:15000);
    return ()=>{closed=true;clearInterval(timer);window.removeEventListener("focus",refresh);};
  },[enabled,online,state,busy,managed]);

  async function run(op:string){
    if(!online||!link||busy)return;
    if(op==="reset"&&!confirm("Unlink this virtual device and erase its local pet and discovery? Cloud pets and physical devices are unaffected."))return;
    if(op==="unlink"&&!confirm("Remove this simulator link? Your local practice pet will stay."))return;
    version.current++;
    setBusy(true);
    setError("");
    try{
      const data=await pairing(op,link.ticket,op==="approve"?link.match??undefined:undefined);
      if(data.state==="invalid"){setError("This session changed. Check the latest screen.");return;}
      setLink(data);
      if(op==="reset")onReset();
      setSetup(op!=="cancel");
    }catch{setError("Couldn’t confirm the change. Check your connection.");}
    finally{setBusy(false);}
  }

  const url=origin+"/profile/devices/simulator?t="+link?.ticket;
  const button=(text:string,fn:()=>void)=><button className={css.action} disabled={busy} onClick={fn}>{text}</button>;
  const face=setup&&link?<section className={css.panel}>
    {!online?<><h2>Wi-Fi is off</h2><small>Turn on Wi-Fi in Device conditions to continue.</small></>:
    state==="welcome"?<><h2>Hello, Trailblazer!</h2><small>{link.serial} · Test device</small><strong>✓ Demo Wi-Fi</strong>{button("Generate QR code",()=>run("start"))}</>:
    state==="pair"?<><small>Scan with your phone</small><Scan url={url}/><strong style={{letterSpacing:".08em"}}>PIN {link.pin}</strong><small>Expires {new Date(link.expires!).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</small></>:
    state==="pending"?<><h2>Link {link.player}?</h2><small>Match this code on your phone</small><strong>{link.match}</strong>{button("Confirm link",()=>run("approve"))}{button("Decline",()=>run("cancel"))}</>:
    <><h2>Welcome, {link.player}!</h2><small>{link.serial} is linked.</small>{button("Start exploring",()=>{setSetup(false);onLink();})}</>}
  </section>:null;

  const controls=link?.lost?<p role="alert">Reported lost. Recover this unit in Devices to resume.</p>:<>
    <h2>Activation · Simulator only</h2>
    <p aria-live="polite">{error||(!online?"Wi-Fi off · Sync paused":link?link.serial+" · "+(state==="active"?"Linked to "+link.player:state==="pending"?"Confirm the match":state==="pair"?"Waiting for phone":"Ready for setup"):"Checking test device…")}</p>
    <div className={css.grid}>
      <button disabled={!link||busy} onClick={()=>setSetup(true)}>{state==="active"?"View link":"Start activation"}</button>
      {state==="pair"&&<button disabled={!online||busy} onClick={()=>run("start")}>New QR + PIN</button>}
      {(state==="pair"||state==="pending")&&<button disabled={!online||busy} onClick={()=>run("cancel")}>Cancel setup</button>}
      {state==="active"&&<button disabled={!online||busy} onClick={()=>requestAction({op:"unlink",ticket:link!.ticket})}>Unlink device</button>}
      <button disabled={!online||!link||busy} onClick={()=>link&&requestAction({op:"reset",ticket:link.ticket})}>Factory reset</button>
      {setup&&<button onClick={()=>setSetup(false)}>Exit setup</button>}
    </div>
    {confirmAction&&link&&confirmAction.ticket===link.ticket&&<section role="group" aria-label="Confirm device change">
      <p>{confirmAction.op==="reset"?"Reset activation":"Unlink this simulator"}? You’ll need to pair again. Your account keeps its pets and discoveries. Sign in with the same LegacyLink account to resume.</p>
      <div className={css.grid}>
        <button onClick={()=>requestAction(null)}>Cancel</button>
        <button disabled={!online||busy} onClick={()=>{requestAction(null);void run(confirmAction.op);}}>Confirm {confirmAction.op}</button>
      </div>
    </section>}
    {state==="pair"&&online&&<p><a className="underline" href={url} target="_blank" rel="noreferrer">Open phone setup</a> · PIN valid for 10 minutes. Five wrong tries end setup.</p>}
  </>;
  return {face,controls,link,verified,close:()=>setSetup(false)};
}
