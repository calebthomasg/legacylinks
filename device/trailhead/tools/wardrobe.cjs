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
const items=[],add=(name,s)=>items.push({name,s})
const [pine,leaf,grass,gold,lemon,red,berry,rose,ocean,sky,ink,foam,sun,clay,violet,lilac,aqua,mint,plum]=
'135337 248331 52ad46 f9b919 ffda2e ff4244 c92331 ff7776 007ecf 45c6fa 0b1c49 fffdf4 ffdf89 d89842 55369f 8654cd 00b49d 5ed9b8 342051'.split(' ').map(h=>'#'+h)
const tilt=(x,y,a,s)=>at(x,y,at(-x,-y,s),a)
const mirror=(x,s)=>`<g transform="translate(${2*x} 0) scale(-1 1)">${s}</g>`
const hatband=(f,y=14)=>p(`M36 ${y} Q91 ${y-10} 146 ${y}V${y+12}H36Z`,f)
const brim=(f,g,w=86)=>e(91,22,w,12,g)+e(91,19,w,11,f)
const stitched=(x,y,f)=>line(`M${x} ${y}l6 5 6-5`,f,2)
const cap=p('M36 19Q36 -29 89 -33Q139 -33 146 20Z',ocean)
const ranger=p('M34 17L47 -19Q50 -29 66 -26Q89 -20 105 -25Q132 -32 135 -17L147 18Z',leaf)
add('Park ranger',ranger+p('M50 -15Q54 -23 65 -22L86 -19 70 -15 58 0 46 2Z',grass)+p('M124 -24Q134 -24 136 -15L146 17 124 15Z',pine)+hatband(ink,6)+brim(leaf,pine,89)+c(91,0,16,lemon)+p('M91 -11L84 -1H87L81 7H89V12H93V7H101L95 -1H98Z',pine))
add('Ball cap',c(88,-33,6,ocean)+cap+p('M36 16Q41 -25 88 -33Q65 -25 66 10Z',sky)+p('M88 -33Q120 -27 118 14L67 8Q67 -27 88 -33', '#13a8ef')+p('M24 18Q62 0 126 15Q143 19 145 26Q145 35 133 31Q92 22 35 32Q7 36 24 18',B)+p('M17 27Q28 11 66 11Q110 11 131 23Q94 15 17 27',ocean))
add('Crown',p('M49 29L34 -15 67 0 91 -37 115 0 148 -15 133 29Z',lemon)+p('M40 -4L69 8 91 -22 114 8 142 -4 134 19H48Z',gold)+[34,91,148].map((x,i)=>c(x,i===1?-36:-16,7,lemon)).join('')+b(46,18,90,12,6,lemon)+c(91,4,10,O)+c(91,2,8,red)+c(88,-1,2,rose))
add('Pom beanie',c(91,-40,17,red)+p('M34 13Q34 -30 91 -30Q148 -30 148 13Z',red)+[48,68,91,114,134].map(x=>line(`M${x} 9Q${x} -18 ${91+(x-91)*.48} -26`,berry,4)).join('')+b(28,3,126,26,9,berry)+b(28,1,126,24,9,red)+[40,54,68,82,96,110,124,138].map(x=>b(x,4,5,19,2,'#e52e37')).join(''))
add('Sun hat',p('M41 14Q43 -31 92 -31Q139 -31 143 14Z',sun)+[0,1,2].map(j=>[0,1,2,3,4].map(i=>stitched(56+i*14+j%2*5,-21+j*8,'#eabd62')).join('')).join('')+hatband(H,4)+brim('#ffdb73',clay,91)+[0,1,2,3,4,5,6].map(i=>stitched(35+i*17,16,'#efb750')).join(''))
let leaves=''
for(let x of [19,39,68,92,124,150,165])leaves+=at(x,2+.004*(x-91)**2,e(0,-8,8,20,x%2?leaf:grass),x<91?-46:46)
add('Wildflowers',leaves+line('M19 25Q86 -13 160 25',leaf,15)+[lemon,foam,rose,foam,red,foam,lemon].map((f,i)=>flower(20+i*23.5,5+(i-3)**2*1.9,i%2?20:13,f)).join(''))
add('Headlamp',p('M32 18Q34 -30 91 -30Q148 -30 150 18Z',lemon)+p('M37 13Q39 -13 66 -21L56 9Z',gold)+hatband(ink,1)+brim(lemon,O,75)+c(91,-2,29,ink)+c(91,-2,22,gold)+c(91,-2,17,foam)+c(85,-7,6,'#fff'))
add('Stargazer',p('M35 19Q46 -6 52 -22Q58 -45 115 -60Q140 -62 158 -28L119 -36 144 22Z',lilac)+p('M119 -36L158 -28Q131 -45 116 -49L99 -28Z',violet)+c(81,-13,15,lemon)+c(88,-20,15,lilac)+star(111,-15,10,lemon)+star(96,-41,7,lemon)+star(54,4,6,lemon)+c(67,-32,3,W)+c(129,-47,2,lemon)+brim(lilac,violet,91))
const loop=(f,g)=>p('M0 -4Q-26 -32 -32 -18Q-44 5 -33 17Q-26 27 0 5Z',f)+p('M-6 1Q-32 14 -33 5Q-28 1 -6 1',g)
const tie=(x,y,f,g,a)=>at(x,y,loop(f,g)+mirror(0,loop(f,g))+b(-10,-10,20,21,8,g)+b(-8,-10,16,15,7,f),a)
add('Ribbon',tie(133,9,red,berry,23))
add('Pirate',p('M43 30Q15 19 0 -17Q39 -4 55 -32Q90 -81 127 -32Q148 -4 182 -17Q170 16 139 30Q91 22 43 30Z',ink)+line('M3 -16Q36 -5 55 -32Q90 -81 127 -32Q148 -4 179 -16',lemon,7)+at(91,-6,p('M-26 -10L-13 0 -26 10Z',W)+line('M-18 0H17M-8 -9V9M1 -9V9',W,4)+e(16,0,12,10,W)+c(21,-2,2.4,ink)))
const ring=(r,f,w)=>`<circle r="${r}" fill="none" stroke="${f}" stroke-width="${w}"/>`
const frames=(s,f,arms=true)=>line((arms?'M35 53L45 55M131 55L141 53':'M85 53')+'M82 52Q88 47 94 52',f,5)+at(64,55,s)+at(112,55,s)
add('Bookworm',frames(ring(19.5,ink,5),ink))
const heart='M0 20C-6 15 -26 3 -26 -10C-26 -24 -10 -27 0 -17C10 -27 26 -24 26 -10C26 3 6 15 0 20Z'
add('Heart shades',frames(p(heart,ink)+line(heart,red,6),red,false))
add('Star shades',frames(star(0,1,29,lemon)+star(0,1,16,B),gold,false))
const mask='M88 38H119Q139 38 139 57Q139 75 121 75H108C97 75 98 65 88 65C78 65 79 75 68 75H55Q37 75 37 57Q37 38 57 38Z'
add('Snorkel',line('M129 68Q157 78 157 55V31',aqua,10)+b(152,28,10,13,2,lemon)+p(mask,'#8aede9b8')+line(mask,H,10)+line('M51 53L57 47M64 53L70 47',W,4))
const avi='M-19 -14Q-27 20 -7 19Q16 18 19 -9Q23 -17 10 -17H-11Q-17 -17 -19 -14Z'
const lens=p(avi,'#a95d10')+p('M-16 -12L7 -15 -16 8Z','#c27b24')+line(avi,lemon,5)
add('Aviators',at(64,55,lens)+mirror(88,at(64,55,lens))+line('M81 48Q88 44 95 48',gold,5))
let wing=line('M-30 -17Q-8 -19 20 -4Q21 17 3 17Q-15 20 -30 -17Z',violet,7)
add('Cat eye',at(64,55,wing)+mirror(88,at(64,55,wing))+line('M83 52H93',P,6))
add('Lime frames',frames(`<rect x="-20" y="-15" width="40" height="31" rx="6" stroke="#83c736" stroke-width="7" fill="none"/>`,leaf))
add('Monocle',line('M130 63Q144 68 143 105',gold,3)+[72,82,92,102].map(y=>c(143,y,3,lemon)).join('')+c(143,108,5,O)+at(112,55,ring(21,gold,6)+ring(19,lemon,2))+line('M101 47L106 42',W,3))
const goggles='M88 33Q138 29 138 43V61Q138 78 117 76L102 74Q88 65 74 74Q38 83 38 63V45Q38 31 88 33Z'
add('Snow goggles',b(28,44,120,19,4,ink)+p(goggles,sky)+p('M45 70L70 35H88L60 74ZM69 72L96 34H103L76 71Z','#a8ebff')+line(goggles,ink,7))
add('Pixel shades',p('M26 43H150V54H140V65H133V72H103V65H97V55H79V65H73V72H43V65H36V54H26Z', '#14151e')+[0,6,12].map(v=>b(45+v,48+v,6,6,0,W)+b(57+v,48+v,6,6,0,W)).join(''))
const wrap=(f,w=14,y=122)=>line('M29 '+y+'Q91 '+(y+19)+' 154 '+y,f,w)
const scarf=p('M24 119Q91 138 158 119L100 185Q91 194 83 185Z',red)
const knot=p('M146 124Q158 97 185 103Q180 119 158 125Q175 123 180 140Q151 141 146 124',red)
add('Paw bandana',knot+scarf+wrap(berry,9)+wrap('#ff6364',7,119)+p('M80 164Q74 160 85 151Q91 143 98 151Q110 161 101 165Q96 166 91 163Q84 166 80 164',foam)+[[-14,146],[-5,141],[5,141],[14,146]].map(([x,y])=>at(91+x,y,e(0,0,3.5,4.5,foam),x*2)).join(''))
add('Bow tie',tie(91,138,ocean,'#0646a0',0))
const stripe='M25 117Q92 136 158 117V144Q91 162 25 144Z'
add('Snow scarf',b(97,136,34,69,4,B)+[152,178].map(y=>b(97,y,34,13,0,L)).join('')+[100,108,116,124].map(x=>b(x,201,6,12,3,B)).join('')+`<defs><clipPath id="stripe">${p(stripe,B)}</clipPath></defs>`+p(stripe,ocean)+`<g clip-path="url(#stripe)">${[34,64,94,124].map((x,i)=>tilt(x,135,8-i*5,b(x,110,16,56,0,L))).join('')}</g>`+line('M26 144Q91 162 157 144',B,3))
add('Bell collar',wrap(pine,15,123)+wrap(leaf,10,121)+b(85,122,12,21,5,gold)+c(91,156,19,gold)+c(91,154,18,lemon)+b(70,151,42,5,2,O)+c(91,155,4,K)+b(89,155,4,15,2,K)+c(84,145,3,foam))
add('Trail compass',line('M27 118Q91 161 156 118',A,7)+b(86,134,11,17,4,gold)+c(91,167,27,O)+c(91,165,26,lemon)+c(91,165,21,clay)+c(91,165,18,foam)+p('M103 152L96 170 86 160Z',red)+p('M79 178L96 170 86 160Z',B)+c(91,165,3,N))
add('Trail scout',p('M26 115Q91 153 156 115L154 138 91 163 26 138Z',pine)+line('M28 117Q91 148 154 117',leaf,10)+p('M91 147Q59 171 65 193L80 185 84 191 91 159 102 190 108 184 119 191Q114 163 91 147',leaf)+b(78,137,26,23,5,O)+b(78,137,20,20,4,lemon))
const shirt='M25 119Q91 134 157 119V209Q91 219 25 209Z'
add('Sailor',p(shirt,W)+[122,148,174,200].map(y=>p(`M25 ${y}q66 14 132 0v13q-66 14-132 0Z`,ink)).join('')+c(91,169,23,ink)+line('M91 161V183M78 173Q91 190 104 173M84 165H98',foam,3.5)+at(91,157,ring(4,foam,3)))
const vest=(f,g,h,hood)=>p('M24 127Q24 113 39 116L91 136 141 116Q159 113 159 128V208Q159 226 143 226H40Q24 226 24 209Z',f)+p('M25 136Q42 159 87 154L91 224H82L81 163Q39 158 25 136',g)+line('M91 147V223',g,4)+[34,109].map(x=>b(x,173,39,39,8,g)+b(x,170,39,14,5,h)+c(x+19,178,3,W)).join('')+p('M18 109Q59 105 91 144Q125 105 164 109Q163 139 91 153Q20 142 18 109',g)+p('M20 109Q60 111 91 145Q120 113 162 109Q157 129 91 151Q26 130 20 109',h)+(hood?c(91,164,5,foam)+c(91,191,5,foam)+c(91,216,5,foam):b(88,149,6,13,2,lemon))
add('Raincoat',vest(lemon,'#ed9800','#ffb813',true))
add('Field vest',vest('#34c7ad',H,aqua,false))
add('Flower lei',line('M27 122Q90 182 156 122',leaf,6)+[red,M,foam,rose,M,foam,red].map((f,i)=>flower(26+i*22,154-3.5*(i-3)**2,15,f)).join(''))
// Toys sit on the cushion, to the left of the animal.
add('Yarn ball',line('M-44 230Q-35 222 -16 227Q5 234 18 219',red,5)+c(18,201,32,'#d7283b')+c(16,199,30,red)+line('M0 178Q30 181 46 211M10 172Q35 175 47 197M-11 192Q16 200 25 228M-4 216Q3 198 27 195M6 224Q11 209 35 203M-9 204L-4 205','#e5213e',3.5)+line('M-4 184Q5 185 12 190',rose,3))
add('Windup mouse',line('M45 210Q87 215 68 186',N,4)+[1,39].map(x=>c(x,226,7,N)).join('')+line('M20 194V171',O,5)+at(11,169,ring(8,Y,5))+at(29,169,ring(8,Y,5))+p('M-23 218Q6 165 43 197Q62 213 46 224H-18Z',S)+c(13,196,10,'#8491b0')+c(13,196,6,rose)+c(-3,209,4,N)+c(-21,218,5,R))
const feather=(a,f)=>at(-11,162,p('M0 0Q19 18 3 49Q-13 25 0 0',f),a)
add('Feather wand',line('M59 229L-7 137',ink,8)+line('M-7 137L-11 166',H,3)+feather(39,Y)+feather(4,grass)+feather(-29,T)+c(-11,162,6,rose))
add('Catnip fish',tilt(18,204,10,p('M49 204L77 184Q68 203 77 226Z',H)+e(16,205,41,25,aqua)+p('M-23 212Q18 234 56 203Q51 228 16 230Q-12 230 -23 212',H)+line('M-12 197L-2 207M-2 197L-12 207',N,4)+line('M10 208H46M18 203V213M28 203V213M38 203V213',foam,3)))
add('Jingle ball',c(18,201,32,gold)+c(17,199,30,lemon)+star(18,186,10,K)+line('M-12 199Q18 210 48 199',A,5)+c(18,215,5,K)+b(16,215,4,16,2,K))
add('Bendy snake',line('M74 216Q61 233 42 215T10 216T-11 199L-11 185',aqua,17)+line('M55 223L50 221M26 207L20 209M-1 222L-5 220M-11 198V192',Y,16)+e(-18,179,21,14,T)+c(-23,176,5,W)+c(-24,176,3,N)+line('M-36 184L-46 188',R,3))
add('Butterfly',e(17,225,34,8,H)+e(17,222,32,7,T)+line('M17 221L9 215 25 209 9 203 25 197 17 190V164',N,4)+[-1,1].map(d=>at(17,164,e(d*17,-9,16,21,Y)+e(d*13,14,12,14,M)+c(d*18,-11,8,R)+c(d*13,14,6,P),d*24)).join('')+line('M17 181V150M8 141L17 152 26 141',N,5))
add('Hideaway',b(-26,170,80,63,4,Q)+p('M-26 170L2 155H82L54 170Z',sun)+p('M54 170L82 155V215L54 233Z',A)+p('M6 170L34 155H51L23 170V181H6Z',clay)+c(14,206,19,K)+c(14,206,16,'#5e361f')+at(68,197,e(0,2,6,5,K)+c(-7,-4,2,K)+c(0,-7,2,K)+c(7,-4,2,K),-22))
add('Scratch post',b(-25,219,89,14,7,H)+b(-25,217,89,10,5,T)+b(-9,144,35,76,6,Q)+Array.from({length:9},(_,i)=>b(-9,148+8*i,35,5,2,sun)).join('')+line('M25 141Q54 143 51 182',A,3)+c(51,185,13,R)+b(-17,132,51,15,7,A)+e(8,133,24,5,Q))
add('Carrot plush',at(21,205,e(-42,-12,8,21,G)+e(-47,2,20,8,F)+e(-38,12,10,17,T)+p('M-19 -22Q-45 0 -19 22Q9 27 55 4Q61 0 55 -4Q9 -27 -19 -22','#ff8617')+line('M-10 -19V-9M5 17V7M19 -12V-6','#c85a18',4),18))
const groups=['Headwear','Eyewear','Neck and torso','Toys']
// Existing item IDs are per slot. Append within each group to preserve saved outfits.
const additions=[['Santa hat','2027 headband','Funky party hat','Diamond ball cap'],
  ['Santa beard'],['Santa shirt'],['Santa sack','Mini Dinglehopper']]
const extraFiles=['Santa-hat','2027-headband','Funky-party-hat','Diamond-Ball-Cap',
  'Santa-beard','Santa-shirt','Santa-sack','Mini-Dinglehopper']
const offsets=[],table=[],data=[],index=[]
let fileIndex=0
const ordered=groups.flatMap((category,slot)=>{
 const group=items.slice(slot*10,slot*10+10)
 for(const name of additions[slot]){
   const source=path.join(root,'artwork/rewards',extraFiles[fileIndex++]+'.svg')
   group.push({name,s:fs.readFileSync(source,'utf8').trim().replace(/^<svg[^>]+>|<\/svg>$/g,'')})
 }
 return group.map((item,j)=>({...item,category,id:j+1}))
})

async function build(){
 for(const item of ordered){
  const {category,id}=item; if(id===1) offsets.push(index.length)
  const i=id<=10?groups.indexOf(category)*10+id-1:-1
  const folder=path.join(dir,category);fs.mkdirSync(folder,{recursive:true})
  const lift={3:5,9:5,33:-4}; if(lift[i])item.s=at(0,lift[i],item.s)
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="320" viewBox="-60 -80 300 320">${item.s}</svg>`
  const file=category+'/'+String(id).padStart(2,'0')+'-'+item.name.replaceAll(' ','-')+'.svg'
  fs.writeFileSync(path.join(dir,file),svg+'\n')
  let raw=await sharp(Buffer.from(svg),{density:288}).resize(300,320).ensureAlpha().raw().toBuffer()
  let l=300,r=0,t=320,b=0
  for(let j=0;j<96000;++j)if(raw[j*4+3]>5){l=Math.min(l,j%300);r=Math.max(r,j%300);t=Math.min(t,j/300|0);b=Math.max(b,j/300|0)}
  if(l<=0||t<=0||l>r||b>=319)throw Error(item.name)
  encode(item.name,raw,300,l,r,t,b,l-60,t-80)
  index.push({category,id,name:item.name,file})
 }
 // Category thumbnails use high-quality downsampling rather than shrinking on the LCD.
 for(let i of offsets){
   let f=path.join(dir,index[i].file)
   let buf=await sharp(f,{density:144}).trim({threshold:2}).png().toBuffer()
   let raw=await sharp(buf).resize(44,40,{fit:'contain',background:'#0000'}).ensureAlpha().raw().toBuffer()
   encode('tab',raw,44,0,43,0,39,0,0)
 }
 // Sample original feeding controls; the blue background becomes transparent.
 for(let i=0;i<2;i++){
   const raw=await sharp(path.join(dir,'../feed-controls.png')).ensureAlpha().raw().toBuffer()
   encode('action',raw,160,i*80,i*80+79,0,79,0,0)
 }
 function encode(name,raw,width,l,r,t,b,x0,y0){
  let offset=data.length,prev=-1,n=0
  function emit(){if(n)data.push(n,prev&255,(prev>>8)&255,prev>>16)}
  for(let y=t;y<=b;y++)for(let x=l;x<=r;x++){
    const k=4*(y*width+x),a=raw[k+3]
    const v=a<6?0:((a>250?255:a)<<16)|((raw[k]>>3)<<11)|((raw[k+1]>>2)<<5)|(raw[k+2]>>3)
    if(prev!==v||n===255){emit();n=0;prev=v}
    n++
  }
  emit()
  table.push('  {"'+name+'",'+[x0,y0,r-l+1,b-t+1,offset].join(',')+'}')
 }
 fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify(index,null,2)+'\n')
 fs.writeFileSync(path.join(root,'firmware/TrailheadFirstBoot/WardrobeArt.h'),`// Generated by tools/wardrobe.cjs
#pragma once
namespace closet {
static constexpr uint8_t starts[]={${offsets.join(',')},${ordered.length}};
struct Item {const char *name; int16_t x,y; uint8_t w,h; uint32_t offset;};
static const Item catalog[]={
${table.join(',\n')}
};
static const uint8_t runs[]={
${data.join(',').replace(/(.{90,100},)/g,'$1\n')}
};
}
`)
 console.log(ordered.length,data.length)
}
build()
