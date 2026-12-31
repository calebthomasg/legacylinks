import test from 'node:test';
import assert from 'node:assert/strict';
import {containRegion,exportMime,EXPORT_WIDTH,EXPORT_HEIGHT} from '../lib/moments/exportGeometry.ts';
import {sharePath,parsePublicShare} from '../lib/moments/shareTypes.ts';
test('portrait and landscape frames fit without cropping',()=>{
 for(const [w,h] of [[600,1200],[1200,600],[720,720],[4000,1000]])for(const scale of [.9,1]){
  const r=containRegion(w,h,EXPORT_WIDTH,EXPORT_HEIGHT,scale);
  assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=EXPORT_WIDTH+1e-6&&r.y+r.height<=EXPORT_HEIGHT+1e-6);assert.ok(Math.abs(r.width/r.height-w/h)<1e-9);
 }
});
test('prioritize MP4, fall back to WebM, or decline unsupported browsers',()=>{
 assert.match(exportMime(()=>true,true),/^video\/mp4/);
 assert.match(exportMime(t=>t.startsWith('video/webm'),true),/^video\/webm/);
 assert.equal(exportMime(()=>false,false),null);
});
test('each export owns its separate video and poster paths',()=>{
 assert.equal(sharePath('owner','id','mp4'),'owner/id/video.mp4');
 assert.equal(sharePath('owner','id','jpg'),'owner/id/poster.jpg');
});
test('reject incomplete share metadata and unknown video media types',()=>{
 const good={id:'e1bbd9d0-2fff-4ccc-8abc-056abf44aa09',title:'Family memory',mime:'video/mp4',videoUrl:'https://example.test/video',posterUrl:'https://example.test/poster',expiresAt:'2027-12-31'};
 assert.deepEqual(parsePublicShare(good),good);
 assert.equal(parsePublicShare({...good,mime:'text/html'}),null);
 assert.equal(parsePublicShare({...good,id:'guess'}),null);
 assert.equal(parsePublicShare({...good,videoUrl:null}),null);
});
