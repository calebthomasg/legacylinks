// Usage: node scripts/build-simulator-cats.cjs path/to/petopia-2.pack
// Keep the whole firmware canvas, including margins. No bounding-box resize.
const fs=require("node:fs"), sharp=require("sharp");
const pack=fs.readFileSync(process.argv[2]);
if(pack.toString("ascii",0,4)!=="PTPK")throw Error("Expected unpacked Petopia pack");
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
 console.log(key,x,y,width,height);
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
sharp({create:{width:1200,height:960,channels:4,background:"#0000"}}).composite(tiles).png({compressionLevel:9}).toFile("public/dinglehopper/pet-layers.png");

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
sharp({create:{width:1440,height:480,channels:3,background:"#000"}}).composite(rooms).png({compressionLevel:9}).toFile("public/dinglehopper/rooms.png");
