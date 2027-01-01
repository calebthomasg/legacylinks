import test from 'node:test';
import assert from 'node:assert/strict';
import {cropRect,dragCrop,zoomCrop,normalizeCrop,DEFAULT_PHOTO_CROP} from '../utils/images/photoCrop.ts';
test('portrait and landscape center-crop to a square without cutting beyond the source',()=>{assert.deepEqual(cropRect(600,1200,DEFAULT_PHOTO_CROP),{x:0,y:300,edge:600});assert.deepEqual(cropRect(1200,600,DEFAULT_PHOTO_CROP),{x:300,y:0,edge:600});});
test('drag repositions the source beneath the frame and clamps at edges',()=>{const c=dragCrop(1200,600,DEFAULT_PHOTO_CROP,150,0,300);assert.equal(c.x,0);assert.equal(cropRect(1200,600,c).x,0);assert.equal(dragCrop(1200,600,c,-1000,0,300).x,1);});
test('zoom preserves the centered focal point',()=>{const start={x:.4,y:.7,zoom:2},a=cropRect(1600,1000,start),c=zoomCrop(1600,1000,start,3),b=cropRect(1600,1000,c);assert.ok(Math.abs(a.x+a.edge/2-b.x-b.edge/2)<1e-9);assert.ok(Math.abs(a.y+a.edge/2-b.y-b.edge/2)<1e-9);});
test('all extreme slider settings stay within source borders',()=>{for(const [w,h] of [[600,1200],[1200,600],[800,800]])for(const x of [0,.5,1])for(const y of [0,.5,1])for(const zoom of [1,2,4]){const r=cropRect(w,h,{x,y,zoom});assert.ok(r.x>=0&&r.y>=0&&r.x+r.edge<=w+1e-8&&r.y+r.edge<=h+1e-8);}});
test('invalid inputs are sanitized instead of generating a broken crop',()=>{assert.deepEqual(normalizeCrop({x:NaN,y:-2,zoom:10}),{x:.5,y:0,zoom:4});assert.throws(()=>cropRect(0,0,DEFAULT_PHOTO_CROP));});
