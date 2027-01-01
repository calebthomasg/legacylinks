"use client";
import {useEffect,useRef,useState,type PointerEvent} from "react";
import {cropRect,dragCrop,zoomCrop,normalizeCrop,DEFAULT_PHOTO_CROP,type PhotoCrop} from "@/utils/images/photoCrop";
export default function ProfilePhotoCrop({shareChoice,photo,initialCrop,busy,error,onCancel,onSave}:{shareChoice?:React.ReactNode;photo:Blob;initialCrop:PhotoCrop;busy:boolean;error:string;onCancel:()=>void;onSave:(avatar:Blob,crop:PhotoCrop)=>Promise<void>}){
 const dialog=useRef<HTMLDialogElement>(null),frame=useRef<HTMLDivElement>(null),image=useRef<HTMLImageElement>(null);
 const drag=useRef<{x:number;y:number;crop:PhotoCrop;size:number}|null>(null);
 const [url,setUrl]=useState(""),[dimensions,setDimensions]=useState<{w:number;h:number}|null>(null),[crop,setCrop]=useState(()=>normalizeCrop(initialCrop)),[preparing,setPreparing]=useState(false),[localError,setLocalError]=useState("");
 const disabled=busy||preparing;
 useEffect(()=>{const u=URL.createObjectURL(photo);setUrl(u);return()=>URL.revokeObjectURL(u);},[photo]);
 useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);
 const rect=dimensions?cropRect(dimensions.w,dimensions.h,crop):null;
 function pointerDown(e:PointerEvent<HTMLDivElement>){
  if(disabled||!dimensions||!frame.current||(e.pointerType==="mouse"&&e.button!==0))return;
  drag.current={x:e.clientX,y:e.clientY,crop,size:frame.current.getBoundingClientRect().width};e.currentTarget.setPointerCapture(e.pointerId);
 }
 function pointerMove(e:PointerEvent<HTMLDivElement>){const d=drag.current;if(!d||!dimensions)return;setCrop(dragCrop(dimensions.w,dimensions.h,d.crop,e.clientX-d.x,e.clientY-d.y,d.size));}
 async function save(){
  if(disabled||!rect||!image.current)return;setPreparing(true);setLocalError("");
  try{
   const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
   const context=canvas.getContext("2d",{alpha:false});if(!context)throw new Error("Canvas unavailable");
   context.fillStyle="#fff";context.fillRect(0,0,512,512);context.drawImage(image.current,rect.x,rect.y,rect.edge,rect.edge,0,0,512,512);
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",.92));
   if(!blob||blob.type!=="image/jpeg")throw new Error("Crop export unavailable");
   await onSave(blob,normalizeCrop(crop));
  }catch{setLocalError("Could not prepare the cropped image. Try another photo.");}finally{setPreparing(false);}
 }
 return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!disabled)onCancel();}} aria-labelledby="profile-crop-title" className="fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,480px)] overflow-auto rounded-xl bg-white p-5 text-night-sky shadow-xl backdrop:bg-night-sky/70 sm:p-7">
  <div className="flex items-center justify-between gap-2"><h2 id="profile-crop-title" className="text-2xl font-semibold">Adjust profile photo</h2><button type="button" onClick={onCancel} disabled={disabled} aria-label="Close photo crop editor" className="h-10 w-10 rounded-full text-2xl hover:bg-sand">×</button></div>
  <p className="mt-2 text-sm text-night-sky/70">Drag to position the photo and use the slider to zoom.</p>
  <div className="mx-auto my-5 w-full max-w-[310px]">
   <div ref={frame} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}} className="relative aspect-square touch-none cursor-grab select-none overflow-hidden rounded-full border-2 border-white bg-sand shadow-[0_0_0_1px_rgba(16,33,63,.2)] active:cursor-grabbing">
    {url&&<img ref={image} src={url} alt="Profile photo crop preview" draggable={false} onLoad={e=>setDimensions({w:e.currentTarget.naturalWidth,h:e.currentTarget.naturalHeight})} onError={()=>{setDimensions(null);setLocalError("This photo cannot be opened in your browser. Choose a JPEG, PNG or WebP image.");}} className="pointer-events-none absolute max-w-none select-none" style={rect&&dimensions?{width:dimensions.w/rect.edge*100+"%",height:dimensions.h/rect.edge*100+"%",left:-rect.x/rect.edge*100+"%",top:-rect.y/rect.edge*100+"%",objectFit:"fill"}:{opacity:0}}/>}
    {!dimensions&&!localError&&<div className="absolute inset-0 grid place-items-center text-sm">Loading photo…</div>}
   </div>
  </div>
  <div className="space-y-3">
   <label className="block text-sm font-semibold">Zoom <span className="float-right font-normal tabular-nums">{crop.zoom.toFixed(1)}×</span><input aria-label="Zoom profile photo" type="range" min={1} max={4} step={.05} value={crop.zoom} disabled={!dimensions||disabled} onChange={e=>{if(dimensions)setCrop(c=>zoomCrop(dimensions.w,dimensions.h,c,Number(e.target.value)));}} className="mt-1 block w-full accent-sky"/></label>
   <details className="rounded-lg bg-sand px-3 py-2"><summary className="cursor-pointer text-sm font-semibold">Fine-tune position</summary><div className="mt-3 grid gap-3 sm:grid-cols-2">
    <label className="block text-xs">Horizontal<input aria-label="Horizontal profile photo position" type="range" min={0} max={1} step={.01} value={crop.x} disabled={!dimensions||disabled} onChange={e=>setCrop(c=>({...c,x:Number(e.target.value)}))} className="block w-full accent-sky"/></label>
    <label className="block text-xs">Vertical<input aria-label="Vertical profile photo position" type="range" min={0} max={1} step={.01} value={crop.y} disabled={!dimensions||disabled} onChange={e=>setCrop(c=>({...c,y:Number(e.target.value)}))} className="block w-full accent-sky"/></label>
   </div></details>
   <button type="button" disabled={disabled||!dimensions} onClick={()=>setCrop({...DEFAULT_PHOTO_CROP})} className="text-sm font-semibold text-night-sky underline">Reset framing</button>
  </div>
  {(error||localError)&&<p role="alert" className="mt-3 rounded-lg bg-coral/10 p-3 text-sm">{error||localError}</p>}
  {shareChoice}
  <div className="mt-5 flex flex-wrap justify-end gap-2"><button type="button" disabled={disabled} onClick={onCancel} className="rounded-full border border-night-sky/20 px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="button" onClick={()=>void save()} disabled={!dimensions||disabled} className="rounded-full bg-sky px-6 py-2.5 text-sm font-semibold text-night-sky disabled:opacity-50">{disabled?"Saving…":"Save photo"}</button></div>
 </dialog>
}

