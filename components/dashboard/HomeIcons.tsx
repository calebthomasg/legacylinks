import type {SVGProps} from "react";
import {wireframeIcons} from "./wireframeIcons";
export type HomeIconName="photo"|"video"|"smile"|"heart"|"like"|"journal"|"user"|"device"|"badge"|"chat"|"trail"|"chevron"|"sparkle"|"close";
const paths:Record<HomeIconName,React.ReactNode>={
 photo:<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m3 17 5-5 4 4 4-5 5 6"/></>,
 video:<><rect x="2" y="4" width="14" height="16" rx="2"/><path d="m16 9 6-4v14l-6-4z"/></>,
 smile:<><circle cx="12" cy="12" r="9"/><path d="M8 14c2 3 6 3 8 0"/><path d="M8 9h.01M16 9h.01"/></>,
 heart:<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>,
 like:<><path d="M7 10 12 3c1-1 3 0 3 2l-1 5h5a2 2 0 0 1 2 2l-1.6 7A2 2 0 0 1 17.5 21H7Z"/><rect x="2" y="10" width="5" height="11" rx="1"/></>,
 journal:<><rect x="5" y="2" width="16" height="19" rx="2"/><path d="M2 7h6M2 12h6M2 17h6M11 7h6M11 11h6"/></>,
 user:<><circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
 device:<><rect x="4" y="3" width="16" height="14" rx="2"/><path d="M2 21h20M9 17v4m6-4v4"/></>,
 badge:<><circle cx="12" cy="9" r="6"/><path d="m8 14-3 8 7-4 7 4-3-8M12 6v6m-3-3h6"/></>,
 chat:<path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4-.8L3 21l1.4-4.9a9 9 0 1 1 16.6-4.6Z"/>,
 trail:<><path d="m3 19 7-13 4 7 3-4 5 10z"/><path d="m8 10 2 2 2-2"/></>,
 chevron:<path d="m9 5 7 7-7 7"/>,
 sparkle:<><path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5Z"/></>,
 close:<path d="m6 6 12 12M18 6 6 18"/>
};
export function HomeIcon({name,filled=false,interiorColor,...props}:{name:HomeIconName;filled?:boolean;interiorColor?:string}&SVGProps<SVGSVGElement>){
 if(name==="chat")return <img src="/images/dashboard/family-chat-icon.svg" width={28} height={20} alt="" aria-hidden="true" className={props.className??"home-icon home-chat-icon"}/>;
 const exact=wireframeIcons[name as keyof typeof wireframeIcons];
 if(exact)return <svg viewBox={exact.viewBox} fill="currentColor" aria-hidden="true" className="home-icon" {...props}>{exact.paths.flatMap((p,i)=>filled&&(name==="heart"||name==="like")?(interiorColor?[<path key={i+"-interior"} d={p.subpaths[0]} fill={interiorColor}/>,<path key={i+"-outline"} d={p.d} fillRule={p.rule as "evenodd"|"nonzero"}/>]:[<path key={i} d={p.subpaths[0]}/>]):[<path key={i} d={p.d} fillRule={p.rule as "evenodd"|"nonzero"}/>])}</svg>;
 return <svg viewBox="0 0 24 24" fill={filled?"currentColor":"none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="home-icon" {...props}>{paths[name]}</svg>;
}
export function ComposerIcon({name}:{name:"video"|"photo"|"smile"}){return <span aria-hidden="true" className={`composer-art composer-art-${name}`}/>;}
