#pragma once
#include <stdint.h>
#include <time.h>
namespace dialClock {
struct Alarm {
  uint16_t minute;
  uint8_t days, enabled;
  int32_t lastDay;
  bool fire(const tm &t) {
    int day=t.tm_year*400+t.tm_yday;
    if(!enabled || day==lastDay || t.tm_hour*60+t.tm_min!=minute ||
       (days && !(days & (1<<t.tm_wday)))) return false;
    lastDay=day;
    if(!days) enabled=0;
    return true;
  }
};
struct Watch {
  int64_t start=0, saved=0;
  bool running=false;
  int64_t elapsed(int64_t now) const {return saved+(running?now-start:0);}
  void toggle(int64_t now){saved=elapsed(now);start=now;running=!running;}
};
enum Rule {Fixed,US,Europe,Australia};
struct City {const char *name;int minutes;Rule rule;};
constexpr City cities[]={
  {"Dallas",-360,US},{"New York",-300,US},{"Los Angeles",-480,US},{"London",0,Europe},
  {"Tokyo",540,Fixed},{"Anchorage",-540,US},{"Chicago",-360,US},{"Denver",-420,US},
  {"Honolulu",-600,Fixed},{"Phoenix",-420,Fixed},{"Toronto",-300,US},{"Vancouver",-480,US},
  {"Mexico City",-360,Fixed},{"Sao Paulo",-180,Fixed},{"Paris",60,Europe},{"Berlin",60,Europe},
  {"Rome",60,Europe},{"Madrid",60,Europe},{"Athens",120,Europe},{"Dubai",240,Fixed},
  {"Delhi",330,Fixed},{"Hong Kong",480,Fixed},{"Singapore",480,Fixed},{"Seoul",540,Fixed},
  {"Sydney",600,Australia},{"Brisbane",600,Fixed},{"Nairobi",180,Fixed},{"UTC",0,Fixed}
};
constexpr int cityCount=sizeof cities/sizeof cities[0];
static_assert(cityCount<=32,"City bit mask full");
// Use the local standard-time calendar for US and Australian boundaries.
// Europe switches at 01:00 UTC. Never change the process-wide TZ.
inline int offset(City c,time_t utc){
  if(c.rule==Fixed)return c.minutes;
  time_t base=utc+(c.rule==Europe?0:c.minutes*60);
  tm t{};gmtime_r(&base,&t);
  int m=t.tm_mon+1, sunday=t.tm_mday-t.tm_wday;
  auto reached=[&](int earliest,int hour){
    return sunday>=earliest && (t.tm_wday!=0 || t.tm_hour>=hour);
  };
  bool dst=false;
  if(c.rule==US)dst=(m>3&&m<11)||(m==3&&reached(8,2))||(m==11&&!reached(1,1));
  if(c.rule==Europe)dst=(m>3&&m<10)||(m==3&&reached(25,1))||(m==10&&!reached(25,1));
  if(c.rule==Australia)dst=m>10||m<4||(m==10&&reached(1,2))||(m==4&&!reached(1,2));
  return c.minutes+(dst?60:0);
}
inline int dayDelta(const tm &a,const tm &b){
  if(a.tm_year!=b.tm_year)return a.tm_year>b.tm_year?1:-1;
  return a.tm_yday-b.tm_yday;
}
}
