#include <cassert>
#include <stdint.h>
#include "../firmware/TrailheadFirstBoot/ScreenPower.h"
int main(){
 ScreenPower p;
 p.begin(true,0);
 assert(!p.sampleButton(true,1000)); // held during startup
 assert(!p.sampleButton(false,1010));assert(!p.sampleButton(false,1045));
 assert(!p.sampleButton(true,1100));assert(!p.sampleButton(false,1110)); // bounce
 assert(!p.sampleButton(true,1120));assert(!p.sampleButton(true,1154));
 assert(p.sampleButton(true,1155));assert(!p.sampleButton(true,4000));
 assert(p.setAwake(false,4000));assert(!p.acceptTouch(4001,true,1));
 assert(!p.sampleButton(false,4100));assert(!p.sampleButton(false,4135));
 assert(!p.sampleButton(true,4200));assert(p.sampleButton(true,4235));
 assert(p.setAwake(true,4235));assert(!p.acceptTouch(4240,true,1));
 assert(!p.acceptTouch(4500,false,0)); // no fresh frame is not a release
 assert(p.acceptTouch(4510,true,0));assert(p.acceptTouch(4520,true,1));
 assert(!p.setAwake(true,4530)); // alarm when already on doesn't disturb touch
 assert(p.setAwake(false,4600));assert(!p.acceptTouch(4610,true,0));
 assert(p.setAwake(true,4700)); // alarm wakes display without button
 assert(!p.acceptTouch(4710,true,0));assert(p.acceptTouch(4880,false,0));
 ScreenPower wrap;wrap.begin(false,UINT32_MAX-40);
 assert(!wrap.sampleButton(true,UINT32_MAX-20));assert(wrap.sampleButton(true,15));
 assert(wrap.setAwake(false,16));assert(wrap.setAwake(true,UINT32_MAX-50));
 assert(!wrap.acceptTouch(100,false,0));assert(wrap.acceptTouch(130,false,0));
}
