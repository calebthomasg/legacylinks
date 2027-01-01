"use client";
import {catalog} from "./catalog.json";
import {useLayoutEffect,useEffect,useRef} from "react";

// Port of PetopiaRoom.h. 240px layers, pivot (120,233), 480px panel, 40ms tick.
const eyes=[[56,35,63,38],[57,35,61,38],[63,35,50,38],[63,67,49,6],[62,63,51,9]];
const colors=["#cfffff","#ffef79","#c8a9ff","#ffd0a4","#ffef79"];
const div=Math.trunc;
const pulse=(t:number,d:number)=>t<0||t>=d?0:div(4*t*(d-t)/div(d*d/100));
function event(first:number,range:number,duration:number,gap:number,jitter:number){
 let due=first+div(Math.random()*range);
 return (age:number)=>{
   if(age<due)return -1;
   if(age-due<duration)return age-due;
   due=age+gap+div(Math.random()*jitter);
   return -1;
 };
}
export default function RoomCat({look,dressing,cat,charged,close,meal,leaving,bag}:{look:number[];dressing:boolean;cat:number;charged:boolean;close:boolean;meal:boolean;leaving:boolean;bag:boolean}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const outfit=useRef({look,dressing});
 const redraw=useRef<null|(()=>void)>(null);
 useLayoutEffect(()=>{outfit.current={look,dressing};redraw.current?.()},[look,dressing]);
 const exit=useRef(0);
 useEffect(()=>{exit.current=leaving?performance.now():0},[leaving]);
 useEffect(()=>{
   const ctx=canvas.current?.getContext("2d");
   if(!ctx)return;
   const img=new Image(),gear=new Image();
   let timer=0,dead=false;
   const begin=()=>{
    if(dead)return;
    const frame=document.createElement("canvas");
    frame.width=frame.height=240;
    const c=frame.getContext("2d")!;
    const glow=document.createElement("canvas");
    glow.width=glow.height=240;
    const g=glow.getContext("2d")!;
    const outline=document.createElement("canvas");
    outline.width=outline.height=240;
    const edge=outline.getContext("2d")!;
    const [ex,ey,ew,eh]=eyes[cat];
    const col=cat*240;
    c.drawImage(img,col,240,240,240,0,0,240,240);
    const rest=c.getImageData(0,0,240,240).data;
    const rgba=c.createImageData(240,240);
    const blink=event(1300,1500,200,2300,4100), sniff=event(3000,1700,520,3900,5000),wag=event(700,550,2400,900,2900);
    const reduce=matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start=performance.now();
    const cx=close?261:214,bottom=close?374:425;
    let prev="";
    function draw(t:number){
      const eating=meal&&t<2650;
      const b=blink(t),s=sniff(t),w=wag(t);
      const chew=t<1290?0:pulse((t-1290)%310,310);
      const shut=eating?chew:b<0?0:b<80?div(b*100/80):b<120?100:div((200-b)*100/80);
      const lift=eating?div(2*chew/100):div((3*pulse(s,240)+2*pulse(s-280,240))/100);
      const tail=eating?0:div((14*pulse(w,950)-10*pulse(w-950,900)+4*pulse(w-1850,550))/100);
      const h=eating?233-div(14*chew/100):close&&t<640?233-div(24*pulse(t-230,210)/100)+div(6*pulse(t-440,200)/100):233+div(3*pulse(t%3600,3600)/100);
      const {look,dressing}=outfit.current;
      const key=[look[1],h,shut,lift,tail].join();
      if(key!==prev){
        prev=key;
        const out=rgba.data;
        out.fill(0);
        for(let y=0;y<233;y++){
          const sy=232-div(((232-y)*233+div(h/2))/h);
          if(sy<0)continue;
          const src=sy*960,dst=y*960;
          out.set(rest.subarray(src,src+960),dst);
          if(lift&&sy>=74&&sy<=117)out.set(rest.subarray(src+lift*960+192,src+lift*960+484),dst+192);
          if(tail&&sy>=108&&sy<209){
            const shift=tail*(209-sy)**2,dx=div(shift/10000),frac=Math.abs(shift)%10000;
            for(let x=157;x<240;x++){
              const a=x-dx,n=a+(shift>0?-1:1),i=dst+4*x;
              const aa=a>=157&&a<240?rest[src+a*4+3]:0,ab=n>=157&&n<240?rest[src+n*4+3]:0;
              if(aa||ab){const j=src+(aa>=ab?a:n)*4;out.set(rest.subarray(j,j+3),i);}
              out[i+3]=div((aa*(10000-frac)+ab*frac+5000)/10000);
            }
          }
        }
        c.putImageData(rgba,0,0);
        const open=eh-div((eh-2)*shut/100);
        c.imageSmoothingEnabled=false;
        if(![2,3,5,9,10].includes(look[1]))c.drawImage(img,col+ex,480+ey,ew,eh,ex,233-div((233-ey)*h/233)+div((eh-open)*2/3),ew,open);
        if(cat===0){
          edge.clearRect(0,0,240,240);edge.drawImage(frame,0,0);edge.globalCompositeOperation="source-in";
          edge.fillStyle="#216eb0";edge.fillRect(0,0,240,240);edge.globalCompositeOperation="source-over";
        }
        if(charged){
          g.clearRect(0,0,240,240);g.drawImage(frame,0,0);g.globalCompositeOperation="source-in";
          g.fillStyle=colors[cat];g.fillRect(0,0,240,240);g.globalCompositeOperation="source-over";
        }
      }
      const pen=ctx!;
      pen.clearRect(0,0,480,480);
      const leavingMs=Math.max(0,Math.min(220,performance.now()-exit.current));
      const scale=Math.min(dressing?256:265,reduce?(close?265:135):exit.current?265-div(130*(leavingMs/220)**2):close?265-div(130*(Math.max(0,260-t)/260)**2):135)/256;
      const left=cx-120*scale,top=bottom-233*scale,size=240*scale;
      if(charged&&!eating){
        pen.globalAlpha=(85+pulse(t%2100,2100))/255;
        const d=close?6:4;
        for(const [x,y] of [[d,0],[-d,0],[0,d],[0,-d]])pen.drawImage(glow,left+x,top+y,size,size);
        pen.globalAlpha=1;
      }
      if(cat===0)for(const [x,y] of [[3,0],[-3,0],[0,3],[0,-3]])pen.drawImage(outline,left+x,top+y,size,size);
      pen.drawImage(frame,left,top,size,size);
      look.forEach((id,i)=>{
        if(!id)return;
        const index=10*i+id-1,a=catalog[index];
        const dx=i===1&&id===8&&ey>=52?-10:0;
        let dy=i===3?0:div((233-h)*(233-a.y-div(a.h/2))/233);
        if(i===1&&ey>=52&&[1,6,7,8].includes(id))dy+=5;
        pen.drawImage(gear,index%5*200,div(index/5)*128,a.w,a.h,
          cx+Math.round((a.x+dx-120)*scale),bottom+Math.round((a.y+dy-233)*scale),a.w*scale,a.h*scale);
      });
      if(!close){
        pen.fillStyle="#793c00";pen.beginPath();pen.roundRect(100,209,108,10,5);pen.fill();
      }
      if(bag&&!close&&!eating)pen.drawImage(img,cat===4?240:col,720,70,66,119,144,70,66);
      if(eating){
        if(t<1580){
          const r=Math.min(t,300),f=Math.min(Math.max(t-300,0),580),z=(582-div(326*r/300))/256;
          pen.save();pen.translate(234-div(80*r/300)-div(35*f/580),247-div(70*r/300)+div(82*f/580)-div(42*pulse(f,580)/100));
          pen.rotate(123*Math.PI/180*Math.min(Math.max(t-640,0),320)/320);pen.scale(z,z);
          pen.drawImage(img,cat===4?240:col,720,70,66,-35,-33,70,66);pen.restore();
        }
        for(let i=0;i<6;i++){
          const u=t-900-100*i;if(u<0||u>=440)continue;
          pen.fillStyle=i%2?"#965024":"#f4b44c";pen.beginPath();pen.arc(147+div(44*u/440)+(i%3)*3,274+div(80*u*u/440**2),4.5,0,Math.PI*2);pen.fill();
        }
        if(t>=1950){
          const z=(75+div(35*pulse(t-1950,650)/100))/256;
          pen.drawImage(img,960,720,176,160,193-88*z,285-div((t-1950)/12)-80*z,176*z,160*z);
        }
      }
    }
    redraw.current=()=>draw(reduce?3600:Math.floor(performance.now()-start));
    if(reduce)draw(3600);
    else {draw(0);timer=window.setInterval(()=>draw(Math.floor(performance.now()-start)),40);}
   };
   img.src="/dinglehopper/pet-layers.png";
   gear.src="/dinglehopper/closet.webp";
   void Promise.all([img.decode(),gear.decode()]).then(begin);
   return ()=>{redraw.current=null;dead=true;window.clearInterval(timer)};
 },[cat,charged,close,meal,bag]);
 return <canvas ref={canvas} width={480} height={480} aria-hidden className="pointer-events-none absolute inset-0 size-full"/>;
}
