import test from "node:test";
import assert from "node:assert/strict";
import {journalStats,nextOccurrence,upcomingDates,trophies} from "../lib/home/dashboard.ts";
test("counts entries and deduplicates streak days",()=>{
 const entries=["2026-12-29","2026-12-29","2026-12-28","2026-12-26"].map((entry_date,i)=>({id:String(i),title:"",entry_date,created_at:entry_date+"T00:00:00Z"}));
 const s=journalStats(entries,"2026-12-29");
 assert.equal(s.streak,2);assert.equal(s.weekDays,3);assert.equal(s.week.at(-1).count,2);
});
test("dates roll over and leap dates stay valid",()=>{
 assert.deepEqual(nextOccurrence("1990-01-01","2026-12-29"),{date:"2027-01-01",days:3});
 assert.equal(nextOccurrence("2000-02-29","2027-01-01").date,"2028-02-29");
 assert.equal(nextOccurrence("2027-01-01","2026-12-29"),null);
});
test("deceased relatives receive remembrance rather than birthday",()=>{
 const p={id:"1",first_name:"Test",last_name:"Relative",display_name:null,birth_date:"1950-12-30",death_date:"2020-12-31",is_living:false};
 const events=upcomingDates([p],[],"2026-12-29");
 assert.equal(events.length,1);assert.equal(events[0].kind,"remembrance");assert.equal(events[0].days,2);
});
test("earned trophies persist and thresholds use verified counts",()=>{
 const items=trophies({journal:10,photos:0,finds:4,connections:0},new Set(["first-photo"]));
 assert.equal(items.filter(i=>i.earned).length,4);
 assert.equal(items.find(i=>i.key==="five-finds").earned,false);
});

import {togglePreviewReaction} from "../lib/home/reactions.ts";
test("preview reactions fill, switch and toggle off without persisting",()=>{
 const initial={id:"preview",reaction:null,heartCount:0,likeCount:0};
 const heart=togglePreviewReaction(initial,"heart");
 assert.deepEqual(heart,{id:"preview",reaction:"heart",heartCount:1,likeCount:0});
 const like=togglePreviewReaction(heart,"like");
 assert.deepEqual(like,{id:"preview",reaction:"like",heartCount:0,likeCount:1});
 assert.deepEqual(togglePreviewReaction(like,"like"),initial);
 assert.equal(initial.reaction,null);
});

import {formatReactionCount} from "../lib/home/reactions.ts";
test("reaction labels stay compact for fixed count slots",()=>{
 assert.equal(formatReactionCount(0),"");
 assert.equal(formatReactionCount(1),"1");
 assert.equal(formatReactionCount(999),"999");
 assert.equal(formatReactionCount(1000),"1K");
 assert.equal(formatReactionCount(1000000),"1M");
});

import {HOME_STICKERS,validHomeStickers,homeStickerSrc} from "../lib/home/stickers.ts";
import {readFileSync} from "node:fs";
test("sticker selections are allowlisted and limited to four",()=>{
 assert.deepEqual(validHomeStickers(["party","https://example.com/x.svg","cool","../unsafe","fire","heart-eyes","eyes"]),["party","cool","fire","heart-eyes"]);
 assert.deepEqual(validHomeStickers(null),[]);
});
test("all sixteen actual SVGator stickers have isolated CSS animation and reduced motion support",()=>{
 assert.equal(HOME_STICKERS.length,16);
 for(const [key] of HOME_STICKERS){
  const svg=readFileSync(new URL("../public"+homeStickerSrc(key),import.meta.url),"utf8");
  assert.match(svg,/@keyframes/);
  assert.match(svg,/prefers-reduced-motion/);
  assert.doesNotMatch(svg,/<script\b|javascript:|<foreignObject\b|\b(?:href|src)=["']https?:/i);
  assert.ok(Buffer.byteLength(svg)<20_000);
 }
});

import {getSafeReturnPath,withReturnPath} from "../utils/auth/returnPath.ts";
test("login return paths preserve deep links and reject external destinations",()=>{
 assert.equal(getSafeReturnPath("/trailhead?cache=box-1"),"/trailhead?cache=box-1");
 assert.equal(getSafeReturnPath("/people/abc#photos"),"/people/abc#photos");
 for(const value of ["https://example.com","//example.com","/\\example.com","/a/..//example.com","/login?next=/dashboard",null])assert.equal(getSafeReturnPath(value),null);
 assert.equal(withReturnPath("/login","/journal/abc/edit"),"/login?next=%2Fjournal%2Fabc%2Fedit");
});
