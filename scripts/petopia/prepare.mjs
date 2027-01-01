// The device-only SD interface and artwork test menu surround these production definitions.
import fs from "node:fs";
export function prepare(dir){
 const first=dir+"/PetopiaFirstVisit.h";
 const source=fs.readFileSync(first,"utf8");
 const anchor="  addBack();\n}\n\nstatic void continueGame()";
 if(!source.includes(anchor))throw Error("Room navigation changed");
 fs.writeFileSync(first,source.replace(anchor,"  passport::roomButton();\n"+anchor));
 const header=fs.readFileSync(dir+"/Petopia.h","utf8");
 const take=(from,to)=>{
   const a=header.indexOf(from),b=header.indexOf(to,a+1);
   if(a<0||b<0)throw Error("Petopia.h adapter boundary changed");
   return header.slice(a,b);
 };
 fs.writeFileSync(dir+"/layers.inc",[
   take("constexpr int canvas","static unsigned"),
   take("struct Layer {","static Layer layers"),
   take("static void releaseLayers","template<size_t N>")
 ].join("\n"));
}
