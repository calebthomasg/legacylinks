import assert from "node:assert/strict";import test from "node:test";import {recommendRecord,historyLabels} from "../lib/family/reconciliationReview.ts";
const a={id:"a",created_at:"2026-11-28T13:05:45Z"},b={id:"b",created_at:"2026-11-28T13:05:49Z"};
const h={complete:true,relationships:1,milestones:0,memories:0,documents:0,photos:0,chats:0,memorials:0,aliases:0,hasNotes:false,hasBirthday:false};
test("prefer a record that has a chat association",()=>{assert.equal(recommendRecord([a,b],{a:h,b:{...h,chats:1}})?.id,"b");assert.match(recommendRecord([a,b],{a:h,b:{...h,chats:1}})?.reason??"",/chat/);});
test("equal record histories prefer earlier record",()=>assert.equal(recommendRecord([b,a],{a:h,b:h})?.id,"a"));
test("do not recommend when history could not be checked",()=>assert.equal(recommendRecord([a,b],{a:h,b:{...h,complete:false}}),null));
test("human-readable count for selected record",()=>assert.deepEqual(historyLabels({...h,chats:1,memories:2}),["1 relationship","2 tagged memories","1 chat association"]));