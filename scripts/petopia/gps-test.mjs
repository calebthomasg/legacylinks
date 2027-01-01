import assert from "node:assert/strict";
export function checkGps(module){
 const gps=new WebAssembly.Instance(module,{}).exports;
 gps._initialize();
 let t=0;
 const fix=(north,speed=1.5,quality=1.1,age=0,valid=1,dt=1000)=>gps.sample(
   33+north*180/(Math.PI*6371000),-97,speed,quality,t+=dt,age,valid);
 let meters=0;
 for(let i=0;i<645;i++)meters+=fix(i*1.5);
 assert.equal(meters,966);
 gps.reset();
 for(let i=0;i<120;i++)assert.equal(fix(4*Math.sin(i),0.08),0);
 gps.reset();
 fix(0);assert.equal(fix(5,1,1,0,1,0),0);
 assert.equal(fix(1000),0);assert.equal(fix(3),0);
 assert.equal(fix(8),5);
 assert.equal(fix(13,1,3),0);assert.equal(fix(25),0);
 assert.equal(fix(30,1,1,3500),0);assert.equal(fix(42),0);
 assert.equal(fix(47,1,1,0,0),0);assert.equal(fix(64),0);
 assert.equal(fix(69,1,1,0,1,4000),0);
 assert.equal(fix(74,22),0);assert.equal(fix(82),0);
 assert.equal(fix(NaN),0);assert.equal(fix(91),0);
 gps.interrupt();assert.equal(fix(95),0);assert.equal(fix(100),5);
 gps.reset();
 fix(0);assert.equal(fix(5),5);assert.equal(fix(0),5);
 console.log("GPS passed: 966 m, stationary drift, duplicates, jumps, HDOP, stale/lost fixes, gaps, speed, invalid data, pause, reversal");
}
