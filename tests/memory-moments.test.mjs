import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTimeline,slideIndexAt,SLIDE_PATTERN,DEFAULT_PHOTOS,MAX_PHOTOS} from '../lib/moments/timeline.ts';
test('the fixed rhythm repeats exactly',()=>{const t=makeTimeline(Array.from({length:18},(_,i)=>i));assert.deepEqual(t.slides.map(s=>s.seconds),[...SLIDE_PATTERN,...SLIDE_PATTERN]);assert.equal(t.photoSeconds,32);});
test('default 22 photos plus outro is 46 seconds',()=>{const t=makeTimeline(Array.from({length:DEFAULT_PHOTOS},(_,i)=>i));assert.equal(t.total,46);assert.equal(slideIndexAt(t,4),1);assert.equal(slideIndexAt(t,44),-1);});
test('no photos means no video; sparse galleries are not duplicated',()=>{assert.equal(makeTimeline([]).total,0);assert.equal(makeTimeline(['one']).total,6);});
test('reordered photos retain timing by position and max count is bounded',()=>{const t=makeTimeline(['b','a']);assert.deepEqual(t.slides.map(s=>[s.photo,s.seconds]),[['b',4],['a',2]]);assert.equal(makeTimeline(Array(100).fill('photo')).slides.length,MAX_PHOTOS);});
