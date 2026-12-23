#include "../firmware/TrailheadFirstBoot/GpsReception.h"
#include <assert.h>
#include <stdio.h>
using namespace gpsReception;
static Kind feed(Monitor &m,const char *body,uint32_t now){
 char line[160];command(line,sizeof(line),body);return m.ingest(line,now);
}
int main(){
 Monitor m;m.reset(100);
 assert(!m.reading(100).known);
 assert(feed(m,"GPGGA,123519,,,,,0,00,99.99,,,,,,",200)==GGA);
 assert(m.quality==0&&m.used==0);
 assert(feed(m,"GPRMC,123519,V,,,,,,,,,,N",210)==RMC&&m.rmcActive==0);
 assert(feed(m,"GPGSA,A,1,,,,,,,,,,,,,99.9,99.9,99.9",220)==GSA&&m.fixMode==1);
 feed(m,"GPGSV,1,1,00",230);
 assert(m.reading(230).known&&m.reading(230).inView==0);
 feed(m,"GPGSV,2,1,06,01,45,120,30,02,35,100,15,03,20,270,,04,15,200,40",300);
 assert(m.reading(300).inView==0); // no mixing incomplete cycles
 feed(m,"GPGSV,2,2,06,05,25,010,50,06,35,180,00",310);
 auto r=m.reading(310);assert(r.inView==6&&r.measured==4&&r.count==4&&r.strongest[0].cn0==50&&r.strongest[1].cn0==40);
 feed(m,"GLGSV,1,1,02,65,10,010,25,66,50,040,36",320);
 assert(m.reading(320).inView==8&&m.reading(320).measured==6);
 feed(m,"GNGSV,1,1,01,07,40,100,45",330);
 assert(m.reading(330).inView==1&&m.reading(330).measured==1); // combined talker does not double count
 assert(!m.reading(16000).known);
 unsigned b=m.bad;assert(m.ingest("$GPGSV,1,1,00*00",400)==OTHER&&m.bad==b+1);
 feed(m,"PMTK001,314,3",410);feed(m,"PMTK001,220,2",420);
 assert(m.ack314==3&&m.ack220==2);
 m.reset(500);feed(m,"GPGSV,2,2,06,05,25,010,50",510);assert(!m.reading(510).known&&m.parseFailures==1);
 feed(m,"GPGSV,2,1,06,01,45,120,30",520);feed(m,"GPGSV,3,2,08,05,25,010,50",530);assert(!m.reading(530).known);
 feed(m,"GPGSV,1,1,01,01,45,120,",540);assert(m.reading(540).known&&m.reading(540).measured==0);
 feed(m,"GNGGA,123520,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,",550);assert(m.quality==1&&m.used==8);
 feed(m,"GNRMC,123520,A,4807.038,N,01131.000,E,0,0,010126,,,A",560);assert(m.rmcActive==1);
 feed(m,"GNGSA,A,3,01,02,03,04,05,06,07,08,,,,,1.5,0.9,1.2",570);assert(m.fixMode==3);
 assert(!fresh(true,m.ggaAt,5000,positionAge));
 char cmd[96];command(cmd,sizeof(cmd),"PMTK220,1000");assert(!strcmp(cmd,"$PMTK220,1000*1F"));assert(checksum(cmd));
 m.reset(0xfffffff0u);feed(m,"GPGSV,1,1,00",0xfffffff5u);assert(m.reading(20).known);
 puts("GPS reception tests passed");
}
