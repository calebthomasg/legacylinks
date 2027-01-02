// No filesystem, device, credentials or network imports. Only the panel, taps and in-memory saves cross this boundary.
export function makePanel(module,pack,{record,look,home,found,fail,direct,desktop,seed}){
 const wasi={
   fd_close:()=>8,fd_seek:()=>8,fd_write:()=>8,
   proc_exit:()=>{throw Error("Firmware stopped")}
 };
 const api=new WebAssembly.Instance(module,{wasi_snapshot_preview1:wasi}).exports;
 api._initialize();
 if(pack.length>8*1024*1024)throw Error("Artwork size");
 const bytes=(ptr,n)=>new Uint8Array(api.memory.buffer,ptr,n);
 bytes(api.packBuffer(),pack.length).set(pack);
 const pet=bytes(api.recordBuffer(),38),gear=bytes(api.lookBuffer(),4);
 if(record){
   if(record.length!==38||record[0]!==1||record[9]>3||record[10]>4||record[11]>5||record[12]>9||record[13]>1||record[37])throw Error("Invalid starter");
   pet.set(record);
 }
 const decor=bytes(api.homeBuffer(),2);
 if(home){
   if(!(home instanceof Uint8Array)||home.length!==2||home.some(n=>n>=5))throw Error("Invalid home");
   decor.set(home);
 }
 if(look)gear.set(look);
 if(desktop)api.desktopMode();
 if(!api.boot(pack.length,seed,+!!found,+!!fail,Number(direct)||0))throw Error("Pack unavailable");
 let pixels;
 function advance(ms){
   const p=api.tick(ms);
   if(!p)return null;
   const width=api.frameWidth();
   const source=new Uint16Array(api.memory.buffer,p,(desktop?854:480)*480);
   if(desktop&&width===480){
     pixels=new Uint16Array(480*480);
     for(let y=0;y<480;y++)pixels.set(source.subarray(y*854,y*854+480),y*480);
   }else pixels=source;
   return pixels;
 }
 function passport(info,open=false){
   const out=bytes(api.passportBuffer(),96);
   out.fill(0);
   if(info){
     [info.number,info.adopted,info.discovery||""].forEach((value,i)=>{
       out.set(new TextEncoder().encode(value).slice(0,31),32*i);
     });
   }
   api.passportUpdate(info?.days||0,+open,info?.meters||0);
 }
 return {api,pet,gear,home:decor,advance,passport,get pixels(){return pixels}};
}
