import {useEffect,useEffectEvent,useState} from "react";

type Receiver={
 _initialize():void;
 sample(lat:number,lon:number,speed:number,hdop:number,time:number,age:number,valid:number):number;
};
let compiled:Promise<WebAssembly.Module>|undefined;
async function receiver(){
 if(!compiled)compiled=fetch("/dinglehopper/core/gps.wasm",{cache:"no-store"}).then(async r=>{
   if(!r.ok)throw Error();
   return WebAssembly.compile(await r.arrayBuffer());
 }).catch(error=>{compiled=undefined;throw error});
 const gps=new WebAssembly.Instance(await compiled,{}).exports as unknown as Receiver;
 gps._initialize();
 let time=0;
 // Synthetic local frame. The generated coordinates are never persisted.
 return (north:number,east:number,speed=1.5,hdop=1.1,valid=true)=>{
   const scale=180/(6371000*Math.PI);
   const lat=33+north*scale,lon=-97+east*scale/Math.cos(33*Math.PI/180);
   return gps.sample(lat,lon,speed,hdop,time+=1000,0,+valid);
 };
}
function routePoint(position:number){
 // Two right-angle turns. Distance is measured along the path, not to the box.
 return [Math.min(300,position)+Math.max(0,position-600),
   Math.min(300,Math.max(0,position-300))] as const;
}

export function useGpsRoute(active:boolean,remaining:number,scope:string,
 credit:(amount:number)=>void,advance:(remaining:number)=>void,stop:()=>void){
 const [report,describe]=useState("");
 const [running,setRunning]=useState(false);
 const [visible,setVisible]=useState(true);
 useEffect(()=>{
   const check=()=>setVisible(!document.hidden);
   check();document.addEventListener("visibilitychange",check);
   return ()=>document.removeEventListener("visibilitychange",check);
 },[]);
 const initial=useEffectEvent(()=>966-remaining);
 const tick=useEffectEvent((position:number,meters:number)=>{
   if(!active||!visible)return;
   if(meters>0)credit(meters);
   advance(966-position);
   if(position>=966)stop();
 });
 const failed=useEffectEvent(()=>{stop();describe("GPS engine unavailable. Retry Walk route.")});
 useEffect(()=>{
   if(!active||!visible)return;
   let cancelled=false,timer:number|undefined;
   let position=initial();
   receiver().then(fix=>{
     if(cancelled)return;
     fix(...routePoint(position));
     let credited=0,count=0;
     timer=window.setInterval(()=>{
       if(cancelled||document.hidden)return;
       // Eight 1 Hz receiver samples per UI tick, accelerated for the simulator.
       let amount=0;
       for(let i=0;i<8&&position<966;i++){
         position=Math.min(966,position+1.5);
         amount+=fix(...routePoint(position));count++;
       }
       credited+=amount;
       describe("Simulated GPS · "+count+" samples · "+credited+" m this leg");
       tick(position,amount);
       if(position===966)clearInterval(timer);
     },120);
   }).catch(()=>{if(!cancelled)failed()});
   return ()=>{cancelled=true;clearInterval(timer)};
 },[active,visible,scope]);

 // Practice-only traces exercise the same compiled receiver as Walk route.
 async function practice(loop:boolean){
   if(running||active)return;
   setRunning(true);
   try{
     const fix=await receiver();
     let total=0;
     if(loop){
       for(let i=0;i<=80;i++){
         const n=i*1.5;
         total+=fix(Math.min(30,n)-Math.min(30,Math.max(0,n-60)),
           Math.min(30,Math.max(0,n-30))-Math.max(0,n-90));
       }
     }else{
       for(let i=0;i<120;i++)total+=fix(4*Math.sin(i),2*Math.cos(i),0.05);
       total+=fix(500,0);total+=fix(0,0);
       total+=fix(10,0,1.5,8);total+=fix(12,0);
       total+=fix(17,0,1.5,1,false);total+=fix(100,0);
     }
     describe((loop?"120 m loop":"Drift, jump, weak and lost signals")+" · "+total+" m credited");
     credit(total);
   }catch{describe("GPS test unavailable. Try again.")}
   finally{setRunning(false)}
 }
 return {report,practice,running};
}
