export const EXPORT_WIDTH=1280,EXPORT_HEIGHT=720,MAX_EXPORT_BYTES=25*1024*1024;
export function containRegion(w:number,h:number,frameWidth:number,frameHeight:number,scale=1){
 const ratio=Math.min(frameWidth/w,frameHeight/h)*scale;
 const width=w*ratio,height=h*ratio;
 return {x:(frameWidth-width)/2,y:(frameHeight-height)/2,width,height};
}
export function exportMime(supported:(mime:string)=>boolean,audio:boolean){
 const formats=audio?["video/mp4;codecs=avc1.42001f,mp4a.40.2","video/mp4","video/webm;codecs=vp8,opus","video/webm"]:["video/mp4;codecs=avc1.42001f","video/mp4","video/webm;codecs=vp8","video/webm"];
 return formats.find(supported)??null;
}
