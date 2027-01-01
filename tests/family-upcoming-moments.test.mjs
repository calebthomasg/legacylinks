import test from 'node:test';
import assert from 'node:assert/strict';
import {upcomingDates} from '../lib/home/dashboard.ts';
const today='2026-12-30';
const person=(id,account=null,birth='1990-01-02',extra={})=>({id,linked_user_id:account,first_name:'Local',last_name:'Person',display_name:null,birth_date:birth,death_date:null,is_living:true,profile_photo_path:null,cover_photo_path:null,cover_photo_position_x:null,cover_photo_position_y:null,...extra});
const shared=(id,month=1,day=4)=>({account_id:id,display_name:'Connected Person',birth_month:month,birth_day:day});
test('incoming connection appears with no local record or birth year',()=>{const result=upcomingDates([],[],today,[shared('member')]);assert.equal(result.length,1);assert.equal(result[0].date,'2027-01-04');assert.equal(result[0].personId,null);});
test('confirmed self-reported month/day wins and duplicate linked records collapse',()=>{const result=upcomingDates([person('local','member'),person('dup','member')],[],today,[shared('member')]);assert.equal(result.length,1);assert.equal(result[0].personId,'local');assert.equal(result[0].date,'2027-01-04');assert.equal(result[0].label,'Connected Person’s birthday');});
test('missing shared birthday preserves manually entered dates',()=>{const result=upcomingDates([person('local','member')],[],today);assert.equal(result[0].date,'2027-01-02');});
test('unlinked people are preserved; no fuzzy identity merge',()=>{assert.equal(upcomingDates([person('local')],[],today,[shared('member')]).length,2);});
test('manual memorials and anniversaries are retained',()=>{const p=person('local',null,null,{is_living:false,death_date:'2020-01-03'});const result=upcomingDates([p],[{id:'event',person_id:'local',event_type:'marriage',title:'Marriage',event_date:'1990-01-04'}],today);assert.deepEqual(result.map(x=>x.kind),['remembrance','anniversary']);});
test('invalid month/day is ignored',()=>{assert.equal(upcomingDates([],[],today,[shared('member',2,30)]).length,0);});
test('confirmed living member does not appear as a memorial due to stale local data',()=>{const p=person('local','member',null,{is_living:false,death_date:'2020-01-02'});assert.deepEqual(upcomingDates([p],[],today,[shared('member')]).map(x=>x.kind),['birthday']);});

test('deceased loved ones retain birthdays alongside remembrance dates',()=>{const p=person('local',null,'1960-01-02',{is_living:false,death_date:'2020-01-03'});const result=upcomingDates([p],[],today);assert.deepEqual(result.map(x=>x.kind),['birthday','remembrance']);assert.equal(result[0].date,'2027-01-02');});

test('unlinked confirmed birthday carries account id for the slideshow',()=>{assert.equal(upcomingDates([],[],today,[shared('member')])[0].accountId,'member');});

test('legacy birthday and remembrance have distinct respectful labels',()=>{const p=person('local',null,'1960-01-02',{is_living:false,death_date:'2020-01-03'});const result=upcomingDates([p],[],today);assert.equal(result[0].label,'Remembering Local Person on their birthday');assert.equal(result[1].label,'Remembering Local Person');});
