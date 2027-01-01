"use client";
import {useId,useState,useRef,useEffect} from "react";
import {createClient} from "@/utils/supabase/client";

export type Passport={number:string;adopted:string;days:number;trail:string;meters?:number;discovery:string|null};
export function milesText(meters:number){
 const hundredths=Math.round(meters*100000/1609344);
 return ((hundredths===1000&&meters<16094?999:hundredths)/100).toFixed(2);
}
export function shortDate(value:string){
 return new Date(value+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});
}
export function usePassports(enabled:boolean){
 const [records,set]=useState<Record<string,Passport>>({});
 useEffect(()=>{
   if(!enabled)return;
   let alive=true;
   const refresh=async()=>{
     const {data,error}=await createClient().rpc("sim_passports_v2");
     if(alive)set(error?{}:data??{});
   };
   void refresh();
   window.addEventListener("focus",refresh);
   const timer=setInterval(refresh,60000);
   return ()=>{alive=false;window.removeEventListener("focus",refresh);clearInterval(timer)};
 },[enabled]);
 return records;
}

// Static illustration layers from the original Petopia Passport concept.
// Portraits use the same coat tiles as the simulator.
export default function PetPassport({name,cat,record,close}:{name:string;cat:number;record:Passport;close?:()=>void}){
 const id=useId().replace(/[^a-zA-Z0-9]/g,"");
 const [page,set]=useState(0);
 const start=useRef<{x:number;y:number}|null>(null);
 const handled=useRef(false);
 const move=(n:number)=>set(i=>(i+n+3)%3);
 const tile=cat;
 const found=!!record.discovery;
 const miles=milesText(record.meters??0);
 const earned=(record.meters??0)>=16094;
 const count=1+Number(earned)+Number(found);
 const age=record.days===0?"Today":record.days===1?"1 day":record.days+" days";
 const title=["Pet passport","Travel log","My badges"][page];
 const portrait=(x:number,y:number,size:number)=><svg x={x} y={y} width={size} height={size} viewBox={[tile*240,0,240,240].join(" ")} overflow="hidden">
   <image href="/dinglehopper/pet-layers.png" width="1200" height="960"/>
 </svg>;
 return <div role="region" aria-label={name+"’s passport"} className="relative mx-auto aspect-square w-full overflow-hidden rounded-full" style={{background:"#fff9eb",touchAction:close?"none":"pan-y"}}
   onKeyDown={e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();move(e.key==="ArrowRight"?1:-1);}if(e.key==="Escape")close?.();}}>
   <svg viewBox="0 0 200 200" className="block size-full" fill="#0a264f" textAnchor="middle" fontFamily="var(--font-dm-sans), sans-serif" fontWeight="800" fontSize="11" role="img" aria-label={title+" · "+(page+1)+" of 3"}>
     <defs>
       <linearGradient id={id+"sky"} x2="0%" y2="100%"><stop stopColor="#5db4f9"/><stop offset=".52" stopColor="#dbf6ff"/></linearGradient>
       <path id={id+"curve"} d="M20 100a80 80 0 0 1 160 0"/>
     </defs>
     {page!==2&&<><circle cx="100" cy="100" r="101" fill={`url(#${id}sky)`} />
<circle cx="147" cy="55" r="15" fill="#ffdb58" />
<g transform="translate(36 67) scale(1)"><path fill="#fffdf4" d="M-24 0 Q-24 -9 -15 -9 C-13 -24 8 -24 10 -11 Q23 -12 24 0Z" /></g>
<g transform="translate(166 73) scale(0.8)"><path fill="#fffdf4" d="M-24 0 Q-24 -9 -15 -9 C-13 -24 8 -24 10 -11 Q23 -12 24 0Z" /></g>
<g transform="translate(61 46) scale(0.45)"><path fill="#fffdf4" d="M-24 0 Q-24 -9 -15 -9 C-13 -24 8 -24 10 -11 Q23 -12 24 0Z" /></g>
<path fill="#80c46d" d="M-2 89 Q41 52 100 93 Q155 56 202 82 V120 H-2Z" />
<path fill="#36bfaf" d="M-2 78 Q65 76 114 102 Q164 79 202 90 V130 H-2Z" /></>}
     {page===0&&<>
       {portrait(66,30,77)}
       <path fill="#fff9eb" d="M-2 94 Q100 107 202 94 V204H-2Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-36.061953579220784) translate(-4.5773 -77) scale(0.0114 -0.0114)" d="M165 -10Q113 -10 85.0 18.5Q57 47 57 99V596Q57 649 85.5 677.0Q114 705 166 705H415Q537 705 603.5 641.5Q670 578 670 468Q670 358 603.5 294.5Q537 231 415 231H272V99Q272 47 245.0 18.5Q218 -10 165 -10ZM272 395H375Q419 395 442.5 413.0Q466 431 466 468Q466 506 442.5 523.5Q419 541 375 541H272Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-29.52567054545455) translate(-4.2068 -77) scale(0.0114 -0.0114)" d="M168 0Q114 0 85.5 28.5Q57 57 57 111V594Q57 648 85.5 676.5Q114 705 168 705H498Q539 705 560.0 684.0Q581 663 581 623Q581 583 560.0 562.0Q539 541 498 541H262V440H475Q516 440 537.0 419.0Q558 398 558 358Q558 318 537.0 297.0Q516 276 475 276H262V164H498Q539 164 560.0 143.0Q581 122 581 82Q581 42 560.0 21.0Q539 0 498 0Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-23.125112062337664) translate(-4.394900000000001 -77) scale(0.0114 -0.0114)" d="M329 -10Q277 -10 249.0 18.5Q221 47 221 99V531H85Q42 531 19.5 553.5Q-3 576 -3 618Q-3 660 19.5 682.5Q42 705 85 705H572Q615 705 637.5 682.5Q660 660 660 618Q660 576 637.5 553.5Q615 531 572 531H436V99Q436 47 409.0 18.5Q382 -10 329 -10Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-12.979106618181818) translate(-4.5773 -77) scale(0.0114 -0.0114)" d="M165 -10Q113 -10 85.0 18.5Q57 47 57 99V596Q57 649 85.5 677.0Q114 705 166 705H415Q537 705 603.5 641.5Q670 578 670 468Q670 358 603.5 294.5Q537 231 415 231H272V99Q272 47 245.0 18.5Q218 -10 165 -10ZM272 395H375Q419 395 442.5 413.0Q466 431 466 468Q466 506 442.5 523.5Q419 541 375 541H272Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-5.810856145454547) translate(-5.056100000000001 -77) scale(0.0114 -0.0114)" d="M105 -10Q69 -10 44.5 7.0Q20 24 13.5 53.5Q7 83 24 120L265 628Q286 673 316.5 694.0Q347 715 387 715Q427 715 457.0 694.0Q487 673 508 628L749 120Q767 82 761.5 52.5Q756 23 732.5 6.5Q709 -10 674 -10Q628 -10 603.0 11.0Q578 32 558 79L510 191L590 131H183L263 191L215 79Q195 32 173.0 11.0Q151 -10 105 -10ZM385 483 283 238 253 295H520L490 238L387 483Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(1.2471181298701286) translate(-4.4291 -77) scale(0.0114 -0.0114)" d="M330 -12Q292 -12 249.0 -6.5Q206 -1 166.5 8.5Q127 18 96 30Q64 43 51.0 67.5Q38 92 41.0 120.0Q44 148 60.0 170.0Q76 192 103.0 200.5Q130 209 164 195Q199 181 246.5 172.0Q294 163 330 163Q388 163 409.0 176.0Q430 189 430 206Q430 222 415.5 232.5Q401 243 362 251L242 277Q145 298 98.0 349.0Q51 400 51 480Q51 534 73.5 577.5Q96 621 137.0 652.0Q178 683 235.0 700.0Q292 717 362 717Q409 717 462.0 707.0Q515 697 553 678Q580 665 592.5 641.0Q605 617 603.0 591.0Q601 565 586.5 544.5Q572 524 546.0 516.5Q520 509 483 522Q458 531 423.0 536.5Q388 542 359 542Q327 542 305.0 535.5Q283 529 272.0 517.5Q261 506 261 491Q261 478 275.0 467.5Q289 457 329 449L449 423Q545 402 592.5 352.0Q640 302 640 224Q640 170 618.0 126.5Q596 83 555.5 52.0Q515 21 458.0 4.5Q401 -12 330 -12Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(7.838539262337661) translate(-4.4291 -77) scale(0.0114 -0.0114)" d="M330 -12Q292 -12 249.0 -6.5Q206 -1 166.5 8.5Q127 18 96 30Q64 43 51.0 67.5Q38 92 41.0 120.0Q44 148 60.0 170.0Q76 192 103.0 200.5Q130 209 164 195Q199 181 246.5 172.0Q294 163 330 163Q388 163 409.0 176.0Q430 189 430 206Q430 222 415.5 232.5Q401 243 362 251L242 277Q145 298 98.0 349.0Q51 400 51 480Q51 534 73.5 577.5Q96 621 137.0 652.0Q178 683 235.0 700.0Q292 717 362 717Q409 717 462.0 707.0Q515 697 553 678Q580 665 592.5 641.0Q605 617 603.0 591.0Q601 565 586.5 544.5Q572 524 546.0 516.5Q520 509 483 522Q458 531 423.0 536.5Q388 542 359 542Q327 542 305.0 535.5Q283 529 272.0 517.5Q261 506 261 491Q261 478 275.0 467.5Q289 457 329 449L449 423Q545 402 592.5 352.0Q640 302 640 224Q640 170 618.0 126.5Q596 83 555.5 52.0Q515 21 458.0 4.5Q401 -12 330 -12Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(14.540236592207789) translate(-4.5773 -77) scale(0.0114 -0.0114)" d="M165 -10Q113 -10 85.0 18.5Q57 47 57 99V596Q57 649 85.5 677.0Q114 705 166 705H415Q537 705 603.5 641.5Q670 578 670 468Q670 358 603.5 294.5Q537 231 415 231H272V99Q272 47 245.0 18.5Q218 -10 165 -10ZM272 395H375Q419 395 442.5 413.0Q466 431 466 468Q466 506 442.5 523.5Q419 541 375 541H272Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(21.9078324987013) translate(-5.324000000000001 -77) scale(0.0114 -0.0114)" d="M410 -12Q301 -12 217.5 34.0Q134 80 87.5 162.5Q41 245 41 353Q41 435 67.5 502.0Q94 569 143.0 617.0Q192 665 260.0 691.0Q328 717 410 717Q520 717 603.0 671.5Q686 626 732.5 544.0Q779 462 779 353Q779 271 752.5 204.0Q726 137 677.0 88.5Q628 40 560.0 14.0Q492 -12 410 -12ZM410 167Q456 167 488.5 189.5Q521 212 538.5 253.5Q556 295 556 353Q556 440 517.0 489.0Q478 538 410 538Q365 538 332.0 516.0Q299 494 281.5 453.0Q264 412 264 353Q264 265 303.0 216.0Q342 167 410 167Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(29.398428779220783) translate(-4.7426 -77) scale(0.0114 -0.0114)" d="M165 -10Q113 -10 85.0 18.5Q57 47 57 99V596Q57 649 85.5 677.0Q114 705 166 705H415Q537 705 603.5 644.5Q670 584 670 479Q670 410 640.0 359.5Q610 309 553.5 281.5Q497 254 415 254L422 273H479Q523 273 557.0 252.5Q591 232 613 191L648 128Q667 94 665.5 62.5Q664 31 640.5 10.5Q617 -10 570 -10Q525 -10 496.0 8.5Q467 27 445 67L359 224Q351 239 336.0 245.5Q321 252 305 252H272V99Q272 47 245.0 18.5Q218 -10 165 -10ZM272 402H375Q419 402 442.5 419.0Q466 436 466 472Q466 507 442.5 524.0Q419 541 375 541H272Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(36.19767812987013) translate(-4.394900000000001 -77) scale(0.0114 -0.0114)" d="M329 -10Q277 -10 249.0 18.5Q221 47 221 99V531H85Q42 531 19.5 553.5Q-3 576 -3 618Q-3 660 19.5 682.5Q42 705 85 705H572Q615 705 637.5 682.5Q660 660 660 618Q660 576 637.5 553.5Q615 531 572 531H436V99Q436 47 409.0 18.5Q382 -10 329 -10Z" />
<g transform="translate(55 65) scale(6)"><path fill="#fccc2d" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
<g transform="translate(138 45) scale(5)"><path fill="#fff9eb" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
<g transform="translate(146 80) scale(5)"><path fill="#fff9eb" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
       <text x="100" y="123" fontSize="23" fontWeight="900">{name}</text>
       <text x="100" y="140">Adopted {shortDate(record.adopted)}</text>
       <path d="M46 148H154" stroke="#dcd8c9"/>
       <text x="100" y="164" fontSize="12">{age} · {found?"1 find":"0 finds"}</text>
       <text x="100" y="180" fontSize="10" fill="#296369" letterSpacing=".6">{record.number}</text>
     </>}
     {page===1&&<>
       <clipPath id={id+"peaks"}><path d="M25 90L72 32L101 72L119 48L161 92Z"/></clipPath>
       <g clipPath={"url(#"+id+"peaks)"}>
         <path fill="#3978a4" d="M24 30H162V92H24Z"/>
         <path fill="#fff9eb" d="M48 28H95V57L74 49L67 56L64 50L48 57Z M102 44H139V68L119 60L113 64L109 61L102 66Z"/>
       </g>
       {portrait(78,43,63)}
       <path fill="#fff9eb" d="M-2 94 Q100 107 202 94 V204H-2Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-29.542636114285713) translate(-4.394900000000001 -77) scale(0.0114 -0.0114)" d="M329 -10Q277 -10 249.0 18.5Q221 47 221 99V531H85Q42 531 19.5 553.5Q-3 576 -3 618Q-3 660 19.5 682.5Q42 705 85 705H572Q615 705 637.5 682.5Q660 660 660 618Q660 576 637.5 553.5Q615 531 572 531H436V99Q436 47 409.0 18.5Q382 -10 329 -10Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-22.743386763636362) translate(-4.7426 -77) scale(0.0114 -0.0114)" d="M165 -10Q113 -10 85.0 18.5Q57 47 57 99V596Q57 649 85.5 677.0Q114 705 166 705H415Q537 705 603.5 644.5Q670 584 670 479Q670 410 640.0 359.5Q610 309 553.5 281.5Q497 254 415 254L422 273H479Q523 273 557.0 252.5Q591 232 613 191L648 128Q667 94 665.5 62.5Q664 31 640.5 10.5Q617 -10 570 -10Q525 -10 496.0 8.5Q467 27 445 67L359 224Q351 239 336.0 245.5Q321 252 305 252H272V99Q272 47 245.0 18.5Q218 -10 165 -10ZM272 402H375Q419 402 442.5 419.0Q466 436 466 472Q466 507 442.5 524.0Q419 541 375 541H272Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-15.452135916883119) translate(-5.056100000000001 -77) scale(0.0114 -0.0114)" d="M105 -10Q69 -10 44.5 7.0Q20 24 13.5 53.5Q7 83 24 120L265 628Q286 673 316.5 694.0Q347 715 387 715Q427 715 457.0 694.0Q487 673 508 628L749 120Q767 82 761.5 52.5Q756 23 732.5 6.5Q709 -10 674 -10Q628 -10 603.0 11.0Q578 32 558 79L510 191L590 131H183L263 191L215 79Q195 32 173.0 11.0Q151 -10 105 -10ZM385 483 283 238 253 295H520L490 238L387 483Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-7.986987989610389) translate(-4.9763 -77) scale(0.0114 -0.0114)" d="M380 -10Q337 -10 309.5 8.5Q282 27 264 67L32 571Q13 613 20.0 645.5Q27 678 52.5 696.5Q78 715 116 715Q164 715 188.5 694.0Q213 673 230 632L415 203H352L538 633Q555 674 579.5 694.5Q604 715 649 715Q685 715 709.0 696.5Q733 678 739.5 645.5Q746 613 727 571L495 67Q477 27 450.5 8.5Q424 -10 380 -10Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(-1.1538075012987015) translate(-4.2068 -77) scale(0.0114 -0.0114)" d="M168 0Q114 0 85.5 28.5Q57 57 57 111V594Q57 648 85.5 676.5Q114 705 168 705H498Q539 705 560.0 684.0Q581 663 581 623Q581 583 560.0 562.0Q539 541 498 541H262V440H475Q516 440 537.0 419.0Q558 398 558 358Q558 318 537.0 297.0Q516 276 475 276H262V164H498Q539 164 560.0 143.0Q581 122 581 82Q581 42 560.0 21.0Q539 0 498 0Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(4.996508841558442) translate(-4.0586 -77) scale(0.0114 -0.0114)" d="M166 0Q114 0 85.5 28.5Q57 57 57 109V596Q57 649 85.0 677.0Q113 705 165 705Q217 705 244.5 677.0Q272 649 272 596V178H491Q535 178 558.5 155.0Q582 132 582 89Q582 46 558.5 23.0Q535 0 491 0Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(14.506305454545455) translate(-4.0586 -77) scale(0.0114 -0.0114)" d="M166 0Q114 0 85.5 28.5Q57 57 57 109V596Q57 649 85.0 677.0Q113 705 165 705Q217 705 244.5 677.0Q272 649 272 596V178H491Q535 178 558.5 155.0Q582 132 582 89Q582 46 558.5 23.0Q535 0 491 0Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(21.48793467012987) translate(-5.324000000000001 -77) scale(0.0114 -0.0114)" d="M410 -12Q301 -12 217.5 34.0Q134 80 87.5 162.5Q41 245 41 353Q41 435 67.5 502.0Q94 569 143.0 617.0Q192 665 260.0 691.0Q328 717 410 717Q520 717 603.0 671.5Q686 626 732.5 544.0Q779 462 779 353Q779 271 752.5 204.0Q726 137 677.0 88.5Q628 40 560.0 14.0Q492 -12 410 -12ZM410 167Q456 167 488.5 189.5Q521 212 538.5 253.5Q556 295 556 353Q556 440 517.0 489.0Q478 538 410 538Q365 538 332.0 516.0Q299 494 281.5 453.0Q264 412 264 353Q264 265 303.0 216.0Q342 167 410 167Z" />
<path fill="#0a264f" transform="translate(100 100) rotate(29.131221070129875) translate(-4.947800000000001 -77) scale(0.0114 -0.0114)" d="M429 -12Q305 -12 218.5 34.0Q132 80 86.5 161.0Q41 242 41 348Q41 432 68.5 500.0Q96 568 148.5 616.5Q201 665 276.5 691.0Q352 717 448 717Q495 717 544.0 709.5Q593 702 644 680Q674 667 686.0 642.5Q698 618 695.0 590.0Q692 562 676.5 539.0Q661 516 634.5 507.0Q608 498 574 512Q549 522 516.5 528.0Q484 534 450 534Q387 534 345.5 513.0Q304 492 284.0 450.5Q264 409 264 348Q264 258 309.5 212.5Q355 167 442 167Q467 167 499.0 172.0Q531 177 565 187L527 110V258H480Q440 258 418.5 277.0Q397 296 397 332Q397 368 418.5 387.0Q440 406 480 406H618Q659 406 680.0 385.0Q701 364 701 323V114Q701 79 686.5 55.0Q672 31 640 20Q591 4 537.5 -4.0Q484 -12 429 -12Z" />
<g transform="translate(55 65) scale(6)"><path fill="#fccc2d" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
<g transform="translate(138 45) scale(5)"><path fill="#fff9eb" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
<g transform="translate(146 80) scale(5)"><path fill="#fff9eb" d="M0 -1 Q.12 -.12 .8 0 Q.12 .12 0 1 Q-.12 .12 -.8 0 Q-.12 -.12 0 -1" /></g>
       <text x="100" y="122" fontSize="18">{found?"The Lost Scout":"No finds yet"}</text>
       <text x="100" y="139">{found?"North Shore Trail":"Explore Trailhead"}</text>
       <path d="M46 148H154" stroke="#dcd8c9"/>
       <text x="100" y="163">{record.discovery?shortDate(record.discovery):"Find a treasure box"}</text>
       <text x="100" y="179" fontSize="9" fill="#296369">{miles} mi traveled</text>
     </>}
     {page===2&&<>
       <text fontSize="11" letterSpacing="1.6"><textPath href={"#"+id+"curve"} startOffset="50%">MY BADGES</textPath></text>
       <g transform="translate(50 86) rotate(-14)"><circle cx="0" cy="0" r="22" fill="#f97370" /><circle cx="0" cy="0" r="20" fill="#fff9eb" /><circle cx="0" cy="0" r="18.5" fill="#f97370" /><path fill="#fff9eb" d="M-9 6 Q0 -11 9 6 Q12 14 3 11 Q0 10 -3 11 Q-12 14 -9 6" /><circle cx="-10" cy="-3" r="3.25" fill="#fff9eb" /><circle cx="-4" cy="-9" r="3.25" fill="#fff9eb" /><circle cx="4" cy="-9" r="3.25" fill="#fff9eb" /><circle cx="10" cy="-3" r="3.25" fill="#fff9eb" /></g>
       <g opacity={earned?1:.32}><g transform="translate(100 62) rotate(5)"><circle cx="0" cy="0" r="22" fill="#158c81" /><circle cx="0" cy="0" r="20" fill="#fff9eb" /><circle cx="0" cy="0" r="18.5" fill="#158c81" /><path fill="#fff9eb" d="M-16 9L-5 -11L3 1L8 -6L16 9Z" /></g></g>
       <g opacity={found?1:.3}><g transform="translate(150 86) rotate(14)"><circle cx="0" cy="0" r="22" fill="#356ec2" /><circle cx="0" cy="0" r="20" fill="#fff9eb" /><circle cx="0" cy="0" r="18.5" fill="#356ec2" /><path fill="#fff9eb" d="M-13 -3V-6Q-13 -10 -9 -10H9Q13 -10 13 -6V-3H2V1H-2V-3Z M-13 -1H-4V3H4V-1H13V10H-13Z" /></g></g>
       <g fontSize="9.5"><text x="50" y="120">Adopted</text><text x="100" y="96">10 miles</text><text x="150" y="120">First find</text></g>
       <path fill="#ffcd30" d="M100 102Q100 112 108 112Q100 112 100 121Q100 112 92 112Q100 112 100 102"/>
       <text x="100" y="146" fontSize="18">{count===1?"1 badge":count+" badges"}</text>
       <text x="100" y="164" fontSize="10">{earned?(found?"10 miles earned":"Next up · First find"):miles+" / 10 miles"}</text>
       <rect x="62" y="173" width="76" height="4" fill="#d3e6df"/><rect x="62" y="173" width={76*count/3} height="4" fill="#36bfaf"/>
     </>}
     {[0,1,2].map(i=><circle key={i} cx={(close?76:89)+i*11} cy="188" r={i===page?3:2.4} fill={i===page?"#0a264f":"#b5c3c5"}/>)}
     {close&&<path d="M109 186l5 4 5-4" fill="none" stroke="#0a264f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>}
     <path d="M14 95l-5 5 5 5M186 95l5 5-5 5" stroke="#0a264f" fill="none" strokeWidth="2.4" strokeLinecap="round"/>
   </svg>
   <span className="sr-only" aria-live="polite">{title}, {page+1} of 3</span>
   {[-1,1].map(n=><button type="button" key={n} aria-label={n===1?"Next passport page":"Previous passport page"}
     style={{position:"absolute",inset:n===1?"0 0 0 50%":"0 50% 0 0",width:"50%",height:"100%",background:"transparent",border:0}}
     onPointerDown={e=>{handled.current=false;start.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
     onPointerCancel={()=>{start.current=null}}
     onPointerUp={e=>{
       const origin=start.current;
       start.current=null;
       if(!origin)return;
       const dx=origin.x-e.clientX,dy=e.clientY-origin.y;
       if(close&&dy>32&&dy>Math.abs(dx)){handled.current=true;close();}
       else if(Math.abs(dx)>20&&Math.abs(dx)>Math.abs(dy)){handled.current=true;move(Math.sign(dx));}
     }}
     onClick={e=>{if(!handled.current||!e.detail)move(n);handled.current=false}}/> )}
   {close&&<button type="button" aria-label="Back to room" title="Back to room · Swipe down" onClick={close} style={{position:"absolute",left:"34%",bottom:0,width:"32%",height:"12%",background:"transparent",border:0}}/>}
 </div>;
}
