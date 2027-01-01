import {rooms,beds} from "./model";
import {shortDate,milesText,type Passport} from "@/components/dashboard/PetPassport";

export type Art={
 images:Record<string,string>;gear:{bounds:number[];name:string}[];
 coat:[string,number[]][];ears:string;fills:string[];coats:string[];patterns:string[];
 noses:string[];eyes:string[];walls:string[];beds:string[];
};
type Props={art:Art;s:Int32Array;name:string;passport?:Passport|null};
function actions(left:number,right:number,y:number,r:number){
 return [left,right].map((x,i)=><g key={i} transform={"translate("+x+" "+y+") scale("+r/28+")"}>
   <circle r="28" fill={i?"#90c97b":"#ff7c75"}/>
   <path d={i?"M-12 0l8 9 17-18":"M-9 -9L9 9M-9 9L9 -9"} stroke="#fff9e9" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
 </g>);
}
function cat(a:Art,s:Int32Array,portrait=false){
 const [,coat,pattern,nose,eye]=s;
 const dy=s[10],pivot=s[13]+s[14]*2/3;
 const bend=a.coat.map(([cmd,pts])=>cmd+pts.map((x,i)=>{
   if(i%2||x<626||!s[12])return x;
   const reach=Math.max(0,202-pts[i+1]*.20926);
   return x+s[12]/.20926*(reach/101)**2;
 }).join(" ")).join("");
 const layer=(key:string,y=7)=><image href={a.images[key+"-on-body"]} x={26.65} y={y} width={186.7} height={226}/>;
 return <>
  <g transform={"translate(0 233) scale(1 "+((s[9]||233)/233)+") translate(0 -233)"}>
   <g transform="translate(26.65 7) scale(.20926)" strokeLinejoin="round">
    {s[15]>0&&<path d={bend+a.ears} fill="none" stroke={["#cfffff","#ffef79","#c8a9ff","#ffd0a4"][coat]} strokeWidth="54" opacity={s[15]/255}/>}
    {coat===0&&<path d={bend+a.ears} stroke="#216eb0" fill="#216eb0" strokeWidth="26"/>}
    <g fill={a.fills[coat]}><path d={bend}/><path d={a.ears}/></g>
    <rect x="118.96" y={335.71-dy/.20926} width="311.14" height="191" rx="95.5" fill="#f5f3ea"/>
   </g>
   {pattern<4&&layer(a.patterns[pattern]+"-"+a.coats[coat].replace(" ","-"))}
   {layer(a.noses[nose],7-dy)}
   {![2,3,5,9,10].includes(s[18])&&<g transform={"translate(0 "+pivot+") scale(1 "+Math.max(.06,1-s[11]/100)+") translate(0 "+(-pivot)+")"}>{layer(a.eyes[eye])}</g>}
  </g>
  {!portrait&&[26,23,20,29].map(k=>s[k]>=0&&<image key={k} href={a.images["gear"+s[k]]} x={s[k+1]-60} y={s[k+2]-80} width={300} height={320}/>)}
 </>;
}
function book({art:a,s,name,passport:p}:Props){
 if(!p)return null;
 const page=s[0]-7,cover=page===1,found=p.discovery,meters=p.meters??0,earned=meters>=16094;
 const count=1+Number(!!found)+Number(earned);
 const age=p.days===0?"Today":p.days+" day"+(p.days===1?"":"s");
 return <>
  <rect width="480" height="480" fill="#fff9eb"/>
  {page<3?<>
   <image href={a.images[cover?"coverArt":"logArt"]} width="480" height="242"/>
   <g transform={cover?"translate(157 72) scale(.77083)":"translate(180 101) scale(.65833)"}>{cat(a,s,true)}</g>
   <image href={a.images.rimArt} y="222" width="480" height="36"/>
   <text x="240" y="287" fontSize="26" fontWeight="bold">{cover?name:found?"The Lost Scout":"No finds yet"}</text>
   <text x="240" y="331">{cover?"Adopted "+shortDate(p.adopted):found?"North Shore Trail":"Explore Trailhead"}</text>
   <path d="M110 354h260" stroke="#dcd8c9" strokeWidth="2"/>
   <text x="240" y="385">{cover?age+" / "+(found?"1 find":"0 finds"):found?shortDate(found):"Find a treasure box"}</text>
   <text x="240" y="420" fill="#296369">{cover?p.number:milesText(meters)+" mi traveled"}</text>
  </>:<>
   <text x="240" y="63" fontSize="24">MY BADGES</text>
   <image href={a.images.badgeArt} y="84" width="480" height="210"/>
   {!earned&&<rect x="185" y="94" width="110" height="110" fill="#fff9eb" opacity=".68"/>}
   {!found&&<rect x="303" y="150" width="114" height="112" fill="#fff9eb" opacity=".7"/>}
   <image href={a.images.navArt} y="222" width="480" height="36"/>
   <text x="120" y="286">Adopted</text><text x="240" y="228">10 miles</text><text x="360" y="286">First find</text>
   <text x="240" y="340" fontSize="24">{count===1?"1 badge":count+" badges"}</text>
   <text x="240" y="384">{earned?found?"10 miles earned":"Next up: First find":milesText(meters)+" / 10 miles"}</text>
   <rect x="150" y="411" width="180" height="9" rx="4" fill="#d3e6df"/>
   <rect x="150" y="411" width={60*count} height="9" rx="4" fill="#36bfaf"/>
  </>}
  {[1,2,3].map(i=><circle key={i} cx={156+26*i} cy="451" r={i===page?7:5} fill={i===page?"#102951":"#b5c3c5"}/>)}
  <image href={a.images.backArt} x="252" y="432" width="48" height="36"/>
 </>;
}

export default function VectorScene(props:Props){
 const {s,art:a,name,passport}=props;
 const mode=s[0],close=mode===5,active=s[16],item=a.gear[s[20+3*active]];
 const home=(key:string)=>a.images[key[0].toUpperCase()+key.slice(1)+(close?3:2)];
 const food=a.images[["blue","yellow","coral","green"][s[1]]+"-food"];
 return <g pointerEvents="none" textAnchor="middle" fontSize="18" fontWeight="600" fill="#102951" data-scene={mode}>
  {mode>=8?book(props):mode===7?<>
   <rect width="480" height="480" fill="#bbcdf2"/>
   <text x="240" y="105" fontSize="24">Do you want to feed</text>
   <text x="240" y="135" fontSize="24">{name}?</text>
   <image href={food} x="-35" y="-33" width="70" height="66" transform={"translate(234 247) scale("+s[8]/256+")"}/>
   {actions(166,314,393,40)}
  </>:<>
   <image href={home(rooms[s[5]])} width="854" height="480"/>
   <image href={home(beds[s[6]])} width="854" height="480"/>
   <g aria-label={name} transform={(close?"translate(427 374)":"translate(362 425)")+" scale("+s[8]/256+") translate(-120 -233)"}>{cat(a,s)}</g>
   {mode===1&&s[7]>0&&<image href={food} x="267" y="144" width="70" height="66"/>}
   {mode===6&&[32,36,40,44,48,52,56,60].map(k=>s[k+2]>0&&<g key={k} transform={"translate("+s[k]+" "+s[k+1]+")"}>
    {k===32?<image href={food} width="70" height="66" transform={"translate(35 33) rotate("+s[k+3]/10+") scale("+s[k+2]/256+") translate(-35 -33)"}/>:
     k===36?<path fill="#ff796f" transform={"translate(88 80) scale("+s[k+2]/256+")"} d="M0 70L-73 0C-123 -60 -39 -111 0 -55C39 -111 123 -60 73 0Z"/>:<circle cx="4" cy="4" r="4" fill="#a85b25"/>}
   </g>)}
   {(mode===1||mode===2||close)&&[0,1,2,3].map(i=>{
    if(mode===2&&(i===0||i===3)||mode===1&&i===2&&!passport)return null;
    const index=[0,14,25,36][i];
    return <g key={i} transform={"translate(798 "+(138+68*i)+")"}>
     <circle r="28" fill={close&&i===active?"#ffda5a":"#fff9e9"}/>
     {close?<svg x="-22" y="-20" width="44" height="40" viewBox={a.gear[index].bounds.join(" ")}>
       <image href={a.images["gear"+index]} x="-60" y="-80" width="300" height="320"/>
     </svg>:<image href={a.images["menu"+(mode===2&&i===2?4:i)]} x="-20" y="-20" width="40" height="40"/>}
    </g>;
   })}
   {(mode===3||mode===4)&&<>
    {(mode===3?a.walls:a.beds).map((color,i)=><circle key={color} cx="798" cy={104+i*68} r="25.5" fill={color} stroke={s[mode+2]===i?"#102951":"#fff"} strokeWidth="5"/>)}
    {actions(316,408,92,28)}
    {!!s[17]&&<text x="362" y="148">Save failed</text>}
   </>}
   {close&&active>=0&&<>
    <text x="406" y="62" fontSize="16">{s[17]?"Save failed":item?.name??["No hat","No facewear","No outfit","No toy"][active]}</text>
    <path d="M298 43l-13 13 13 13M514 43l13 13-13 13" stroke="#102951" fill="none" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round"/>
    {actions(342,470,418,40)}
   </>}
  </>}
 </g>;
}
