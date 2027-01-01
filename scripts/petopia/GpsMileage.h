#pragma once
#include <stdint.h>
#include <math.h>

namespace petopia::travel {
// Pass one sample per new position sentence. The clock is monotonic milliseconds.
// Ground speed is in m/s, not the knots supplied by typical NMEA receivers.
struct Fix {
  double latitude, longitude, speed, hdop;
  uint32_t time, age;
  bool valid;
};

class GpsMileage {
  Fix anchor{}, last{};
  bool anchored=false, seen=false;
  double total=0;
  uint32_t credited=0;

  static double distance(const Fix& a,const Fix& b){
    constexpr double rad=3.141592653589793/180;
    const double x=sin((b.latitude-a.latitude)*rad/2);
    const double y=sin((b.longitude-a.longitude)*rad/2);
    const double h=x*x+cos(a.latitude*rad)*cos(b.latitude*rad)*y*y;
    return 12742000*asin(sqrt(h>1?1:h));
  }
  static bool usable(const Fix& f){
    return f.valid && f.age<3500 && isfinite(f.latitude) && fabs(f.latitude)<=90 &&
      isfinite(f.longitude) && fabs(f.longitude)<=180 && isfinite(f.hdop) &&
      f.hdop>0 && f.hdop<=2.5 && isfinite(f.speed) && f.speed>=0 && f.speed<=6;
  }
 public:
  // Break the track on pause, lost fix, or unreliable reception. Preserve fractions.
  void interrupt(){anchored=false;}
  uint32_t sample(const Fix& f){
    if(!usable(f)){interrupt();return 0;}
    const uint32_t gap=f.time-last.time;
    if(seen && (!gap || gap>0x7fffffffU))return 0;
    seen=true;
    if(!anchored || gap>=3500 || f.speed<0.5){
      last=anchor=f;anchored=true;return 0;
    }
    const double step=distance(last,f);
    // Never join either side of a teleport. A new trustworthy fix starts a leg.
    if(!isfinite(step)||step>6.0*gap/1000+2){interrupt();return 0;}
    last=f;
    const double meters=distance(anchor,f);
    if(meters<4.75)return 0;
    const double seconds=uint32_t(f.time-anchor.time)/1000.0;
    anchor=f;
    if(seconds<=0 || meters>seconds*6.0 || meters<seconds*0.4)return 0;
    total+=meters;
    const auto rounded=uint32_t(total+0.5);
    const auto delta=rounded-credited;
    credited=rounded;
    return delta;
  }
};
}
