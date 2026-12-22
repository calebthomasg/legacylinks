const fs=require('fs'),crypto=require('crypto'),sharp=require(process.env.SHARP_PATH||'sharp')
const [source,root,door]=process.argv.slice(2)
const b=fs.readFileSync(source), items=new Map()
if(crypto.createHash('sha256').update(b).digest('hex')!=='15718b0f4fb16261e53db8a85ec2724e6aadf9a8f55f0f766de64d9f3c773860')throw Error("Expected release 1")
for(let i=12;i<12+b.readUInt32LE(8)*48;i+=48){
 const start=b.readUInt32LE(i+40)
 items.set(b.toString('utf8',i,i+40).split('\0')[0],b.subarray(start,start+b.readUInt32LE(i+44)))
}
const shop=root+'/Pet Shop/'
async function encode(key,path,w=480,h=w,layer=false){
 const data=await sharp(path,{density:144}).resize(w,h,{fit:'fill'}).ensureAlpha().raw().toBuffer()
 const out=Buffer.alloc(w*h*(layer?3:2)+(layer?12:0))
 if(layer){out.write('PET1'); out.writeUInt16LE(w,8);out.writeUInt16LE(h,10)}
 for(let i=0,j=layer?12:0;i<data.length;i+=4){
   out.writeUInt16LE((data[i]>>3)<<11|(data[i+1]>>2)<<5|(data[i+2]>>3),j);j+=2
   if(layer)out[j++]=data[i+3]
 }
 items.set(key+(layer?'.pet':'.rgb565'),out)
}
async function main(){
 for(const [name,path] of Object.entries({busy:'Pet-Pick-Busy',minnie:'minnie-zoomed-1',awe:'Minnie_Stunned'}))await encode(name,shop+path+'.png')
 for(const [i,coat] of ['Sky','Sunshine','Midnight','Orange-Cream'].entries()){
   await encode('gift'+i,shop+'Pet-Shop-Food-'+coat+'.png')
   await encode('bag'+i,shop+'Food/'+['blue','yellow','coral','green'][i]+'-food.svg',70,66,true)
 }
 await encode('love',shop+'heart.png',176,160,true)
 await encode('zoom',root+'/Petopia Home/petopia_animals_Petopia-Home-Zoomed-Empty.png')
 await encode('door',door)
 const header=Buffer.alloc(12+items.size*48);header.write('PTPK');header.writeUInt32LE(1,4);header.writeUInt32LE(items.size,8)
 let offset=header.length,i=12
 for(const [name,d] of items){header.write(name,i);header.writeUInt32LE(offset,i+40);header.writeUInt32LE(d.length,i+44);offset+=d.length;i+=48}
 if(items.size>64||offset>8388608)throw Error('pack exceeds firmware limit')
 const pack=Buffer.concat([header,...items.values()])
 fs.writeFileSync('petopia-2.pack',pack)
 console.log(items.size,pack.length,crypto.createHash('sha256').update(pack).digest('hex'))
}
main()
