#include "../firmware/TrailheadFirstBoot/ClockCore.h"
#include <cassert>
using namespace dialClock;
int main(){
  Alarm a{420,0,1,0};tm t{};t.tm_year=126;t.tm_hour=7;
  assert(a.fire(t)&&!a.enabled);
  a.enabled=1;a.days=62;assert(!a.fire(t));
  ++t.tm_yday;assert(!a.fire(t));t.tm_wday=1;assert(a.fire(t)&&a.enabled&&!a.fire(t));
  Watch w; w.toggle(4294967290LL);w.toggle(4294967300LL);
  assert(w.elapsed(5000000000LL)==10); w.toggle(5000000000LL);assert(w.elapsed(5000000010LL)==20);
  auto edge=[](int city,int month,int day,int hour,int before,int after){
    tm d{};d.tm_year=126;d.tm_mon=month-1;d.tm_mday=day;d.tm_hour=hour;
    time_t u=timegm(&d);assert(offset(cities[city],u-1)==before&&offset(cities[city],u)==after);
  };
  edge(0,3,8,8,-360,-300);edge(0,11,1,7,-300,-360);
  edge(3,3,29,1,0,60);edge(3,10,25,1,60,0);
  edge(24,4,4,16,660,600);edge(24,10,3,16,600,660);
  assert(offset(cities[20],0)==330);
  tm next{};next.tm_year=127;assert(dayDelta(next,t)==1&&dayDelta(t,next)==-1);
}
