import {makePanel} from "./runtime.mjs";

async function binary(path,hash){
 const response=await fetch("./"+path);
 if(!response.ok)throw Error("File unavailable");
 const data=await response.arrayBuffer();
 const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",data));
 if(Array.from(digest,n=>n.toString(16).padStart(2,"0")).join("")!==hash)throw Error("Mixed core revisions");
 return data;
}
async function start(options){
 const info=await (await fetch("./source.json",{cache:"no-store"})).json();
 if(info.sha!==options.sha)throw Error("Engine revision changed");
 const [wasm,gz]=await Promise.all([binary("panel.wasm",info.wasm),binary("art.gz",info.pack)]);
 const stream=new Blob([gz]).stream().pipeThrough(new DecompressionStream("gzip"));
 const pack=new Uint8Array(await new Response(stream).arrayBuffer());
 const panel=makePanel(await WebAssembly.compile(wasm),pack,{...options,seed:crypto.getRandomValues(new Uint32Array(1))[0]});
 if(options.desktop)postMessage({art:JSON.parse(new TextDecoder().decode(await binary("vectors.json",info.vectors)))});
 let previousScene;
 let page=0;
 let last=performance.now(),prior=panel.pet.join()+":"+panel.gear.join()+":"+panel.home.join(),paused=false;
 let output;
 function render(){
   if(paused)return;
   const now=performance.now(),ms=Math.min(100,Math.floor(now-last));
   last=now-(now-last-ms)%1;
   const pixels=panel.advance(ms);
   if(panel.api.status()){
     postMessage({exit:panel.api.status()});
     close();return;
   }
   if(page!==panel.api.passportPage()){
     page=panel.api.passportPage();
     postMessage({page});
   }
   const key=panel.pet.join()+":"+panel.gear.join()+":"+panel.home.join();
   if(prior!==key){
     prior=key;
     postMessage({record:panel.pet.slice(),look:panel.gear.slice(),home:panel.home.slice()});
   }
   if(!pixels)return;
   if(options.desktop){
     const ptr=panel.api.sceneState();
     const scene=new Int32Array(panel.api.memory.buffer,ptr,64);
     if(scene[0]){
       if(!previousScene||scene.some((n,i)=>previousScene[i]!==n)){
         previousScene=scene.slice();
         postMessage({scene:previousScene,name:new TextDecoder().decode(panel.pet.slice(14)).split("\0")[0]});
       }
       return;
     }
     previousScene=null;
   }
   if(output?.length!==pixels.length*4)output=new Uint8ClampedArray(pixels.length*4);
   for(let i=0;i<pixels.length;i++){
     const c=pixels[i],r=c>>11,g=c>>5&63,b=c&31;
     output[i*4]=r<<3|r>>2;output[i*4+1]=g<<2|g>>4;
     output[i*4+2]=b<<3|b>>2;output[i*4+3]=255;
   }
   const frame=output.slice();
   postMessage({frame},[frame.buffer]);
 }
 self.onmessage=({data})=>{
   if("passport" in data){panel.passport(data.passport,data.open);return}
   if("move" in data){panel.api.passportMove(data.move);return}
   if("fail" in data){panel.api.failSaves(+data.fail);return}
   if("pause" in data){
     paused=data.pause;last=performance.now();
     if(paused)panel.api.pointerEvent(0,0,0);
   }else if(!paused){
     render();
     panel.api.pointerEvent(data.count,data.x,data.y);
   }
 };
 render();
 setInterval(render,10);
}
self.onmessage=({data})=>{self.onmessage=null;start(data).catch(()=>postMessage({exit:2}))};
