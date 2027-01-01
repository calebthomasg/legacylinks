// Simulator boundary for the portable firmware distance filter.
#include "GpsMileage.h"
static petopia::travel::GpsMileage tracker;
extern "C" {
void reset(){tracker={};}
void interrupt(){tracker.interrupt();}
uint32_t sample(double lat,double lon,double speed,double hdop,uint32_t time,uint32_t age,int valid){
  return tracker.sample({lat,lon,speed,hdop,time,age,valid!=0});
}
}
