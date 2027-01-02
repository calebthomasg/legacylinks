// Web-only engine for Petopia Desktop and the simulator. No Arduino build or OTA tools.
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";

import {smoke} from "./smoke.mjs";
import {homeArt} from "./home-art.mjs";
import {passportArt} from "./passport-art.mjs";

import {prepare} from "./prepare.mjs";


const pin=JSON.parse(fs.readFileSync("app/admin/dinglehopper/simulator/firmware/baseline.json"));

const out="public/dinglehopper/core";
fs.mkdirSync(out,{recursive:true});
const hash=data=>createHash("sha256").update(data).digest("hex");
// Only rebuild when the pinned sources, artwork, adapter or build environment change.
const key=createHash("sha256").update(JSON.stringify(pin)).update(process.version).update(fs.readFileSync("package-lock.json"));
for(const file of fs.readdirSync("scripts/petopia",{recursive:true}).sort()){
 const path="scripts/petopia/"+file;
 if(fs.statSync(path).isFile())key.update(file).update(fs.readFileSync(path));
}
const cache=".next/cache/petopia/"+key.digest("hex");
const outputs=["worker.mjs","runtime.mjs","source.json","art.gz","panel.wasm"];
if(process.env.VERCEL && outputs.every(file=>fs.existsSync(cache+"/"+file))){
 const meta=JSON.parse(fs.readFileSync(cache+"/source.json"));
 if(meta.sha===pin.sha && hash(fs.readFileSync(cache+"/panel.wasm"))===meta.wasm && hash(fs.readFileSync(cache+"/art.gz"))===pin.pack){
   smoke(new WebAssembly.Module(fs.readFileSync(cache+"/panel.wasm")),gunzipSync(fs.readFileSync(cache+"/art.gz")));
   for(const file of outputs)fs.copyFileSync(cache+"/"+file,out+"/"+file);
   console.log("Verified cached Petopia engine");
   process.exit(0);
 }
}
const tmp=fs.mkdtempSync("/tmp/petopia-wasm-");
async function fetchFile(url){
 for(let attempt=1;attempt<=3;attempt++)try{
 const res=await fetch(url,{headers:{"User-Agent":"LegacyLink-preview"},signal:AbortSignal.timeout(90000)});
 if(!res.ok)throw Error(url+" "+res.status);
 return Buffer.from(await res.arrayBuffer());
 }catch(error){if(attempt===3)throw error;await new Promise(resolve=>setTimeout(resolve,attempt*1000));}
}
async function unpack(url,name,digest){
 const path=tmp+"/"+name;
 fs.mkdirSync(path);
 const tar=await fetchFile(url);
 const actual=hash(tar);
 if(digest&&digest!=="sha256:"+actual)throw Error("Unexpected "+name+" archive");
 console.log("Petopia dependency",name,actual);
 fs.writeFileSync(path+".tar.gz",tar);
 execFileSync("tar",["xzf",path+".tar.gz","--strip-components=1","-C",path]);
}
async function sdk(){
 if(process.env.WASI_SDK_PATH)return process.env.WASI_SDK_PATH;
 if(process.platform!=="linux"||process.arch!=="x64")throw Error("Set WASI_SDK_PATH to a local WASI SDK 27 installation to build the simulator.");
 await unpack("https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-27/wasi-sdk-27.0-x86_64-linux.tar.gz","sdk","sha256:b7d4d944c88503e4f21d84af07ac293e3440b1b6210bfd7fe78e0afd92c23bc2");
 return tmp+"/sdk";
}
const files=["Petopia.h","PetopiaAdoption.h","PetopiaFirstVisit.h","PetopiaPack.h","PetopiaTouch.h","PetopiaRoom.h","Wardrobe.h","WardrobeUI.h","WardrobeArt.h","IntroBoards.h","nav_text.c"];
async function source(file){
 const path=files.includes(file)?"firmware/TrailheadFirstBoot/"+file:file;
 const data=await fetchFile("https://raw.githubusercontent.com/calebthomasg/legacylinks/"+pin.sha+"/device/trailhead/"+path);
 if(file.startsWith("artwork/")){
   if(hash(data)!==pin.pack)throw Error("Pack revision mismatch");
   fs.writeFileSync(tmp+"/petopia.pack",gunzipSync(data));
   fs.writeFileSync(out+"/art.gz",data);
 }else fs.writeFileSync(tmp+"/"+file,data);
}
console.log("Petopia source",pin.sha);
const [tool]=await Promise.all([sdk(),unpack("https://codeload.github.com/lvgl/lvgl/tar.gz/06e229cc7679c01119ca5d905a1f9dad96f475f0","lvgl","sha256:e20178d21fffe080fa6a46bee76598fe2ed1658716aa4d96b7c6c04376028321"),...files.concat(["lv_conf.h","artwork/petopia-2.pack.gz"]).map(source)]);
prepare(tmp);
const vectors={};
await Promise.all([passportArt(tmp,vectors),homeArt(tmp,vectors)]);

const panel=process.cwd()+"/scripts/petopia/panel.cpp";
const target=process.cwd()+"/"+out+"/panel.wasm";
const flags=["-Oz","-I.","-Ilvgl","-DLV_CONF_INCLUDE_SIMPLE","-ffunction-sections","-fdata-sections"];
const run=(cmd,args)=>execFileSync(tool+"/bin/"+cmd,args,{cwd:tmp,stdio:"inherit"});



const sources=fs.readdirSync(tmp+"/lvgl/src",{recursive:true}).filter(f=>f.endsWith(".c")).map(f=>"lvgl/src/"+f);
run("clang",flags.concat(["-c","nav_text.c",...sources]));
const exports=["sceneState","desktopMode","frameWidth","homeBuffer","passportBuffer","passportPage","passportMove","passportUpdate","packBuffer","recordBuffer","lookBuffer","boot","pointerEvent","failSaves","status","tick"];
run("clang++",flags.concat(["-std=c++17","-fno-exceptions","-fno-rtti","-mexec-model=reactor","-Wl,--strip-all","-Wl,-z,stack-size=524288","-Wl,--initial-memory=33554432","-Wl,--max-memory=33554432",...exports.map(n=>"-Wl,--export="+n),panel,...fs.readdirSync(tmp).filter(f=>f.endsWith(".o")),"-o",target]));
const module=new WebAssembly.Module(fs.readFileSync(target));
smoke(module,fs.readFileSync(tmp+"/petopia.pack"));
for(const f of ["runtime.mjs","worker.mjs"])fs.copyFileSync("scripts/petopia/"+f,out+"/"+f);
fs.writeFileSync(out+"/source.json",JSON.stringify({version:pin.version,sha:pin.sha,wasm:hash(fs.readFileSync(target)),pack:pin.pack}));
if(process.env.VERCEL){fs.mkdirSync(cache,{recursive:true});for(const file of outputs)fs.copyFileSync(out+"/"+file,cache+"/"+file)}
fs.rmSync(tmp,{recursive:true,force:true});
