import fs from "node:fs";

// Use the same commit as the engine, and reject changes in item order.
export async function desktopArt(tmp,out,vectors,read){
 const catalog=JSON.parse(await read("catalog.json"));
 const header=fs.readFileSync(tmp+"/WardrobeArt.h","utf8");
 const slots=[...header.matchAll(/\{"([^"]+)",(-?\d+),(-?\d+),(\d+),(\d+),\d+\}/g)];
 const names=key=>fs.readFileSync(tmp+"/layers.inc","utf8").split(key+"[] = {")[1].split("}")[0].split('"').filter((_,i)=>i%2);
 const [coats,patterns,noses,eyes]=["coats","patterns","noses","eyes"].map(names);
 const cats=JSON.parse(fs.readFileSync("scripts/petopia/pet-vectors.json","utf8"));
 const coat=cats.Sky.match(/<path class="cls-2" d="([^"]+)"/)[1];
 const ears=cats.Sky.match(/<path class="cls-2" d="([^"]+)"/g)[1].split('d="')[1].slice(0,-1);
 const fills=coats.map(k=>cats[k].match(/\.cls-2\s*\{\s*fill:\s*(#[\da-f]+)/i)[1]);
 const gear=[];
 if(catalog.length!==Number(header.match(/starts\[\]=\{([^}]+)\}/)[1].split(",").pop()))throw Error("Wardrobe size changed");
 for(let start=0;start<catalog.length;start+=6){
   await Promise.all(catalog.slice(start,start+6).map(async(item,j)=>{
     const i=start+j;
     if(slots[i][1]!==item.name||item.file.includes(".."))throw Error("Wardrobe order changed");
     const svg=String(await read(item.file));
     if(!svg.includes('viewBox="-60 -80 300 320"'))throw Error(item.file);
     gear[i]={id:item.id,name:item.name,bounds:slots[i].slice(2).map(Number)};
     vectors["gear"+i]=svg;
   }));
 }
 const {walls,beds,...sources}=vectors;
 const images={};
 for(const [key,source] of Object.entries({...sources,...cats})){
   if(!source.includes("<svg")||/<script|<foreignObject|<image\b|\sonload=/i.test(source))throw Error("Unexpected SVG "+key);
   images[key]="data:image/svg+xml;base64,"+Buffer.from(source).toString("base64");
 }
 fs.writeFileSync(out+"/vectors.json",JSON.stringify({images,gear,walls,beds,coat:curves(coat),ears,fills,coats,patterns,noses,eyes}));
}

// Absolute control points allow the firmware's tail bend to move the original curves.
function curves(d){
 const tokens=d.match(/[a-z]|-?(?:\d*\.)?\d+/gi),path=[];
 let x=0,y=0,cmd;
 while(tokens.length){
   if(isNaN(+tokens[0]))cmd=tokens.shift();
   const n={M:2,c:6,C:6,H:1,V:1,v:1,Z:0}[cmd];
   if(n===undefined||tokens.length<n)throw Error("Unsupported coat curve");
   let pts=tokens.splice(0,n).map(Number);
   if(cmd==="c")pts=pts.map((a,i)=>a+(i%2?y:x));
   if(cmd==="H")pts.push(y);
   if(cmd==="V"||cmd==="v")pts=[x,pts[0]+(cmd==="v"?y:0)];
   if(n){x=pts.at(-2);y=pts.at(-1)}
   path.push([n===6?"C":n===1?"L":cmd,pts]);
 }
 return path;
}
