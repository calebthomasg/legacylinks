// Usage: node scripts/build-simulator-cats.cjs path/to/petopia-2.pack path/to/IntroBoards.h
// Keep the whole firmware canvas, including margins. No bounding-box resize.
const fs=require("node:fs");
async function main(){
 const {scenes}=await import("../app/admin/dinglehopper/simulator/firmware/decode.mjs");
 const files=await scenes(fs.readFileSync(process.argv[2]),fs.readFileSync(process.argv[3],"utf8"));
 for(const [name,data] of Object.entries(files))fs.writeFileSync("public/dinglehopper/"+name,data);
}
main();
