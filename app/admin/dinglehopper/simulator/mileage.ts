import {useCallback,useEffect,useRef,useState} from "react";
import {createClient} from "@/utils/supabase/client";

type Inputs={scope:string;pet?:string;ticket:string|null;trail?:string;online:boolean;active:boolean;enabled:boolean;cloud:number};
export function useMileage({scope,pet,ticket,trail,online,active,enabled,cloud}:Inputs){
 const prefix=scope+":miles:"+pet+":";
 const [confirmed,setConfirmed]=useState({prefix:"",meters:0});
 const [practice,preview]=useState<{prefix:string;meters:number}|null>(null);
 const [status,report]=useState({prefix:"",text:""});
 const segment=useRef<{key:string;meters:number}|null>(null);
 const temporary=practice?.prefix===prefix;
 const meters=temporary?practice.meters:Math.max(cloud,confirmed.prefix===prefix?confirmed.meters:0);
 const test=(n:number|null)=>preview(n===null?null:{prefix,meters:n});
 const step=useCallback((amount:number)=>{
   if(!enabled||!pet||!ticket||!trail||!Number.isSafeInteger(amount)||amount<=0||amount>966)return;
   if(temporary){
     preview(old=>old?.prefix===prefix?{prefix,meters:old.meters+amount}:old);
     return;
   }
   try{
     let part=segment.current;
     if(!part||!part.key.startsWith(prefix)||part.meters+amount>966){
       part={key:prefix+crypto.randomUUID(),meters:0};
       segment.current=part;
     }
     localStorage.setItem(part.key,String(part.meters+amount));
     part.meters+=amount;
     report({prefix,text:"Distance pending sync"});
   }catch{report({prefix,text:"Could not store distance on this browser."});}
 },[enabled,pet,ticket,trail,temporary,prefix]);

 // Persist each step locally, then upload cumulative segments when movement stops.
 // Retrying the same key or receiving older progress cannot add duplicate miles.
 useEffect(()=>{
   if(active)return;
   segment.current=null;
   if(!enabled||!pet||!ticket||!trail||!online||temporary)return;
   let disposed=false,running=false;
   const flush=async()=>{
     if(disposed||running)return;
     running=true;
     try{
       for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
         const raw=localStorage.getItem(key);
         if(!raw)continue;
         const {data,error}=await createClient().rpc("sim_pet_meters",{
           ticket,trail,pet,walk_id_in:key.slice(prefix.length),meters_in:Number(raw)
         });
         if(disposed)return;
         if(error||!Number.isSafeInteger(data)||data<0)throw Error();
         if(localStorage.getItem(key)===raw)localStorage.removeItem(key);
         setConfirmed(old=>({prefix,meters:Math.max(data,old.prefix===prefix?old.meters:0)}));
         report({prefix,text:"Distance synced"});
       }
     }catch{if(!disposed)report({prefix,text:"Distance sync pending. Retrying…"});}
     finally{running=false;}
   };
   void flush();
   const timer=setInterval(flush,15000);
   window.addEventListener("focus",flush);
   return ()=>{disposed=true;clearInterval(timer);window.removeEventListener("focus",flush)};
 },[prefix,enabled,active,pet,trail,ticket,online,temporary]);
 return {meters,temporary,test,step,status:status.prefix===prefix?status.text:""};
}
