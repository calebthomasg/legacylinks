import assert from "node:assert/strict";
import {makePanel} from "./runtime.mjs";
// Same taps, RNG seed and timer steps as the host LVGL regression run.
export function smoke(module,pack){
 for(const saved of [false,true]){
   const record=new Uint8Array(38);
   record.set([1,1,0,0,0,0,0,0,0,0,4,3,5,1,70,105,103]);
   const panel=makePanel(module,pack,{seed:42,record:saved?record:null});
   const {api,pet,gear,advance}=panel;
   const tap=(x,y)=>{api.pointerEvent(1,x,y);advance(80);api.pointerEvent(0,x,y);advance(400)};
   const frames=[];
   function snapshot(){
     assert.equal(api.status(),0);
     let hash=2166136261;
     for(const pixel of panel.pixels)hash=Math.imul(hash^pixel,16777619);
     frames.push((hash>>>0).toString(16).padStart(8,"0"));
   }
   advance(100);snapshot();tap(235,188);
   if(!saved){
     advance(2000);snapshot();
     for(let i=0;i<10;i++)tap(430,240);
     snapshot();tap(430,240);tap(240,390);tap(309,399);snapshot();
     for(let i=0;i<3;i++)tap(430,240);
     tap(240,360);tap(430,240);
   }
   assert.equal(pet[0],1);assert.equal(pet[13],1);
   snapshot();tap(215,357);advance(400);snapshot();tap(390,140);tap(350,55);snapshot();
   tap(305,420);snapshot();assert.equal(gear[0],1);
   tap(145,173);snapshot();tap(310,388);advance(3200);snapshot();assert.equal(pet[13],0);
   const expected=(saved?"6e2292b0 64dd94f8 cd86b1dd 05ca154a 5c004b94 58718d1a 667a055b":"b99619f8 05fa2b63 fecce778 51b78719 b136cd17 e39d91dc 35882696 ff621d35 21ed07e2 9f545362").split(" ");
   assert.deepEqual(frames,expected);
   const restored=makePanel(module,pack,{record:pet.slice(),look:gear.slice(),seed:43,direct:true});
   restored.advance(100);
   assert.deepEqual(restored.pet,pet);assert.deepEqual(restored.gear,gear);
   assert.equal(restored.api.status(),0);
   if(saved){
     const before=pet.slice(),look=gear.slice();
     const info={number:"LL-PET-000001",adopted:"Dec 28, 2026",days:4,discovery:"Dec 29, 2026"};
     panel.passport(info);advance(200);
     tap(415,274);assert.equal(api.passportPage(),1);snapshot();
     tap(438,240);assert.equal(api.passportPage(),2);snapshot();
     tap(438,240);assert.equal(api.passportPage(),3);snapshot();
     panel.passport({...info,discovery:null});advance(400);snapshot();
     panel.passport({...info,meters:16093});advance(400);snapshot();
     panel.passport({...info,meters:16094});advance(400);snapshot();
     tap(42,240);assert.equal(api.passportPage(),2);snapshot();
     assert.deepEqual(frames.slice(expected.length),["ce10a3fe","84fa5d78","85329544","823fb243","03d2e9cd","5d8579cf","5059bb86"]);
     console.log("Petopia passport frames",frames.splice(expected.length).join(" "));
     tap(270,451);assert.equal(api.passportPage(),0);
     panel.passport(info,true);advance(100);assert.equal(api.passportPage(),1);
     function swipe(x,y){
       api.pointerEvent(1,240,225);advance(100);api.pointerEvent(1,x,y);advance(100);
       api.pointerEvent(0,x,y);advance(400);
     }
     swipe(410,225);assert.equal(api.passportPage(),3);
     swipe(70,225);assert.equal(api.passportPage(),1);
     swipe(240,350);assert.equal(api.passportPage(),0);
     assert.deepEqual(pet,before);assert.deepEqual(gear,look);
     const colors=[[358,90],[404,145],[427,207],[427,272],[404,335]];
     const decorate=(bed,color)=>{tap(415,206);tap(415,bed?274:206);tap(...colors[color]);};
     decorate(false,2);api.failSaves(1);tap(348,410);
     assert.deepEqual([...panel.home],[0,0]);api.failSaves(0);tap(132,410);
     tap(415,274);tap(...colors[3]);tap(132,410);tap(200,240);
     assert.deepEqual([...panel.home],[0,0]);
     for(let i=0;i<5;i++)for(let j=0;j<5;j++){
       const prior=panel.home.slice();
       decorate(false,i);assert.deepEqual(panel.home,prior);tap(348,410);
       assert.deepEqual([...panel.home],[i,prior[1]]);
       decorate(true,j);assert.deepEqual([...panel.home],[i,prior[1]]);tap(348,410);
       assert.deepEqual([...panel.home],[i,j]);assert.equal(api.status(),0);
     }
     assert.deepEqual(pet,before);assert.deepEqual(gear,look);
     tap(391,138);assert.equal(api.status(),1);
     const shortcut=(x,y)=>{
       restored.api.pointerEvent(1,x,y);restored.advance(80);
       restored.api.pointerEvent(0,x,y);restored.advance(400);
     };
     shortcut(391,342);restored.advance(400);
     shortcut(390,140);shortcut(350,55);shortcut(305,420);
     assert.equal(restored.gear[0],2);
     assert.deepEqual(restored.pet,before);
     const desk=makePanel(module,pack,{desktop:true,direct:true,record,seed:42});
     const scene=()=>new Int32Array(desk.api.memory.buffer,desk.api.sceneState(),64);
     const click=(x,y)=>{
       desk.api.pointerEvent(1,x,y);desk.advance(80);desk.api.pointerEvent(0,x,y);desk.advance(400);
     };
     desk.advance(100);desk.passport(info);desk.advance(200);
     assert.equal(desk.pixels.length,854*480);
     assert.equal(scene()[0],1);click(798,274);assert.equal(scene()[0],8);assert.equal(desk.api.passportPage(),1);assert.equal(desk.pixels.length,480*480);
     click(270,451);click(293,173);assert.equal(scene()[0],7);click(310,388);assert.equal(scene()[0],6);desk.advance(3200);
     assert.equal(desk.pet[13],0);
     click(798,206);
     for(const category of [206,274]){
       click(798,category);assert.equal(scene()[0],category===206?3:4);click(798,376);click(316,92);
       assert.deepEqual([...desk.home],[0,0]);
     }
     click(200,240);
     for(let i=0;i<5;i++)for(let j=0;j<5;j++){
       click(798,206);click(798,206);click(798,104+68*i);click(408,92);
       click(798,206);click(798,274);click(798,104+68*j);click(408,92);
       assert.deepEqual([...desk.home],[i,j]);assert.deepEqual([...scene().slice(5,7)],[i,j]);
     }
     click(798,342);desk.advance(400);click(798,138);click(516,55);assert.equal(scene()[20],0);click(471,420);
     assert.equal(desk.gear[0],1);assert.equal(desk.api.status(),0);
     const round=makePanel(module,pack,{direct:true,record:desk.pet,home:desk.home,look:desk.gear,seed:42});
     round.advance(100);assert.equal(round.pixels.length,480*480);
     assert.deepEqual(round.home,desk.home);assert.deepEqual(round.gear,desk.gear);assert.deepEqual(round.pet,desk.pet);
     console.log("Desktop passed wide layouts, feeding, wardrobe, passport and round restore");
     console.log("Petopia Home passed 25 combinations and failed-save recovery");
   }
   console.log("Petopia frames",frames.join(" "),frames.filter((h,i)=>h===expected[i]).length+"/"+frames.length);
 }
}
