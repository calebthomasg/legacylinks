import test from "node:test";
import assert from "node:assert/strict";
import {faceRect} from "../lib/gallery/faceRect.ts";
test("normalized face geometry is independent of drag direction",()=>assert.deepEqual(faceRect(.7,.8,.2,.3),{x:.2,y:.3,width:.5,height:.5}));
test("face frames cannot leave photo bounds",()=>{for(const input of [[-2,-3,2,3],[1,1,1,1],[.99,.98,.995,.99],[.5,.5,.5,.5]]){const r=faceRect(...input);assert.ok(r.x>=0&&r.y>=0&&r.width>=.015&&r.height>=.015&&r.x+r.width<=1.00000001&&r.y+r.height<=1.00000001);}});
