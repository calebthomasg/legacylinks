import sharp from "sharp";
export async function scenes(pack,header){
const output={};
if(pack.toString("ascii",0,4)!=="PTPK")throw Error("Expected unpacked Petopia pack");
if(pack.readUInt32LE(8)>1000)throw Error("Too many layers");
const layers=new Map();
for(let i=12;i<12+pack.readUInt32LE(8)*48;i+=48){
 const name=pack.toString("ascii",i,i+40).split("\0")[0];
 const offset=pack.readUInt32LE(i+40);
 layers.set(name,pack.subarray(offset,offset+pack.readUInt32LE(i+44)));
}
const tiles=[];
function add(key,col,row){
 const p=layers.get(key+".pet");
 if(!p||p.toString("ascii",0,4)!=="PET1")throw Error(key);
 const [x,y,width,height]=[4,6,8,10].map(n=>p.readUInt16LE(n));
 if(x+width>240||y+height>240||p.length!==12+width*height*3)throw Error("Invalid layer "+key);
 const input=Buffer.alloc(width*height*4);
 for(let i=0;i<width*height;i++){
   const c=p.readUInt16LE(12+i*3),r=c>>11,g=c>>5&63,b=c&31;
   input.set([r<<3|r>>2,g<<2|g>>4,b<<3|b>>2,p[14+3*i]],4*i);
 }
 tiles.push({input,raw:{width,height,channels:4},left:240*col+x,top:240*row+y});

}
const cats=[["Sky","rounded","gleaming"],["Sunshine","triangle","wonder"],["Midnight","button","focused"],["Orange Cream","rectangle","side-eye"],["Sunshine","half-moon","glee","Spotted-Sunshine-on-body"]];
cats.forEach(([coat,nose,eye,pattern],i)=>{
 for(const row of [0,1]){
   add(coat,i,row);
   if(pattern)add(pattern,i,row);
   add(nose+"-on-body",i,row);
   if(!row)add(eye+"-on-body",i,row);
 }
 add(eye+"-on-body",i,2);
 add(i===4?"love":"bag"+i,i,3);
});
output["pet-layers.png"]=await sharp({create:{width:1200,height:960,channels:4,background:"#0000"}}).composite(tiles).png({compressionLevel:9}).toBuffer();

const rooms=["home","zoom","door"].map((name,i)=>{
 const data=layers.get(name+".rgb565");
 if(data.length!==480*480*2)throw Error(name);
 const input=Buffer.alloc(480*480*3);
 for(let j=0;j<480*480;j++){
   const c=data.readUInt16LE(j*2),r=c>>11,g=c>>5&63,b=c&31;
   input.set([r<<3|r>>2,g<<2|g>>4,b<<3|b>>2],j*3);
 }
 return {input,raw:{width:480,height:480,channels:3},left:i*480,top:0};
});
async function verifyRooms(){
 const path="rooms.png";
 output[path]=await sharp({create:{width:1440,height:480,channels:3,background:"#000"}}).composite(rooms).png({compressionLevel:9}).toBuffer();
 const decoded=await sharp(output[path]).removeAlpha().raw().toBuffer();
 for(const {left,input} of rooms)for(let y=0;y<480;y++){
   const row=3*(y*1440+left);
   if(!decoded.subarray(row,row+1440).equals(input.subarray(1440*y,1440*(y+1))))throw Error("Room mismatch at "+y);
 }
}
await verifyRooms();

// Second argument is the firmware's IntroBoards.h. Decode in firmware frame order.

const frames=Array.from(header.matchAll(/\{(data\w+),sizeof/g),m=>m[1]);
if(frames.length!==23)throw Error("Unexpected board count");
const words=key=>header.split(key+"[]={")[1].split("};")[0].match(/\d+/g).map(Number);
function decode(key){
 if(key==="title"){const title=layers.get("title.rgb565");if(title?.length!==460800)throw Error(key);return title;}
 const stream=words(key),raw=Buffer.alloc(480*480*2);
 let out=0;
 for(let i=0;i<stream.length;){
   const token=stream[i++],kind=token>>14,n=token&16383;
   if(!n||kind>2||out+n>480*480)throw Error(key);
   for(let j=0;j<n;j++,out++)raw.writeUInt16LE(kind===0?stream[i++]:kind===1?stream[i]:raw.readUInt16LE((out-480)*2),out*2);
   if(kind===1)i++;
 }
 if(out!==480*480)throw Error(key);
 return raw;
}
frames.push("title");
async function boards(){
 for(let i=0;i<24;i+=4){
   const rgb=Buffer.alloc(480*480*3*4);
   frames.slice(i,i+4).forEach((key,k)=>{
     const raw=decode(key);
     for(let j=0;j<480*480;j++){
       const c=raw.readUInt16LE(2*j),r=c>>11,g=c>>5&63,b=c&31;
       rgb.set([r<<3|r>>2,g<<2|g>>4,b<<3|b>>2],3*(j+k*480*480));
     }
   });
   const path="boards-"+i/4+".webp";
   output[path]=await sharp(rgb,{raw:{width:480,height:1920,channels:3}}).webp({lossless:true}).toBuffer();
   if(!rgb.equals(await sharp(output[path]).removeAlpha().raw().toBuffer()))throw Error("Round-trip mismatch "+path);
 }
 const rgba=Buffer.alloc(32*50*4*2);
 ["back","next"].forEach((key,k)=>{
   const raw=Buffer.from(words(key));if(raw.length!==4800)throw Error(key);
   for(let j=0;j<1600;j++){
     const c=raw.readUInt16LE(3*j),r=c>>11,g=c>>5&63,b=c&31;
     rgba.set([r<<3|r>>2,g<<2|g>>4,b<<3|b>>2,raw[3*j+2]],4*(j+k*1600));
   }
 });
 output["nav.png"]=await sharp(rgba,{raw:{width:32,height:100,channels:4}}).png().toBuffer();
}
await boards();
return output;
}


export function wardrobe(src,stableCap){
const runs=Buffer.from(src.split("runs[]={")[1].split("};")[0].match(/\d+/g).map(Number));
const items=Array.from(src.matchAll(/\{"([^"]+)",(-?\d+),(-?\d+),(\d+),(\d+),(\d+)\}/g),([,,...v])=>{
 const [x,y,w,h,offset]=v.map(Number);
 return {x,y,w,h,offset};
});
const starts=src.match(/starts\[\]=\{([\d,]+)\}/)[1].split(",").map(Number);
const total=starts[4],tileHeight=Math.max(...items.map(a=>a.h)),sheetHeight=Math.ceil(items.length/5)*tileHeight;
if(starts.length!==5||items.length!==total+6||total>250||starts[0]!==0||starts.slice(1).some((v,i)=>v<=starts[i]))throw Error("Unexpected wardrobe");
const rgb=c=>[c>>11<<3|c>>13,c>>5&63,c&31].map((v,i)=>i===1?v<<2|v>>4:i===2?v<<3|v>>2:v);
 if(tileHeight>255||sheetHeight>16383)throw Error("Oversize wardrobe");
 const art=Buffer.alloc(1000*sheetHeight*4);
 const titles=[...src.matchAll(/\{"([^"]+)",/g)].map(m=>m[1]);
 if(titles[starts[1]-1]!=="Diamond ball cap")throw Error("Review first-find reward ID");
 // Keep the reward at its original saved ID even if new hats precede it.
 const order=items.map((_,i)=>i);
 if(stableCap){
   if(stableCap>starts[1])throw Error("Missing headwear");
   order.splice(stableCap-1,0,order.splice(starts[1]-1,1)[0]);
 }
 const catalog=order.map((source,i)=>{
   let {x,y,w,h,offset}=items[source];
   if(!w||!h||w>200||h>tileHeight)throw Error("Tile overflow");
   let n=0;
   while(n<w*h){
     const count=runs[offset],alpha=runs[offset+3],pixel=alpha?[...rgb(runs.readUInt16LE(offset+1)),alpha]:[0,0,0,0];
     if(!count||n+count>w*h)throw Error("Invalid run");
     for(let j=0;j<count;j++,n++)art.set(pixel,4*(i%5*200+n%w+1000*(Math.floor(i/5)*tileHeight+Math.floor(n/w))));
     offset+=4;
   }
   if(n!==w*h||offset!==(items[source+1]?.offset??runs.length))throw Error("Bad item "+i);
   return {name:titles[source],x,y,w,h};
 });

 return {art,starts,tileHeight,sheetHeight,catalog};
}
