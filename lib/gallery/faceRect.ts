export type FaceRect={x:number;y:number;width:number;height:number};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const round=(n:number)=>Math.round(n*1000000)/1000000;
export function faceRect(ax:number,ay:number,bx:number,by:number):FaceRect{
 const left=clamp(Math.min(ax,bx),0,.985),top=clamp(Math.min(ay,by),0,.985);
 const width=clamp(Math.abs(bx-ax),.015,1-left),height=clamp(Math.abs(by-ay),.015,1-top);
 return {x:round(left),y:round(top),width:round(Math.min(width,1-round(left))),height:round(Math.min(height,1-round(top)))};
}
