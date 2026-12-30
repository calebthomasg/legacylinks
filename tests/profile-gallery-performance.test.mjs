import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {lifeEventTitle,upsertLifeEvent} from "../utils/people/lifeEvents.mjs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("Marriage with date and blank optional title is not discarded",()=>{
 assert.equal(lifeEventTitle("marriage",""),"Marriage");
 assert.equal(lifeEventTitle("marriage","Our wedding"),"Our wedding");
 assert.equal(lifeEventTitle("custom","  "),"");
});
test("Saved events update without duplicates and preserve undated events",()=>{
 const existing=[{id:"a",event_date:null},{id:"b",event_date:"2021-01-01"}];
 const updated=upsertLifeEvent(existing,{id:"a",event_date:"2023-01-01"});
 assert.deepEqual(updated.map(x=>x.id),["a","b"]);
 assert.equal(upsertLifeEvent(updated,{id:"c",event_date:null}).length,3);
});
test("Grid uses protected thumbnail URLs, lazy images, bounded pages, and deferred videos",()=>{
 const page=read("app/profile/gallery/page.tsx");
 assert.match(page,/\.range\(/);
 assert.match(page,/loading="lazy"/);
 assert.match(page,/thumbnailUrl\(user.id,"journal-images"/);
 assert.match(page,/<DeferredVideo/);
 const route=read("app/api/media/thumbnail/route.ts");
 assert.match(route,/user.id !== viewer/);
 assert.match(route,/storage.download\(path\)/);
 assert.match(route,/private, max-age=300/);
 assert.doesNotMatch(route,/service_role/);
});
test("Event flow confirms the persisted row before updating the timeline",()=>{
 const form=read("components/people/PersonProfileEditor.tsx");
 assert.match(form,/lifeEventTitle\(eventForm.event_type,eventForm.title\)/);
 assert.match(form,/query.select\("id,event_type,title,event_date,event_place,description"\).single\(\)/);
 assert.match(form,/CustomEvent\("legacylink:life-event"/);
 assert.match(read("components/people/MilestonesTimeline.tsx"),/Date unknown/);
});
