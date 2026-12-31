export type PhotoCrop={x:number;y:number;zoom:number};
export const DEFAULT_PHOTO_CROP:PhotoCrop={x:.5,y:.5,zoom:1};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const finite=(n:number,fallback:number)=>Number.isFinite(n)?n:fallback;
export function normalizeCrop(c:PhotoCrop):PhotoCrop{
 return {x:clamp(finite(c.x,.5),0,1),y:clamp(finite(c.y,.5),0,1),zoom:clamp(finite(c.zoom,1),1,4)};
}
export function cropRect(width:number,height:number,crop:PhotoCrop){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error("Invalid photo dimensions");
 const c=normalizeCrop(crop),edge=Math.min(width,height)/c.zoom;
 return {x:(width-edge)*c.x,y:(height-edge)*c.y,edge};
}
export function dragCrop(width:number,height:number,crop:PhotoCrop,dx:number,dy:number,frameSize:number):PhotoCrop{
 const c=normalizeCrop(crop);
 if(!Number.isFinite(frameSize)||frameSize<=0)return c;
 const r=cropRect(width,height,c);
 return normalizeCrop({x:width>r.edge?c.x-dx*r.edge/(frameSize*(width-r.edge)):c.x,y:height>r.edge?c.y-dy*r.edge/(frameSize*(height-r.edge)):c.y,zoom:c.zoom});
}
export function zoomCrop(width:number,height:number,crop:PhotoCrop,nextZoom:number):PhotoCrop{
 const c=normalizeCrop(crop),old=cropRect(width,height,c),next=normalizeCrop({...c,zoom:nextZoom}),r=cropRect(width,height,next);
 return normalizeCrop({x:width>r.edge?(old.x+old.edge/2-r.edge/2)/(width-r.edge):.5,y:height>r.edge?(old.y+old.edge/2-r.edge/2)/(height-r.edge):.5,zoom:next.zoom});
}
