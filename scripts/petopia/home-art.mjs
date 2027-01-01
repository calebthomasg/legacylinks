import fs from "node:fs";
import sharp from "sharp";
import {fileURLToPath} from "node:url";
const root=fileURLToPath(new URL("./home/",import.meta.url));
const groups=[["Sand","Blush","Peach","Slate","Rose"],["Green","Yellow","Blue","Purple","Orange"]];
// Match the shared cushion anchor, keeping the original aspect ratio and SVG intact.
async function layer(name,bed,layout){
 const wide=layout!==0;
 const source=fs.readFileSync(root+name+(wide?"-Wide":"")+".svg","utf8");
 const offset=wide&&bed?Number(source.match(/x="([.0-9]+)" y="178.24"/)[1])-106.98:0;
 const view=layout===0?[0,0,201.39,201.39]:layout===1?
   [offset+156.9-261/6.4,178.24-374/6.4,75,75]:[offset,0,358.22,201.39];
 const width=layout===2?854:480;
 const svg=source.replace(/viewBox="[^"]+"/,'width="'+width+'" height="480" viewBox="'+view.join(" ")+'"');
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
export async function homeArt(dir){
 let header="";
 for(const layout of [0,1,2]){
   for(const [kind,names] of groups.entries()){
     const ids=[],colors=[];
     for(const name of names){
       const data=await layer(name,kind,layout);
       const x=layout===0?205:layout===1?261:374;
       const index=((kind?(layout===1?380:429):100)*(layout===2?854:480)+x)*4;
       if(data[index+3]<250)throw Error("Layer anchor mismatch: "+name);
       colors.push("0x"+data.subarray(index,index+3).toString("hex"));
       if(layout===2)continue; // Verify wide sources now, omit widescreen pixels from the device.
       ids.push(name+layout);
       header+="static constexpr uint16_t "+name+layout+"[]={"+encode(data)+"};\n";
     }
     if(new Set(colors).size!==5)throw Error("Expected five distinct colors "+colors);
     if(layout===2)continue;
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
