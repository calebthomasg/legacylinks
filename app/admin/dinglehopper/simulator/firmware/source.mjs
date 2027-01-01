import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import sharp from "sharp";
import {scenes,wardrobe} from "./decode.mjs";
import {titles} from "./titles.mjs";

const repo="calebthomasg/legacylinks";
const raw="https://raw.githubusercontent.com/"+repo+"/";
const root="device/trailhead/firmware/TrailheadFirstBoot/";
const version=/^\d+\.\d+\.\d+$/;
export function compare(a,b){
 const x=a.split(".").map(Number),y=b.split(".").map(Number);
 return x[0]-y[0]||x[1]-y[1]||x[2]-y[2];
}
export function select(refs,base){
 const matches=[];
 for(const {ref,object} of refs){
   const branch=ref.replace(/^refs\/heads\//,"");
   const m=branch.match(/^trailhead\/(?!(?:stage|verify|test)-)[\w.-]+-(\d+\.\d+\.\d+)$/);
   if(m&&compare(m[1],base.version)>=0&&/^[a-f0-9]{40}$/.test(object.sha))
     matches.push({branch,version:m[1],sha:object.sha});
 }
 matches.sort((a,b)=>compare(b.version,a.version));
 if(!matches.length||matches.some(s=>s.version===matches[0].version&&s.sha!==matches[0].sha))throw Error("No unique source");
 return matches[0];
}
async function read(url,max){
 const response=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(12000),headers:{"User-Agent":"LegacyLink-simulator"}});
 if(!response.ok)throw Error("HTTP "+response.status);
 const data=Buffer.from(await response.arrayBuffer());
 if(!data.length||data.length>max)throw Error("Source size");
 return data;
}
export async function discover(base){
 const refs=await read("https://api.github.com/repos/"+repo+"/git/matching-refs/heads/trailhead/",1500000);
 return select(JSON.parse(refs.toString()),base);
}
export async function channel(){
 const doc=JSON.parse((await read(raw+"main/public/firmware/trailhead/test.json",16000)).toString());
 if(doc.channel!=="test"||!version.test(doc.release.version))throw Error("Unexpected release");
 return doc.release.version;
}
export async function download(source){
 const at=raw+source.sha+"/";
 const [config,pack,boards,closet,font]=await Promise.all([
   read(at+root+"CloudUpdate.h",200000),
   read(at+"device/trailhead/artwork/petopia-2.pack.gz",4000000),
   read(at+root+"IntroBoards.h",8000000),
   read(at+root+"WardrobeArt.h",5000000),
   read(at+root+"nav_text.c",500000)
 ]);
 if(config.toString().match(/^#define\s+TRAILHEAD_VERSION\s+"([^"]+)"/m)?.[1]!==source.version)throw Error("Source version mismatch");
 return {pack,boards,closet,font};
}
export async function assemble(files,base,previous){
 const changed=key=>createHash("sha256").update(files[key]).digest("hex")!==base[key];
 const images={},data={images};
 // Decode as data only. Never compile or run code fetched from a firmware branch.
 if(changed("pack")||changed("boards")){
   Object.assign(images,await scenes(gunzipSync(files.pack,{maxOutputLength:32000000}),files.boards.toString()));
 }
 if(changed("closet")||changed("font")){
   const {art,...layout}=wardrobe(files.closet.toString(),previous.starts[1]);
   // Slot numbers are stored in existing saves. Refuse incompatible reordering.
   for(let i=0;i<4;i++){
     const old=previous.catalog.slice(previous.starts[i],previous.starts[i+1]);
     const next=layout.catalog.slice(layout.starts[i],layout.starts[i+1]);
     if(old.some((a,j)=>next[j]?.name!==a.name))throw Error("Wardrobe migration required");
   }
   data.layout=layout;
   images["closet.webp"]=await sharp(art,{raw:{width:1000,height:layout.sheetHeight,channels:4}}).webp({lossless:true}).toBuffer();
   const names=layout.catalog.slice(0,layout.starts[4]).map(a=>a.name);
   images["titles.png"]=await titles(files.font.toString(),names);
 }
 let size=0;
 for(const [key,buf] of Object.entries(images)){
   size+=buf.length;
   if(size>3000000)throw Error("Artwork bundle too large");
   images[key]="data:image/"+key.split(".")[1]+";base64,"+buf.toString("base64");
 }
 return data;
}
