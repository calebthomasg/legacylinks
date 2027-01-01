const sharp=require('sharp'),fs=require('fs');
const svg=fs.readFileSync('valley.svg','utf8');
const text=(y,s,px)=>'<text x="240" y="'+y+'" font-family="Georgia, serif" font-weight="bold" font-size="'+px+'" letter-spacing="-1.6" fill="white" text-anchor="middle">'+s+'</text>';
const welcome=text(140,'Hello,',49)+text(188,'Trailblazer!',49);
const done=text(141,'You’re ready!',46)+'<text x="240" y="183" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="white" text-anchor="middle">Time to explore.</text>';
async function frame(sun,title){
 let src=svg.replace('class="sun"','transform="translate(0 '+sun+')"').replace('</svg>',title+'</svg>');
 let image=sharp(Buffer.from(src),{density:144}).resize(480,480).removeAlpha();
 let bytes=await image.clone().raw().toBuffer();
 let result=new Uint16Array(480*480);
 for(let i=0;i<result.length;i++)result[i]=((bytes[i*3]>>3)<<11)|((bytes[i*3+1]>>2)<<5)|(bytes[i*3+2]>>3);
 return result
}
let out='// Generated from the approved Valley SVG. RGB565 delta spans.\n';
function spans(name,a,prev){
 let ops=[];
 for(let i=0;i<a.length;){
  if(prev&&prev[i]===a[i]){i++;continue}
  let n=1;while(n<255&&a[i+n]===a[i])n++;
  ops.push((i<<8)|n,a[i]);i+=n;
 }
 out+='static const uint32_t '+name+'[]={\n';
 for(let i=0;i<ops.length;i+=20)out+=ops.slice(i,i+20).join(',')+',\n';
 out+='0};\n';
 console.log(name,ops.length*4);
}
(async()=>{
 let back=await frame(110,''),prev=back;
 spans('background',back);
 spans('greeting',await frame(110,welcome),back);
 spans('success',await frame(110,done),back);
 let list=[];
 for(let i=1;i<=25;i++){
  let h=Math.round(110*Math.pow(1-i/25,3.7));let a=await frame(h,'');
  spans('rise'+i,a,prev);list.push('rise'+i);prev=a;
 }
 out+='static const uint32_t*const animation[]={'+list.join(',')+'};\n';
 fs.writeFileSync('Valley.inc',out);
})();
