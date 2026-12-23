#pragma once
#include "GpsReception.h"
#include <esp_bt.h>

static Adafruit_GPS gpsDiagnostic(&Wire);
static constexpr uint8_t gpsAddress=0x10;
static bool gpsDetected=false,gpsReceivedPositionSentence=false;
static uint32_t gpsProbeAt=0,gpsLastSentenceAt=0,gpsRenderAt=0;
static gpsReception::Monitor gpsMonitor;
static uint8_t gpsConfigStep=0;
static uint32_t gpsConfigAt=0,gpsRadioChangedAt=0,gpsFirstFixAt=0;
static bool gpsFirstFix=false;
static bool gpsRadioIsolation=false; // Temporary, never persisted.
static bool setGpsRadioIsolation(bool off);
static const char *gpsRadioError="";
static unsigned gpsPanel=0;
static lv_obj_t *gpsHeadline,*gpsCounts,*gpsChartNote,*gpsDetails,*gpsRadioText,*gpsRadioButtonText,*gpsRaw;
static lv_obj_t *gpsBars[10],*gpsBarValues[10];

static bool gpsBluetoothActive(){
#if defined(CONFIG_BT_ENABLED) && CONFIG_BT_ENABLED
 return esp_bt_controller_get_status()==ESP_BT_CONTROLLER_STATUS_ENABLED;
#else
 return false;
#endif
}
static bool gpsPositionFresh(uint32_t now){
 return gpsDetected&&gpsReceivedPositionSentence&&now-gpsLastSentenceAt<gpsReception::positionAge;
}
static void resetGpsDiagnostic(){
 gpsDetected=false;gpsReceivedPositionSentence=false;
 gpsProbeAt=millis()-1000;gpsMonitor.reset(millis());gpsConfigStep=0;
 gpsFirstFix=false;gpsRadioChangedAt=millis();
}
static lv_obj_t *gpsButton(const char *s,int x,int y,int w,lv_event_cb_t cb,lv_obj_t **caption=nullptr){
 auto *o=button(s,y,cb,w);lv_obj_align(o,LV_ALIGN_TOP_LEFT,x,y);
 lv_obj_set_height(o,38);lv_obj_set_style_text_font(o,&lv_font_montserrat_14,0);
 if(caption)*caption=lv_obj_get_child(o,0);
 return o;
}
static void drawGpsPanel(){
 clearPage(GPS_DIAGNOSTIC);navBackground();navTitle(6,"GPS Diagnostic");
 if(gpsPanel==0){
  gpsHeadline=navLabel("Checking GPS...",83,320,&nav_text);
  gpsCounts=navLabel("-- in view     -- in use",122,330,&lv_font_montserrat_24);
  gpsChartNote=navLabel("Waiting for GSV",155,340,&lv_font_montserrat_14);
  for(unsigned i=0;i<10;++i){
   int x=83+int(i)*32;
   auto *rail=lv_obj_create(lv_scr_act());lv_obj_remove_style_all(rail);lv_obj_set_pos(rail,x,180);lv_obj_set_size(rail,20,72);lv_obj_set_style_radius(rail,4,0);lv_obj_set_style_bg_color(rail,navSand(),0);lv_obj_set_style_bg_opa(rail,LV_OPA_20,0);lv_obj_clear_flag(rail,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
   auto *bar=lv_obj_create(lv_scr_act());lv_obj_remove_style_all(bar);lv_obj_set_pos(bar,x,251);lv_obj_set_size(bar,20,1);lv_obj_set_style_radius(bar,4,0);lv_obj_set_style_bg_color(bar,lv_color_hex(0xb8f0ad),0);lv_obj_set_style_bg_opa(bar,LV_OPA_COVER,0);lv_obj_clear_flag(bar,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);lv_obj_add_flag(bar,LV_OBJ_FLAG_HIDDEN);gpsBars[i]=bar;
   auto *cap=lv_label_create(lv_scr_act());lv_obj_set_width(cap,29);lv_obj_set_pos(cap,x-4,255);lv_obj_set_style_text_font(cap,&lv_font_montserrat_14,0);lv_obj_set_style_text_align(cap,LV_TEXT_ALIGN_CENTER,0);lv_obj_set_style_text_color(cap,navSand(),0);lv_label_set_text(cap,"");gpsBarValues[i]=cap;
  }
  gpsDetails=navLabel("",278,345,&lv_font_montserrat_14);
  gpsRadioText=navLabel("",322,325,&lv_font_montserrat_14);
  gpsButton("Radio test",88,361,150,[](lv_event_t*){setGpsRadioIsolation(!gpsRadioIsolation);},&gpsRadioButtonText);
  gpsButton("Details",242,361,150,[](lv_event_t*){gpsPanel=1;drawGpsPanel();});
 }else{
  static const char *const titles[]={"","Receiver details","Raw GGA","Raw RMC","Raw GSA","Raw GSV","Receiver response"};
  navLabel(titles[gpsPanel],83,320,&nav_text);
  gpsRaw=navLabel("",120,345,&lv_font_montserrat_16);
  lv_label_set_long_mode(gpsRaw,LV_LABEL_LONG_WRAP);
  gpsButton("Summary",88,361,150,[](lv_event_t*){gpsPanel=0;drawGpsPanel();});
  gpsButton("Next",242,361,150,[](lv_event_t*){gpsPanel=gpsPanel==6?1:gpsPanel+1;drawGpsPanel();});
 }
 backArrow([](lv_event_t*){showSettings();},navSand());
 gpsRenderAt=millis()-250;
}
static void showGpsDiagnostic(){
 resetGpsDiagnostic();gpsPanel=0;gpsRadioError="";drawGpsPanel();
}
static void gpsSend(const char *body){
 char command[96];gpsReception::command(command,sizeof(command),body);
 gpsDiagnostic.sendCommand(command);
}
static const char *gpsAck(int x){return x==3?"OK":x<0?"unconfirmed":x==0?"invalid":x==1?"unsupported":"failed";}
static void renderGpsReception(uint32_t now){
 using namespace gpsReception;
 char text[300];
 const bool validPosition=gpsPositionFresh(now)&&gpsDiagnostic.fix;
 const bool gga=fresh(gpsMonitor.ggaSeen,gpsMonitor.ggaAt,now,positionAge);
 const bool gsa=fresh(gpsMonitor.gsaSeen,gpsMonitor.gsaAt,now,skyAge);
 const bool rmc=fresh(gpsMonitor.rmcSeen,gpsMonitor.rmcAt,now,positionAge);
 const auto sky=gpsMonitor.reading(now);
 const bool wifiOff=WiFi.getMode()==WIFI_OFF;
 const bool btOff=!gpsBluetoothActive();
 const unsigned sec=(now-gpsMonitor.started)/1000,radioSec=(now-gpsRadioChangedAt)/1000;
 if(!gpsPanel){
  const char *headline=!gpsDetected?"GPS not detected":validPosition?"Position fix acquired":!gpsMonitor.valid?"Waiting for GPS data":!fresh(true,gpsMonitor.lastValid,now,positionAge)?"GPS data interrupted":!gpsPositionFresh(now)?"Waiting for position data":"Searching for satellites";
  updateLabel(gpsHeadline,headline);
  char view[12]="--",used[12]="--";
  if(sky.known&&gpsDetected)snprintf(view,sizeof(view),"%u",sky.inView);
  if(gga&&gpsMonitor.used>=0&&gpsDetected)snprintf(used,sizeof(used),"%d",gpsMonitor.used);
  snprintf(text,sizeof(text),"%s in view     %s in use",view,used);updateLabel(gpsCounts,text);
  if(!sky.known||!gpsDetected)updateLabel(gpsChartNote,gpsMonitor.seen[GSV]?"GSV stale / incomplete":"Waiting for GSV - not zero satellites");
  else{snprintf(text,sizeof(text),"Signal strength (dB-Hz)  |  %u tracked",sky.measured);updateLabel(gpsChartNote,text);}
  for(unsigned i=0;i<10;++i){
   if(sky.known&&gpsDetected&&i<sky.count){
    const int signal=sky.strongest[i].cn0;int h=signal*72/60;if(h>72)h=72;
    lv_obj_clear_flag(gpsBars[i],LV_OBJ_FLAG_HIDDEN);lv_obj_set_height(gpsBars[i],h);lv_obj_set_y(gpsBars[i],252-h);
    lv_obj_set_style_bg_color(gpsBars[i],signal>=30?lv_color_hex(0xb8f0ad):navSand(),0);
    snprintf(text,sizeof(text),"%d",signal);updateLabel(gpsBarValues[i],text);
   }else{lv_obj_add_flag(gpsBars[i],LV_OBJ_FLAG_HIDDEN);updateLabel(gpsBarValues[i],"");}
  }
  snprintf(text,sizeof(text),"I2C: %s | Fix: %s | NMEA: %lu OK\nElapsed %02u:%02u | Bad checksums: %lu",
   gpsDetected?"OK":"no ACK",validPosition?"YES":"none",(unsigned long)gpsMonitor.valid,sec/60,sec%60,(unsigned long)gpsMonitor.bad);
  updateLabel(gpsDetails,text);
  snprintf(text,sizeof(text),"Wi-Fi %s / BT %s | %02u:%02u%s%s",wifiOff?"off":"on",btOff?"off":"on",radioSec/60,radioSec%60,*gpsRadioError?"\n":"",gpsRadioError);
  updateLabel(gpsRadioText,text);updateLabel(gpsRadioButtonText,gpsRadioIsolation?"Restore Wi-Fi":"Isolate radios");
 }else if(gpsPanel==1){
  char first[24]="not acquired";if(gpsFirstFix)snprintf(first,sizeof(first),"%lus",(unsigned long)((gpsFirstFixAt-gpsMonitor.started)/1000));
  char quality[12]="--",mode[12]="--";if(gga&&gpsMonitor.quality>=0)snprintf(quality,sizeof(quality),"%d",gpsMonitor.quality);if(gsa&&gpsMonitor.fixMode>=0)snprintf(mode,sizeof(mode),"%d",gpsMonitor.fixMode);
  snprintf(text,sizeof(text),"I2C 0x10: %s | failed probes %lu\nNMEA bytes %lu | valid %lu\nBad checksums %lu | parse errors %lu\nGGA quality %s | GSA mode %s\nRMC %s | First fix: %s\nPMTK314: %s | 220: %s\nWi-Fi %s | Bluetooth %s",
    gpsDetected?"ACK":"no ACK",(unsigned long)gpsMonitor.probeErrors,(unsigned long)gpsMonitor.bytes,(unsigned long)gpsMonitor.valid,(unsigned long)gpsMonitor.bad,(unsigned long)gpsMonitor.parseFailures,quality,mode,rmc&&gpsMonitor.rmcActive>=0?(gpsMonitor.rmcActive?"A":"V"):"--",first,gpsAck(gpsMonitor.ack314),gpsAck(gpsMonitor.ack220),wifiOff?"off":"on",btOff?"off":"on");
  updateLabel(gpsRaw,text);
 }else{
  const unsigned i=gpsPanel-2;
  if(!gpsMonitor.seen[i])snprintf(text,sizeof(text),"No valid sentence received yet.");
  else snprintf(text,sizeof(text),"Last valid sentence (%lus ago)\n\n%s",(unsigned long)((now-gpsMonitor.at[i])/1000),gpsMonitor.raw[i]);
  updateLabel(gpsRaw,text);
 }
}
static void serviceGpsDiagnostic(uint32_t now){
 if(page!=GPS_DIAGNOSTIC&&page!=COMPASS_DIAGNOSTIC&&page!=FIELD_TRAILHEAD)return;
 if(now-gpsProbeAt>=(gpsDetected?2000u:1000u)){
  gpsProbeAt=now;
  Wire.beginTransmission(gpsAddress);const unsigned err=Wire.endTransmission();
  gpsMonitor.lastProbeError=err;
  if(err){++gpsMonitor.probeErrors;if(gpsDetected)gpsMonitor.invalidate();gpsDetected=false;gpsReceivedPositionSentence=false;gpsConfigStep=0;}
  else if(!gpsDetected){gpsDetected=gpsDiagnostic.begin(gpsAddress);if(!gpsDetected)++gpsMonitor.probeErrors;gpsConfigStep=0;gpsConfigAt=millis();}
 }
 if(gpsDetected){
  // Enable receiver diagnostic messages only while testing; no cold start or flash write.
  if(page==GPS_DIAGNOSTIC&&gpsConfigStep<3&&millis()-gpsConfigAt>=300){
   if(gpsConfigStep==0)gpsSend("PMTK314,0,1,0,1,1,5,0,0,0,0,0,0,0,0,0,0,0,0,0");
   else if(gpsConfigStep==1)gpsSend("PMTK220,1000");
   else gpsSend("PMTK414");
   ++gpsConfigStep;gpsConfigAt=millis();
  }
  const uint32_t started=millis();
  for(unsigned i=0;i<128&&millis()-started<8;++i){
   if(gpsDiagnostic.read())++gpsMonitor.bytes;
   if(!gpsDiagnostic.newNMEAreceived())continue;
   char *sentence=gpsDiagnostic.lastNMEA();
   const auto kind=gpsMonitor.ingest(sentence,millis());
   if(kind!=gpsReception::GGA&&kind!=gpsReception::RMC)continue;
   if(!gpsDiagnostic.parse(sentence)){++gpsMonitor.parseFailures;continue;}
   gpsReceivedPositionSentence=true;gpsLastSentenceAt=millis();
   if(gpsDiagnostic.fix&&!gpsFirstFix){gpsFirstFix=true;gpsFirstFixAt=gpsLastSentenceAt;}
  }
 }
 if(page==FIELD_TRAILHEAD)return;
 const uint32_t current=millis();if(current-gpsRenderAt<250)return;gpsRenderAt=current;
 if(page==GPS_DIAGNOSTIC){renderGpsReception(current);return;}
 if(!gpsDetected)updateLabel(statusLabel,"GPS not detected\nCheck the I2C cable");
 else if(!gpsReceivedPositionSentence)updateLabel(statusLabel,"GPS detected\nWaiting for GPS data");
 else if(!gpsPositionFresh(current))updateLabel(statusLabel,"GPS data interrupted");
 else if(!gpsDiagnostic.fix)updateLabel(statusLabel,"GPS data received\nWaiting for satellite fix");
 else{char position[100];snprintf(position,sizeof(position),"Position received\nLat %.5f\nLon %.5f",double(gpsDiagnostic.latitudeDegrees),double(gpsDiagnostic.longitudeDegrees));updateLabel(statusLabel,position);}
}
