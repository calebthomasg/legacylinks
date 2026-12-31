import {makeTimeline,momentFrameAt} from "./timeline";

import {EXPORT_WIDTH,EXPORT_HEIGHT,MAX_EXPORT_BYTES,containRegion,exportMime} from "./exportGeometry";
export type RenderedMoment={video:Blob;poster:Blob;extension:"mp4"|"webm";duration:number};
const abortError=()=>new Error("Video preparation cancelled.");
function canvasBlob(canvas:HTMLCanvasElement){
 return new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("Could not prepare the cover image.")),"image/jpeg",.82));
}
async function loadImage(url:string,signal:AbortSignal,maxWidth=EXPORT_WIDTH,maxHeight=EXPORT_HEIGHT){
 const response=await fetch(url,{signal,credentials:"same-origin"});
 if(!response.ok)throw new Error("A slideshow image is no longer available.");
 const blob=await response.blob(),objectUrl=URL.createObjectURL(blob);
 try{
  const image=new Image();image.src=objectUrl;await image.decode();
  if(signal.aborted)throw abortError();
  // Downsample decoded images once. The full originals never leave their original storage.
  const r=containRegion(image.naturalWidth,image.naturalHeight,maxWidth,maxHeight);
  const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(r.width));canvas.height=Math.max(1,Math.round(r.height));
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas unavailable.");
  ctx.drawImage(image,0,0,canvas.width,canvas.height);return canvas;
 }finally{URL.revokeObjectURL(objectUrl);}
}
export async function renderMoment(urls:string[],trackUrl:string|null,signal:AbortSignal,onProgress:(percent:number)=>void,credit:string|null=null):Promise<RenderedMoment>{
 if(typeof MediaRecorder==="undefined"||!HTMLCanvasElement.prototype.captureStream)throw new Error("This browser cannot render video. Try a current Chrome, Edge, or Safari.");
 const mime=exportMime(t=>MediaRecorder.isTypeSupported(t),!!trackUrl);
 if(!mime)throw new Error("This browser does not support a compatible video export.");
 const timeline=makeTimeline(urls);if(!timeline.total)throw new Error("Add photographs before sharing.");
 const canvas=document.createElement("canvas");canvas.width=EXPORT_WIDTH;canvas.height=EXPORT_HEIGHT;
 const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw new Error("Canvas unavailable.");
 const audio=trackUrl?new AudioContext():null;
 let source:AudioBufferSourceNode|null=null,stream:MediaStream|null=null,recorder:MediaRecorder|null=null,raf=0;
 const loaded:HTMLCanvasElement[]=[];
 const layer=document.createElement("canvas");layer.width=EXPORT_WIDTH;layer.height=EXPORT_HEIGHT;const layerCtx=layer.getContext("2d",{alpha:false});if(!layerCtx)throw new Error("Canvas unavailable.");
 let logo:HTMLCanvasElement|null=null;
 try{
  if(audio)await audio.resume();
  // Only compress the images used by this version. Load in small batches instead of flooding mobile connections.
  // Rendered frame canvases are capped to 720p and released immediately after export.
  for(let i=0;i<timeline.slides.length;i+=3){
   if(signal.aborted)throw abortError();
   const width=timeline.slides.length>45?640:timeline.slides.length>18?960:EXPORT_WIDTH;
   loaded.push(...await Promise.all(timeline.slides.slice(i,i+3).map(s=>loadImage(s.photo,signal,width,width*9/16))));
   onProgress(Math.round(10*loaded.length/timeline.slides.length));
  }
  logo=await loadImage("/images/dashboard/legacylink-wordmark.svg",signal);
  const background="#10213f";
  function drawLayer(img:HTMLCanvasElement,scale:number,bg:string,opacity:number){
   layerCtx!.fillStyle=bg;layerCtx!.fillRect(0,0,EXPORT_WIDTH,EXPORT_HEIGHT);
   const r=containRegion(img.width,img.height,EXPORT_WIDTH,EXPORT_HEIGHT,scale);
   layerCtx!.drawImage(img,r.x,r.y,r.width,r.height);ctx!.globalAlpha=opacity;ctx!.drawImage(layer,0,0);ctx!.globalAlpha=1;
  }
  function draw(t:number){
   const f=momentFrameAt(timeline,t);
   ctx!.fillStyle=background;ctx!.fillRect(0,0,EXPORT_WIDTH,EXPORT_HEIGHT);
   if(f.previousIndex>=0&&f.opacity<1)drawLayer(loaded[f.previousIndex],1,background,1);
   if(f.index>=0)drawLayer(loaded[f.index],f.scale,background,f.opacity);
   if(f.outro&&logo){
    layerCtx!.fillStyle="#fff";layerCtx!.fillRect(0,0,EXPORT_WIDTH,EXPORT_HEIGHT);
    const r=containRegion(logo.width,logo.height,EXPORT_WIDTH*.46,EXPORT_HEIGHT*.32,f.logoScale);
    layerCtx!.drawImage(logo,(EXPORT_WIDTH-r.width)/2,(EXPORT_HEIGHT-r.height)/2,r.width,r.height);
    if(credit){layerCtx!.fillStyle="#10213f";layerCtx!.font="22px sans-serif";layerCtx!.textAlign="center";layerCtx!.textBaseline="middle";layerCtx!.fillText("Music: "+credit,EXPORT_WIDTH/2,EXPORT_HEIGHT*.89,EXPORT_WIDTH*.9);}
    ctx!.globalAlpha=f.opacity;ctx!.drawImage(layer,0,0);ctx!.globalAlpha=1;
   }
  }
  draw(0);const poster=await canvasBlob(canvas);
  stream=canvas.captureStream(24);
  let gain:GainNode|null=null;
  if(audio&&trackUrl){
   const response=await fetch(trackUrl,{signal});if(!response.ok)throw new Error("The soundtrack is unavailable.");
   const buffer=await audio.decodeAudioData(await response.arrayBuffer());
   source=audio.createBufferSource();source.buffer=buffer;source.loop=true;gain=audio.createGain();
   const destination=audio.createMediaStreamDestination();source.connect(gain);gain.connect(destination);
   for(const track of destination.stream.getAudioTracks())stream.addTrack(track);
  }
  if(signal.aborted)throw abortError();
  const bitrate=Math.min(1150000,Math.floor((MAX_EXPORT_BYTES*.8*8/timeline.total)-96000));
  recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bitrate,audioBitsPerSecond:96000});
  const activeRecorder=recorder,chunks:Blob[]=[];
  let lastPercent=-1;
  const video=await new Promise<Blob>((resolve,reject)=>{
   let done=false;
   const finish=(error?:Error)=>{if(done)return;done=true;cancelAnimationFrame(raf);signal.removeEventListener("abort",cancel);document.removeEventListener("visibilitychange",visibility);if(error){if(activeRecorder.state!=="inactive")activeRecorder.stop();reject(error);}};
   const cancel=()=>finish(abortError());
   const visibility=()=>{if(document.hidden)finish(new Error("Keep this tab open while the video is prepared. Try again."));};
   signal.addEventListener("abort",cancel,{once:true});document.addEventListener("visibilitychange",visibility);
   activeRecorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   activeRecorder.onerror=()=>finish(new Error("Video recording failed on this browser."));
   activeRecorder.onstop=()=>{if(done)return;finish();const actual=activeRecorder.mimeType.split(";")[0]||mime.split(";")[0];resolve(new Blob(chunks,{type:actual}));};
   try{
    if(document.hidden||signal.aborted)throw abortError();
    activeRecorder.start(1000);const start=performance.now();
    if(audio&&source&&gain){const t=audio.currentTime;gain.gain.setValueAtTime(.85,t);gain.gain.setValueAtTime(.85,t+Math.max(0,timeline.total-2));gain.gain.linearRampToValueAtTime(0,t+timeline.total);source.start(t);source.stop(t+timeline.total);}
    const tick=(now:number)=>{if(done)return;const elapsed=Math.min(timeline.total,(now-start)/1000);draw(elapsed);const percent=10+Math.floor(89*elapsed/timeline.total);if(percent!==lastPercent){onProgress(percent);lastPercent=percent;}if(elapsed>=timeline.total){activeRecorder.stop();return;}raf=requestAnimationFrame(tick);};
    raf=requestAnimationFrame(tick);
   }catch(e){finish(e instanceof Error?e:new Error("Video recording failed."));}
  });
  if(!video.size||video.size>MAX_EXPORT_BYTES)throw new Error("The video exceeds the 25 MB sharing limit. Remove some photos or try another browser.");
  const extension=video.type==="video/mp4"?"mp4":video.type==="video/webm"?"webm":null;
  if(!extension)throw new Error("The browser produced an unsupported video format.");
  onProgress(100);return {video,poster,extension,duration:timeline.total};
 }finally{
  cancelAnimationFrame(raf);if(recorder&&recorder.state!=="inactive")recorder.stop();
  try{source?.stop();}catch{}
  stream?.getTracks().forEach(t=>t.stop());if(audio)void audio.close().catch(()=>{});
  for(const image of loaded){image.width=0;image.height=0;}if(logo){logo.width=0;logo.height=0;}canvas.width=0;canvas.height=0;layer.width=0;layer.height=0;
 }
}
