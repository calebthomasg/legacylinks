import test from 'node:test';
import assert from 'node:assert/strict';
import {MOMENT_TRACKS,momentTrack,momentTrackCredit,parseMemoryMoment} from '../lib/moments/catalog.ts';
test('seven licensed options and a silent option have unique ids and display names',()=>{
 const songs=MOMENT_TRACKS.filter(t=>t.src);
 assert.equal(songs.length,7);assert.equal(MOMENT_TRACKS.length,8);
 assert.equal(new Set(MOMENT_TRACKS.map(t=>t.id)).size,8);
 assert.equal(new Set(MOMENT_TRACKS.map(t=>t.title)).size,8);
 for(const t of songs){assert.equal(t.src,'/api/moments/soundtrack/'+t.id);assert.ok(t.artist&&t.originalTitle&&t.originalFile&&t.seconds>100);assert.equal(momentTrackCredit(t.id),t.originalTitle+' — '+t.artist);assert.notEqual(t.title,t.originalTitle);}
});
test('existing saved track IDs resolve to the replacement tracks without changing record versions',()=>{
 const names={'first-light':'Quiet Mornings','golden-afternoons':'Days Gone By','always-with-us':'A Lifetime of Love'};
 for(const [id,title] of Object.entries(names)){assert.equal(momentTrack(id).title,title);const saved=parseMemoryMoment({scope:'person',subjectId:'test',name:'Family',version:3,trackId:id,photos:[]});assert.equal(saved.trackId,id);assert.equal(saved.version,3);}
 assert.equal(momentTrack('none').src,null);assert.equal(momentTrackCredit('none'),null);
});
