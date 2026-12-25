// Native sprite art, 240px cat coordinates. Append only: slot position = save ID.
const fs=require('fs'),sharp=require('sharp'),path=require('path')
const root=path.resolve(__dirname,'..'),dir=path.join(root,'artwork/wardrobe')
const [N,W,Y,O,R,D,B,L,G,F,T,H,P,M,A,K,S,Q]=
'102951 fff9e9 ffcc32 ef9215 ff5658 c62e45 126ec9 65d5ff 52b85d 146350 12b5aa 087e83 7445ba f693cb 93512a 50333a b3bcd5 d79a56'.split(' ').map(c=>'#'+c)
const c=(x,y,r,f)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`
const e=(x,y,w,h,f)=>`<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${f}"/>`
const b=(x,y,w,h,r,f)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}"/>`
const p=(d,f)=>`<path d="${d}" fill="${f}"/>`
const line=(d,f,w)=>`<path d="${d}" stroke="${f}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
const at=(x,y,s,a=0)=>`<g transform="translate(${x} ${y}) rotate(${a})">${s}</g>`
const star=(x,y,r,f)=>at(x,y,p(Array.from({length:10},(_,i)=>[Math.sin(i*Math.PI/5),-Math.cos(i*Math.PI/5)].map(t=>(t*r*(i%2?.48:1)).toFixed(1)).join(' ')).join(' ').replace(/^/,'M')+'Z',f))
const flower=(x,y,r,f)=>at(x,y,[0,72,144,216,288].map(a=>at(0,0,c(0,-r*.56,r*.5,f),a)).join('')+c(0,0,r*.36,Y))
const bow=(x,y,f,g,a=0)=>at(x,y,p('M0 0L-24 -16Q-35 -23 -35 -9V9Q-35 23 -24 16L0 3 24 16Q35 23 35 9V-9Q35 -23 24 -16Z',f)+c(0,0,10,g),a)
const items=[],add=(name,s)=>items.push({name,s})
const brim=f=>b(5,17,172,15,8,f)
const dome=f=>p('M35 24A56 56 0 0 1 147 24Z',f)
add('Park ranger',p('M34 21L49 -14Q53 -25 69 -22L90 -17 114 -23Q130 -25 133 -13L148 21Z',G)+b(38,6,106,16,5,F)+brim(F)+c(91,4,15,Y)+p('M91 -7L81 9H89V14H93V9H101Z',F))
add('Ball cap',c(91,-31,7,B)+dome(B)+p('M54 19Q58 -29 91 -32Q110 -24 110 19Z',L)+b(8,17,132,15,8,N)+star(84,-1,14,W))
add('Crown',p('M49 29L38 -19 68 0 91 -33 114 0 144 -19 133 29Z',Y)+b(48,19,86,12,6,O)+c(38,-20,7,Y)+c(91,-33,7,Y)+c(144,-20,7,Y)+p('M91 -8L100 4 91 15 82 4Z',R))
add('Pom beanie',c(91,-38,18,R)+dome(D)+[64,91,118].map(x=>line('M'+x+' 10Q'+x+' -11 91 -27',R,7)).join('')+b(29,7,124,24,10,R)+b(105,12,23,14,4,W))
add('Sun hat',dome(Y)+b(35,1,112,17,6,T)+e(91,21,88,12,Y)+line('M17 23Q91 13 166 23',O,3)+flower(128,8,14,W))
add('Wildflowers',line('M31 28Q88 -8 152 27',F,14)+[G,W,M,R,W,G].map((f,i)=>flower(32+i*24,5+Math.pow(i-2.5,2)*2.6,14,f)).join(''))
add('Headlamp',dome(Y)+b(35,4,112,14,4,N)+brim(O)+c(91,3,26,N)+c(91,3,19,Y)+c(91,3,14,W))
add('Stargazer',p('M34 24Q56 -57 129 -57L153 -29 117 -36 140 25Z',P)+star(91,-25,13,Y)+star(69,1,7,W)+star(113,2,9,Y)+b(33,10,112,13,4,N)+brim(P))
add('Ribbon',bow(126,8,R,D,18))
add('Pirate',p('M42 30L11 -8Q33 -3 52 -21Q91 -63 130 -21Q149 -3 171 -8L140 30Z',N)+line('M11 -8Q33 -3 52 -21Q91 -63 130 -21Q149 -3 171 -8',Y,7)+line('M74 -4H113M73 -4L65 -12M73 -4L65 4M82 -11V3M92 -11V3',W,4)+c(109,-4,10,W)+c(113,-6,2,N))
const pair=(s,f,arm=true)=>line((arm?'M34 57L50 59M126 59L142 57':'M84 57')+' M83 57H93',f,6)+at(65,57,s)+at(111,57,s)
const ring=(r,f,w)=>`<circle r="${r}" fill="none" stroke="${f}" stroke-width="${w}"/>`
add('Bookworm',pair(ring(21,N,6),N))
const heart='M0 22L-19 4C-33 -14 -13 -28 0 -14C13 -28 33 -14 19 4Z'
add('Heart shades',pair(p(heart,N)+line(heart,R,5),R))
add('Star shades',pair(star(0,0,28,Y)+star(0,0,16,B),O))
add('Snorkel',line('M126 68Q157 80 157 55V30',T,10)+b(151,23,12,14,3,Y)+line('M88 39H121Q139 39 139 55V62Q139 78 125 78H107L97 69Q88 61 79 69L69 78H51Q37 78 37 62V55Q37 39 55 39Z',H,9)+line('M50 53L57 46M62 53L69 46',L,4))
add('Aviators',pair(p('M-20 -14Q-26 23 -7 21Q19 19 20 -14Z',A)+line('M-20 -14Q-26 23 -7 21Q19 19 20 -14Z',Y,5)+line('M-13 -4L-8 -9',W,3),Y))
let wing=line('M-33 -19Q-5 -15 19 -4Q22 16 4 18Q-21 19 -33 -19Z',P,7)
add('Cat eye',at(65,57,wing)+`<g transform="translate(111 57) scale(-1 1)">${wing}</g>`+line('M83 54H93',P,6))
add('Lime frames',pair(line('M-20 -15H20V16H-20Z',G,7),F))
add('Monocle',line('M129 68Q149 73 146 103',O,4)+c(146,105,5,Y)+at(111,57,ring(21,Y,6))+line('M97 53L105 45',W,3))
add('Snow goggles',b(30,38,116,40,15,N)+b(38,43,100,30,12,B)+p('M49 73L71 43H84L62 73ZM70 73L92 43H98L76 73Z',L))
add('Pixel shades',p('M29 45H147V56H138V67H131V73H103V66H97V55H79V66H73V73H45V67H38V56H29Z',N)+[0,6,12].map(v=>b(45+v,50+v,6,6,0,W)+b(57+v,50+v,6,6,0,W)).join(''))
const wrap=(f,w=14,y=122)=>line('M30 '+y+'Q91 '+(y+16)+' 153 '+y,f,w)
const neck=f=>p('M26 119Q90 134 157 119L91 187Z',f)
add('Paw bandana',p('M145 127Q155 93 177 103L158 122 176 134Z',D)+neck(R)+wrap(R,10)+e(91,156,11,8,W)+c(79,145,4,W)+c(91,141,4,W)+c(103,145,4,W))
add('Bow tie',wrap(N,10)+bow(91,137,B,N))
add('Snow scarf',b(98,135,32,69,4,B)+[152,178].map(y=>b(98,y,32,10,0,L)).join('')+[101,111,121].map(x=>b(x,201,5,12,2,B)).join('')+wrap(B,26,129)+[38,66,94,122].map((x,i)=>b(x,116+(i==0?2:7),13,26,2,L)).join(''))
add('Bell collar',wrap(F,15)+c(91,151,19,Y)+b(70,148,42,5,2,O)+c(91,155,4,K)+b(89,155,4,13,2,K))
add('Trail compass',line('M27 120L91 155 156 120',A,7)+c(91,162,26,O)+c(91,162,22,Y)+c(91,162,18,W)+p('M102 148L96 166 85 158Z',R)+p('M80 176L96 166 85 158Z',N)+c(91,162,3,N))
add('Trail scout',line('M27 121L91 154 156 121',F,17)+p('M90 149L63 181 74 185 78 197 91 159 104 197 110 184 121 181Z',G)+b(77,140,28,21,5,Y))
add('Sailor',b(25,121,133,93,8,W)+[124,150,176,202].map(y=>b(25,y,133,12,2,N)).join('')+c(91,166,24,N)+line('M91 157V181M78 171Q91 189 104 171M83 163H99',W,4)+at(91,154,ring(5,W,3)))
const vest=(f,g)=>b(24,121,135,101,13,f)+p('M19 110Q59 110 91 144Q125 110 164 110Q161 145 91 153Q21 145 19 110',g)+line('M91 150V219',g,5)+[35,110].map(x=>b(x,165,38,39,8,g)+b(x,164,38,13,5,f)+c(x+19,174,3,W)).join('')
add('Raincoat',vest(Y,O)+c(91,164,5,W)+c(91,191,5,W))
add('Field vest',vest(T,H)+star(125,146,11,Y))
add('Flower lei',line('M27 122Q90 182 156 122',F,6)+[R,M,W,R,M,W,R].map((f,i)=>flower(26+i*22,154-3.5*(i-3)**2,14,f)).join(''))
// Grounded at y=233, ahead of the pet at the left edge of the bed.
add('Yarn ball',line('M-32 231Q-12 214 13 225L27 212',D,5)+c(29,201,32,R)+line('M10 179Q50 192 48 221M20 174Q58 189 55 212M10 222Q15 200 34 193M17 228Q28 206 40 202M1 211Q12 199 18 195',D,4))
add('Windup mouse',line('M52 208Q86 212 76 189',K,4)+[9,47].map(x=>c(x,226,7,N)).join('')+line('M29 194V171',O,5)+at(20,169,ring(8,Y,5))+at(38,169,ring(8,Y,5))+p('M-11 218Q18 165 55 198Q71 213 54 224H-6Z',S)+c(22,196,10,M)+c(9,209,4,N)+c(-9,218,5,R))
add('Feather wand',line('M62 230L5 128',N,7)+line('M4 128L-8 169',H,3)+at(-8,167,e(-9,18,9,28,Y),32)+at(-8,167,e(4,22,8,28,G),-10)+at(-8,167,e(12,15,8,23,T),-33)+c(-8,167,6,R))
add('Catnip fish',p('M54 205L83 185 80 227Z',H)+e(22,206,39,26,T)+line('M-2 198L8 208M8 198L-2 208',N,4)+line('M21 209H53M31 204V214M43 204V214',W,3)+p('M17 183L32 169 47 187Z',H))
add('Jingle ball',c(20,201,32,Y)+star(20,187,10,K)+line('M-10 200Q20 211 50 200',A,5)+c(20,215,5,K)+b(18,215,4,16,2,K))
add('Bendy snake',line('M81 220Q65 229 52 214T22 216T-1 199L-2 185',F,17)+line('M62 222L57 219M38 205L31 209M12 222L6 220M-1 198V192',Y,17)+e(-9,180,20,13,T)+c(-15,177,5,W)+c(-16,177,3,N)+line('M-27 185L-37 189',R,3))
add('Butterfly',e(17,225,34,8,H)+line('M17 221L9 215 25 209 9 203 25 197 17 190V164',N,4)+[-1,1].map(d=>at(17,164,e(d*17,-9,16,21,Y)+e(d*13,14,12,14,M)+c(d*18,-11,8,R)+c(d*13,14,6,P),d*24)).join('')+line('M17 181V150M8 141L17 152 26 141',N,5))
add('Hideaway',b(-20,170,91,63,4,Q)+p('M-20 170L2 155H92L71 170Z',Y)+p('M71 170L92 155V215L71 233Z',A)+b(14,170,19,15,0,O)+c(24,208,20,K)+c(24,208,15,N)+c(81,197,5,K))
add('Scratch post',b(-19,220,89,13,6,T)+b(4,144,35,76,6,Q)+Array.from({length:9},(_,i)=>b(4,148+8*i,35,5,2,Y)).join('')+line('M38 141Q67 143 64 182',A,3)+c(64,185,13,R)+b(-4,132,51,15,7,A))
add('Carrot plush',at(27,205,e(-42,-12,8,21,G)+e(-47,2,20,8,F)+e(-38,12,10,17,T)+p('M-19 -22Q-45 0 -19 22Q9 27 55 4Q61 0 55 -4Q9 -27 -19 -22',O)+line('M-10 -19V-9M5 17V7M19 -12V-6',A,4),18))
const groups=['Headwear','Eyewear','Neck and torso','Toys']
const table=[],data=[],index=[]
async function build(){
 for(const [i,item] of items.entries()){
  const category=groups[Math.floor(i/10)],id=i%10+1
  const folder=path.join(dir,category);fs.mkdirSync(folder,{recursive:true})
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="320" viewBox="-60 -80 300 320">${item.s}</svg>`
  const file=category+'/'+String(id).padStart(2,'0')+'-'+item.name.replaceAll(' ','-')+'.svg'
  fs.writeFileSync(path.join(dir,file),svg+'\n')
  let raw=await sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer()
  let l=300,r=0,t=320,b=0
  for(let j=0;j<96000;++j)if(raw[j*4+3]>60){l=Math.min(l,j%300);r=Math.max(r,j%300);t=Math.min(t,j/300|0);b=Math.max(b,j/300|0)}
  if(l<=0||t<=0||l>r||b>=319)throw Error(item.name)
  let offset=data.length
  // Each run is a count plus palette index, with zero reserved for transparent.
  let last=-1,n=0
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
    let k=4*(y*300+x),idx=0
    if(raw[k+3]>=100){
      const color=raw[k]<<16|raw[k+1]<<8|raw[k+2]
      let errors=[N,W,Y,O,R,D,B,L,G,F,T,H,P,M,A,K,S,Q].map(h=>{const v=parseInt(h.slice(1),16);return [0,8,16].reduce((a,j)=>a+(((color>>j)&255)-((v>>j)&255))**2,0)})
      idx=1+errors.indexOf(Math.min(...errors))
    }
    if(last!==idx||n===255){if(n)data.push(n,last);n=0;last=idx}
    n++
  }
  data.push(n,last)
  table.push(`  {"${item.name}",${l-60},${t-80},${r-l+1},${b-t+1},${offset}}`)
  index.push({category,id,name:item.name,file})
 }
 fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(index,null,2)+'\n')
 const colors=[N,W,Y,O,R,D,B,L,G,F,T,H,P,M,A,K,S,Q].map(h=>'0x'+h.slice(1))
 fs.writeFileSync(path.join(root,'firmware/TrailheadFirstBoot/WardrobeArt.h'),`// Generated by tools/wardrobe.cjs
#pragma once
namespace closet {
struct Item {const char *name; int16_t x,y; uint8_t w,h; uint32_t offset;};
static const Item catalog[]={
${table.join(',\n')}
};
static const uint32_t inks[]={0,${colors}};
static const uint8_t runs[]={
${data.join(',').replace(/(.{90,100},)/g,'$1\n')}
};
}
`)
 console.log(items.length,data.length)
}
build()
