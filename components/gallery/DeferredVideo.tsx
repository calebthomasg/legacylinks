"use client";
import {useState} from "react";
export default function DeferredVideo({src,className=""}:{src:string;className?:string}){
 const [opened,setOpened]=useState(false);
 return opened?<video src={src} controls playsInline autoPlay preload="none" className={className}/>:<button type="button" onClick={()=>setOpened(true)} className={className+" grid place-items-center bg-sand text-night-sky font-semibold"} aria-label="Play video">▶ Play video</button>;
}
