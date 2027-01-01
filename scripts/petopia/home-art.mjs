import fs from "node:fs";
import sharp from "sharp";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("./home/",import.meta.url));
const groups=[["Sand","Blush","Peach","Slate","Rose"],["Green","Yellow","Blue","Purple","Orange"]];
// Match the shared cushion anchor, keeping the original aspect ratio and SVG intact.
async function layer(name,bed,layout,vectors){
 const wide=layout!==0;
 const source=fs.readFileSync(root+name+(wide?"-Wide":"")+".svg","utf8");
 const offset=wide&&bed?Number(source.match(/x="([.0-9]+)" y="178.24"/)[1])-106.98:0;
 const view=layout===3?[offset+156.9-427/6.4,178.24-374/6.4,854/6.4,75]:layout===0?[0,0,201.39,201.39]:layout===1?
   [offset+156.9-261/6.4,178.24-374/6.4,75,75]:[offset,0,358.22,201.39];
 const width=layout>=2?854:480;
 const svg=source.replace(/viewBox="[^"]+"/,'width="'+width+'" height="480" viewBox="'+view.join(" ")+'"');
 if(layout>=2)vectors[name+layout]=svg;
 const data=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
 if(data.length!==width*480*4)throw Error(name);
 return data;
}
function encode(data){
 const runs=[];
 for(let i=0;i<data.length;i+=4){
   const color=(data[i]>>3)<<11|(data[i+1]>>2)<<5|(data[i+2]>>3);
   const alpha=data[i+3],end=runs.length;
   if(end&&runs[end-1]===alpha&&runs[end-2]===color&&runs[end-3]<65535)runs[end-3]++;
   else runs.push(1,color,alpha);
 }
 return runs.join(",");
}
export async function homeArt(dir,vectors={}){
 // Each symbol fits the same 56px cream disc as the wardrobe tabs.
 const symbols=[
   '<rect x="4" y="4" width="14" height="14" rx="4" fill="#ff796f"/><rect x="22" y="4" width="14" height="14" rx="4" fill="#43c5b6"/><rect x="4" y="22" width="14" height="14" rx="4" fill="#ffbe30"/><rect x="22" y="22" width="14" height="14" rx="4" fill="#123263"/>',
   '<path d="M29 12h6v9l-16 4v5" fill="none" stroke="#102951" stroke-width="3" stroke-linejoin="round"/><rect x="3" y="5" width="27" height="14" rx="4" fill="#ff786e"/><path d="M7 14v6a2 2 0 0 0 4 0v-6" fill="#ff786e"/><rect x="7" y="8" width="14" height="2.5" rx="1" fill="#ffd6b1"/><rect x="15" y="25" width="8" height="13" rx="3" fill="#199e99"/>',
   '<rect x="6" y="2" width="28" height="36" rx="4" fill="#102951"/><path d="M10 3v34" stroke="#406697" stroke-width="2"/><g stroke="#ffcf4d" stroke-width="1.8" fill="none"><circle cx="21" cy="17" r="9"/><ellipse cx="21" cy="17" rx="4" ry="9"/><path d="M12 17h18M15 31h12" stroke-linecap="round"/></g>',
   '<path d="M16 7a4 4 0 1 1 4 4v3L6 21h28l-14-7" fill="none" stroke="#102951" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M13 13Q20 21 27 13l7 3 5 9-8 4-2-4v12H11V25l-2 4-8-4 5-9Z" fill="#fa665f"/><path d="M14 14q6 9 12 0" fill="none" stroke="#ffcf4d" stroke-width="2.5"/><path d="M21 22h6v4l-3 2-3-2Z" fill="#fff9e9"/>',
   '<path d="M4 8v24m32-12v12M4 28h32" stroke="#102951" stroke-width="4" stroke-linecap="round"/><rect x="6" y="13" width="12" height="9" rx="4" fill="#ff867d"/><path d="M16 13h13q6 0 6 6v5H16Z" fill="#1bb7a9"/><rect x="6" y="21" width="28" height="5" rx="2" fill="#74e9dc"/><path d="M18 13v8" stroke="#ffcb45" stroke-width="3"/>'
 ];
 let header="static constexpr uint16_t menuPixels[5][1600]={";
 for(const symbol of symbols){
   const svg='<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40">'+symbol+'</svg>';
   vectors["menu"+symbols.indexOf(symbol)]=svg;
   const rgb=await sharp(Buffer.from(svg)).flatten({background:"#fff9e9"}).raw().toBuffer();
   if(rgb.length!==4800)throw Error("Invalid home icon");
   const pixels=[];
   for(let i=0;i<rgb.length;i+=3)pixels.push((rgb[i]>>3)<<11|(rgb[i+1]>>2)<<5|(rgb[i+2]>>3));
   header+="{"+pixels.join(",")+"},";
 }
 header+="};\n";
 for(const layout of [0,1,2,3]){
   for(const [kind,names] of groups.entries()){
     const ids=[],colors=[];
     for(const name of names){
       const data=await layer(name,kind,layout,vectors);
       const x=layout===0?205:layout===1?261:layout===2?374:427;
       const index=((kind?(layout%2?380:429):100)*(layout>=2?854:480)+x)*4;
       if(data[index+3]<250)throw Error("Layer anchor mismatch: "+name);
       colors.push("0x"+data.subarray(index,index+3).toString("hex"));

       ids.push(name+layout);
       header+="static constexpr uint16_t "+name+layout+"[]={"+encode(data)+"};\n";
     }
     if(new Set(colors).size!==5)throw Error("Expected five distinct colors "+colors);

     if(!layout)vectors[kind?"beds":"walls"]=colors.map(v=>v.replace("0x","#"));
     const key=kind?"beds":"walls";
     header+="static const uint16_t *const "+key+layout+"[]={"+ids.join(",")+"};\n";
     if(!layout){
       header+="static const char *const "+key+"Names[]={"+names.map(n=>JSON.stringify(n)).join(",")+"};\n";
       header+="static constexpr uint32_t "+key+"Colors[]={"+colors.join(",")+"};\n";
     }
   }
 }
 fs.writeFileSync(dir+"/home-art.inc",header);
}
