// node --test scripts/test-simulator-sync.mjs
// Set TRAILHEAD_DIR to a 0.1.50 device/trailhead checkout to also run the full asset regression.
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import sharp from "sharp";
import {select,assemble} from "../app/admin/dinglehopper/simulator/firmware/source.mjs";
const dir=new URL("../app/admin/dinglehopper/simulator/",import.meta.url);
const json=file=>JSON.parse(fs.readFileSync(new URL(file,dir),"utf8"));
const baseline=json("firmware/baseline.json"),catalog=json("catalog.json");
const ref=(name,id="a")=>({ref:"refs/heads/trailhead/"+name,object:{sha:id.repeat(40)}});
test("select highest firmware source by version, excluding deployment and unrelated branches",()=>{
 const result=select([ref("feature-0.1.99"),ref("build-next-0.1.100"),ref("stage-update-1.0.0"),ref("verify-release-1.0.0")],baseline);
 assert.equal(result.version,"0.1.100");
 assert.throws(()=>select([ref("old-0.1.49")],baseline));
 assert.throws(()=>select([ref("a-0.1.52"),ref("b-0.1.52","b")],baseline));
});
const root=process.env.TRAILHEAD_DIR;
test("round-trip firmware assets, simulate a new hat, reject a partial update",{skip:!root},async()=>{
 const get=f=>fs.readFileSync(root+"/firmware/TrailheadFirstBoot/"+f);
 const files={closet:get("WardrobeArt.h"),boards:get("IntroBoards.h"),font:get("nav_text.c"),pack:fs.readFileSync(root+"/artwork/petopia-2.pack.gz")};
 assert.deepEqual(await assemble(files,baseline,catalog),{images:{}});
 const all=await assemble(files,{},catalog);
 assert.deepEqual(all.layout.catalog,catalog.catalog);
 assert.equal(Object.keys(all.images).length,11);
 for(const [name,uri] of Object.entries(all.images)){
   const image=sharp(Buffer.from(uri.split(",")[1],"base64"));
   if(name==="titles.png"){assert.equal((await image.metadata()).height,80*48);continue}
   const expected=sharp(new URL("../public/dinglehopper/"+name,import.meta.url).pathname);
   assert.ok((await image.raw().toBuffer()).equals(await expected.raw().toBuffer()),name);
 }
 const [head,body]=files.closet.toString().split("runs[]={");
 const start=head.match(/"Diamond ball cap"[^\n]+,(\d+)\}/)[1];
 const header=head.replace("0,14,25,36,48","0,15,26,37,49")
   .replace(/,(\d+)\}/g,(match,n)=>Number(n)>=Number(start)?","+(Number(n)+4)+"}":match)
   .replace('{"Diamond ball cap"','{"Fixture",0,0,1,1,'+start+'},\n  {"Diamond ball cap"');
 const runs=body.match(/\d+/g);
 runs.splice(Number(start),0,"1","255","255","255");
 const closet=Buffer.from(header+"runs[]={"+runs.join(",")+"\n};\n}");
 const revised=await assemble({...files,closet},baseline,catalog);
 assert.equal(revised.layout.starts[4],49);
 assert.equal(revised.layout.catalog[13].name,"Diamond ball cap");
 assert.equal(revised.layout.catalog[14].name,"Fixture");
 assert.deepEqual(Object.keys(revised.images),["closet.webp","titles.png"]);
 await assert.rejects(assemble({...files,closet:closet.subarray(0,-500)},baseline,catalog));
 await assert.rejects(assemble({...files,pack:Buffer.alloc(10)},baseline,catalog));
 await assert.rejects(assemble({...files,closet:Buffer.from(closet.toString().replace("Park ranger","Other"))},baseline,catalog));
});
