"use client";
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import bundled from "./catalog.json";
import base from "./firmware/baseline.json";
import css from "./sim.module.css";

type Source=Pick<typeof base,"sha"|"version"|"branch">;
type Layout=Pick<typeof bundled,"starts"|"catalog"|"tileHeight"|"sheetHeight">;
type Artwork={source:Source;layout:Layout;sheets:Record<string,HTMLImageElement>};
type Check={verified?:boolean;source:Source|null;test:string|null;checked:number;issue:string|null;images?:Record<string,string>;layout?:Layout};
const paths=["rooms.png","type.webp","menus.webp","closet.webp","pet-layers.png","nav.png",...Array.from({length:6},(_,i)=>"boards-"+i+".webp")];
const initial:Artwork={source:base,layout:bundled,sheets:{}};
async function decode(images:Record<string,string>){
 const sheets:Artwork["sheets"]={};
 await Promise.all([...paths,...(images["titles.png"]?["titles.png"]:[])].map(async path=>{
   const image=new Image();
   image.src=images[path]||"/dinglehopper/"+path;
   await image.decode();
   sheets[path]=image;
 }));
 return sheets;
}
function useBundle(){
 const [art,setArt]=useState(initial);
 const [report,reportCheck]=useState<Check|null>(null);
 const [checking,busy]=useState(true);
 const [failed,fail]=useState(false);
 const refresh=useRef(()=>{});
 const [attempt,retry]=useState(0);
 useEffect(()=>{
   let active=true,running=false;
   let current=initial;
   const controller=new AbortController();
   async function update(verify=false){
     if(running||!active)return;
     running=true;
     busy(true);
     try{
       const res=await fetch("/admin/dinglehopper/simulator/firmware"+(verify?"?verify=1":""),{cache:"no-store",signal:controller.signal});
       if(!res.ok)throw Error();
       const {images,layout,...info}:Check=await res.json();
       if(!info.issue&&info.source&&images&&info.source.sha!==current.source.sha){
         const next={source:info.source,layout:layout??bundled,sheets:await decode(images)};
         // Publish the complete set in one render. Never mix two revisions.
         if(active){current=next;setArt(next)}
       }
       if(active)reportCheck(info);
     }catch{
       if(active)reportCheck({issue:"Check unavailable",source:null,test:null,checked:Date.now()});
     }finally{
       running=false;
       if(active)busy(false);
     }
   }
   refresh.current=()=>void update(true);
   const timer=window.setInterval(()=>{if(!document.hidden)void update()},300000);
   const resume=()=>{if(!document.hidden)void update()};
   decode({}).then(sheets=>{
     if(!active)return;
     current={...initial,sheets};setArt(current);fail(false);
     document.addEventListener("visibilitychange",resume);
     void update();
   }).catch(()=>{if(active){fail(true);busy(false)}});
   return ()=>{active=false;controller.abort();clearInterval(timer);document.removeEventListener("visibilitychange",resume)};
 },[attempt]);
 return {...art,report,checking,failed,check:()=>refresh.current(),retry:()=>retry(n=>n+1)};
}
const Firmware=createContext<ReturnType<typeof useBundle>|null>(null);
export function FirmwareProvider({children}:{children:ReactNode}){
 const value=useBundle();
 return <Firmware.Provider value={value}>{children}</Firmware.Provider>;
}
export function useFirmware(){
 const value=useContext(Firmware);
 if(!value)throw Error("Missing firmware provider");
 return value;
}
export function FirmwareStatus(){
 const {source,layout,checking,report,failed,sheets,check}=useFirmware();
 const verified=!!sheets["closet.webp"]&&!failed&&report?.source?.sha===source.sha&&!report.issue;
 const issue=failed?"Artwork unavailable":report?.issue;
 return <section className={css.firmware}>
   <div className="flex items-center justify-between gap-2"><strong>Firmware v{source.version}</strong>
     <span aria-live="polite" data-ok={verified&&!checking}>{checking?"Checking…":verified?"Assets synced":"Check needed"}</span>
   </div>
   <div>{layout.starts[4]} accessories · Wi-Fi test {report?.test?"v"+report.test:"unverified"}</div>
   {issue&&<div>{issue}. {report?.source&&report.source.sha!==source.sha?"Pending v"+report.source.version+". ":""}{!failed&&"Using the last loaded set."}</div>}
   <div className="flex items-center justify-between gap-2">
     <a className="underline" title={source.branch} href={"https://github.com/calebthomasg/legacylinks/commit/"+source.sha} target="_blank" rel="noreferrer">Source {source.sha.slice(0,7)}</a>
     {report&&<span>Checked {new Date(report.checked).toLocaleTimeString([], {hour:"numeric",minute:"2-digit"})}</span>}
   </div>
   <button type="button" disabled={checking||failed} className="font-bold text-forest underline" onClick={check}>{checking?"Checking source…":verified&&report?.verified?"Verified · Check again":"Verify assets"}</button>
 </section>;
}
