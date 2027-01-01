// Run from repository root with TrailheadFirstBoot directory and compiled render-pet-labels executable.
const fs=require("node:fs"),sharp=require("sharp"),{execFileSync}=require("node:child_process");
const dir="app/admin/dinglehopper/simulator/", dest="public/dinglehopper/";
const src=fs.readFileSync(process.argv[2]+"/WardrobeArt.h","utf8");
const runs=Buffer.from(src.split("runs[]={")[1].split("};")[0].match(/\d+/g).map(Number));
const items=Array.from(src.matchAll(/\{"([^"]+)",(-?\d+),(-?\d+),(\d+),(\d+),(\d+)\}/g),([,,...v])=>{
 const [x,y,w,h,offset]=v.map(Number);
 return {x,y,w,h,offset};
});
const starts=src.match(/starts\[\]=\{([\d,]+)\}/)[1].split(",").map(Number);
const total=starts[4],tileHeight=Math.max(...items.map(a=>a.h)),sheetHeight=Math.ceil(items.length/5)*tileHeight;
if(starts.length!==5||items.length!==total+6)throw Error("Unexpected wardrobe");
const rgb=c=>[c>>11<<3|c>>13,c>>5&63,c&31].map((v,i)=>i===1?v<<2|v>>4:i===2?v<<3|v>>2:v);
async function save(name,data,width,height){
 const path=dest+name+".webp";
 await sharp(data,{raw:{width,height,channels:4}}).webp({lossless:true}).toFile(path);
 const check=await sharp(path).ensureAlpha().raw().toBuffer();
 if(check.some((v,i)=>v!==data[i]&&(i%4===3||data[i-i%4+3])))throw Error("Lossy output "+path);
}
async function build(){
 const art=Buffer.alloc(1000*sheetHeight*4);
 const titles=[...src.matchAll(/\{"([^"]+)",/g)].map(m=>m[1]);
 if(titles[starts[1]-1]!=="Diamond ball cap")throw Error("Review first-find reward ID");
 const catalog=items.map(({x,y,w,h,offset},i)=>{
   if(w>200||h>tileHeight)throw Error("Tile overflow");
   let n=0;
   while(n<w*h){
     const count=runs[offset],alpha=runs[offset+3],pixel=alpha?[...rgb(runs.readUInt16LE(offset+1)),alpha]:[0,0,0,0];
     if(!count)throw Error("Invalid run");
     for(let j=0;j<count;j++,n++)art.set(pixel,4*(i%5*200+n%w+1000*(Math.floor(i/5)*tileHeight+Math.floor(n/w))));
     offset+=4;
   }
   if(n!==w*h||offset!==(items[i+1]?.offset??runs.length))throw Error("Bad item "+i);
   return {name:titles[i],x,y,w,h};
 });
 await save("closet",art,1000,sheetHeight);
 const names=JSON.parse(fs.readFileSync(dir+"model.ts","utf8").match(/export const names = (\[.*?\])/)[1]);
 const labels=[...titles.slice(0,total),"No hat","No glasses","No outfit","No toy","Save failed","Try again"].map(t=>"22 194 0 "+t);
 for(const name of names)labels.push("16 232 1 That's "+name+". And yes, "+name+" knows exactly how cute they are!","16 206 1 This one's for "+name+". Tap the bag on the shelf at home for them to enjoy!","16 290 0 Do you want to feed|"+name+"?");
 labels.push("16 110 0 Passport");
 const requests=["0 480 0 Continue","0 480 0 Start Game","0 480 1 Continue","0 480 1 Start Game",...labels];
 const buf=execFileSync(process.argv[3],[],{input:requests.join("\n")+"\n",maxBuffer:30e6});
 if(buf.length!==960*(1920+100*labels.length))throw Error("Unexpected frame length");
 const menu=Buffer.alloc(480*1920*4),type=Buffer.alloc(320*100*labels.length*4);
 for(let i=0;i<480*1920;i++)menu.set([...rgb(buf.readUInt16LE(i*2)),255],i*4);
 for(let i=0;i<labels.length;i++){
   let ink=0;
   for(let j=0;j<48000;j++){
     const alpha=rgb(buf.readUInt16LE(960*(1920+i*100)+2*j))[1];
     if(!alpha)continue;
     if(j%480>=320||j>=480*99)throw Error("Label overflow "+i);
     ink++;
     type.set([255,255,255,alpha],4*(320*(i*100+Math.floor(j/480))+j%480));
   }
   if(!ink)throw Error("Empty label "+i);
 }
 await save("menus",menu,480,1920);await save("type",type,320,labels.length*100);
 fs.writeFileSync(dir+"catalog.json",JSON.stringify({starts,tileHeight,sheetHeight,catalog,names,labels:labels.map(l=>l.split(" ").slice(3).join(" ").replace("|","\n"))},null,2)+"\n");
}
build();
