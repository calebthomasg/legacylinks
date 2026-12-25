#pragma once
#include "ClockCore.h"
namespace dialClock {
enum View {Alarms,Editor,World,Pick,Timer,Stopwatch};
static View view;
static Alarm alarms[8],draft;
static int editing;
static uint32_t favorites;
static Watch timer,watch;
static int64_t duration=300000, laps[64], snooze[8],testUntil,ringStart;
static unsigned lapCount, pending, showing;
static lv_obj_t *overlay,*digits,*pickers[3],*cityRows[cityCount],*alarmStates[8];
static int64_t nowMs(){return esp_timer_get_time()/1000;}
static void init(){
  for(auto &a:alarms)a.minute=1440;
  if(prefs.getBytesLength("alarms1")==sizeof alarms)prefs.getBytes("alarms1",alarms,sizeof alarms);
  favorites=prefs.getUInt("cities1",31);
}
static void save(){prefs.putBytes("alarms1",alarms,sizeof alarms);}
static void back(lv_event_t*){showDemoMenu(5);}
static void begin(View v,const char *name,lv_event_cb_t cb=back){
  view=v;clearPage(CLOCK_TOOLS);navBackground();navTitle(5,name);backArrow(cb,navSand());
}
static lv_obj_t *caption(lv_obj_t *parent,const char *s,int x,int y,const lv_font_t *font=&nav_text){
  auto *l=lv_label_create(parent);lv_label_set_text(l,s);
  lv_obj_set_style_text_font(l,font,0);lv_obj_set_style_text_color(l,navSand(),0);
  lv_obj_align(l,LV_ALIGN_TOP_MID,x,y);return l;
}
static void tint(lv_obj_t *o,bool on){
  lv_obj_set_style_bg_color(o,lv_color_hex(on?0x08786f:0x122842),0);
  lv_obj_set_style_bg_opa(o,on?255:150,0);
}
static lv_obj_t *key(lv_obj_t *parent,const char *s,int x,int y,int w,lv_event_cb_t cb,int id=0,bool on=false){
  auto *o=target(parent,x,y,w,48,cb,(void*)(uintptr_t)id);
  lv_obj_set_style_radius(o,24,0);tint(o,on);
  lv_obj_set_style_bg_opa(o,100,LV_STATE_PRESSED);
  lv_obj_center(caption(o,s,0,0));return o;
}
static int arg(lv_event_t *e){return (uintptr_t)lv_event_get_user_data(e);}
static lv_obj_t *rows(int y,int h){
  auto *o=lv_obj_create(lv_scr_act());lv_obj_remove_style_all(o);
  lv_obj_set_pos(o,66,y);lv_obj_set_size(o,348,h);lv_obj_set_scroll_dir(o,LV_DIR_VER);
  return o;
}
static void wheel(int i,int count,int value,int y,const char *unit,bool twelve=false){
  char buf[190]={};
  for(int n=0;n<count;++n){
    if(n)strcat(buf,"\n");
    if(count==2)strcat(buf,n?"PM":"AM");
    else snprintf(buf+strlen(buf),sizeof buf-strlen(buf),"%02d",n+int(twelve));
  }
  int x=116*(i-1);
  caption(lv_scr_act(),unit,x,y-32);
  auto *r=pickers[i]=lv_roller_create(lv_scr_act());
  lv_roller_set_options(r,buf,LV_ROLLER_MODE_NORMAL);
  lv_obj_set_style_text_font(r,&nav_row,0);lv_obj_set_style_text_line_space(r,10,0);
  lv_obj_set_style_bg_color(r,lv_color_hex(0x122842),0);lv_obj_set_style_bg_opa(r,120,0);
  lv_obj_set_style_border_width(r,0,0);lv_obj_set_style_text_color(r,navSand(),0);
  lv_obj_set_style_bg_color(r,lv_color_hex(0x08786f),LV_PART_SELECTED);
  lv_obj_set_style_text_color(r,navSand(),LV_PART_SELECTED);
  lv_roller_set_visible_row_count(r,3);lv_obj_set_width(r,102);
  lv_obj_align(r,LV_ALIGN_TOP_MID,x,y);lv_roller_set_selected(r,value,LV_ANIM_OFF);
}
static int val(int i){return lv_roller_get_selected(pickers[i]);}
// Saving or enabling during the selected minute schedules the next occurrence.
static void arm(Alarm &a){
  time_t u=time(nullptr);tm t{};
  if(u>=firstValidClockTime&&localtime_r(&u,&t)&&a.minute==t.tm_hour*60+t.tm_min)
    a.lastDay=t.tm_year*400+t.tm_yday;
}
static void listAlarms();
static void cancelEdit(lv_event_t*){listAlarms();}
static void edit(lv_event_t *e){
  editing=arg(e);draft=alarms[editing];
  if(draft.minute==1440)draft=Alarm{420,0,1,0};
  begin(Editor,"Alarm",cancelEdit);
  wheel(0,12,(draft.minute/60+11)%12,120,"Hour",true);
  wheel(1,60,draft.minute%60,120,"Min");
  wheel(2,2,draft.minute/720,120,"");
  caption(lv_scr_act(),"Repeat on selected days",0,259);
  const char *names[]={"S","M","T","W","T","F","S"};
  for(int i=0;i<7;i++)key(lv_scr_act(),names[i],65+50*i,290,46,[](lv_event_t *ev){
    int bit=1<<arg(ev);draft.days^=bit;tint(lv_event_get_target(ev),draft.days&bit);
  },i,draft.days&(1<<i));
  if(alarms[editing].minute!=1440)key(lv_scr_act(),"Delete",101,360,131,[](lv_event_t*){
    alarms[editing]=Alarm{1440,0,0,0};snooze[editing]=0;save();listAlarms();
  });
  key(lv_scr_act(),"Save",248,360,131,[](lv_event_t*){
    int minute=((val(0)+1)%12+12*val(2))*60+val(1);
    if(minute!=draft.minute)draft.lastDay=0;
    draft.minute=minute;draft.enabled=1;arm(draft);alarms[editing]=draft;
    snooze[editing]=0;save();listAlarms();
  },0,true);
}
static void state(int i){
  auto *o=alarmStates[i];bool on=alarms[i].enabled||snooze[i];
  tint(o,on);updateLabel(lv_obj_get_child(o,0),snooze[i]?"Zzz":on?"On":"Off");
}
static void listAlarms(){
  begin(Alarms,"Alarms");
  caption(lv_scr_act(),time(nullptr)<firstValidClockTime?"Sync time with Wi-Fi":"Tap a time to edit",0,87);
  auto *list=rows(122,222);int freeSlot=-1,n=0;
  for(int i=0;i<8;i++){
    auto a=alarms[i];alarmStates[i]=nullptr;
    if(a.minute==1440){if(freeSlot<0)freeSlot=i;continue;}
    char days[]="SMTWTFS",s[40];
    for(int j=0;j<7;j++)if(!(a.days&(1<<j)))days[j]='-';
    unsigned h=a.minute/60;
    snprintf(s,sizeof s,"%u:%02d %s   %s",(h+11)%12+1,a.minute%60,h>=12?"PM":"AM",
      !a.days?"Once":a.days==127?"Daily":a.days==62?"Weekdays":a.days==65?"Weekend":days);
    key(list,s,0,n*56,244,edit,i);
    alarmStates[i]=key(list,"",251,n*56,88,[](lv_event_t *ev){
      int j=arg(ev);alarms[j].enabled=!(alarms[j].enabled||snooze[j]);snooze[j]=0;if(alarms[j].enabled)arm(alarms[j]);save();state(j);
    },i);state(i);n++;
  }
  if(!n)caption(list,"No alarms",0,91,&nav_row);
  if(freeSlot>=0)key(lv_scr_act(),"Add Alarm",139,358,202,edit,freeSlot,true);
}
static void refreshWorld(){
  time_t u=time(nullptr);tm home{};localtime_r(&u,&home);
  for(int i=0;i<cityCount;i++)if(cityRows[i]){
    if(u<firstValidClockTime){updateLabel(cityRows[i],"Sync Wi-Fi");continue;}
    time_t shifted=u+60*offset(cities[i],u);tm city{};gmtime_r(&shifted,&city);
    int diff=dayDelta(city,home);
    char s[40];snprintf(s,sizeof s,"%d:%02d %s\n%s",
      (city.tm_hour+11)%12+1,city.tm_min,city.tm_hour>=12?"PM":"AM",diff<0?"Yesterday":diff>0?"Tomorrow":"Today");
    updateLabel(cityRows[i],s);
  }
}
static void world(){
  begin(World,"World Clock");auto *list=rows(108,236);
  int n=0;
  for(int i=0;i<cityCount;i++){
    cityRows[i]=nullptr;if(!(favorites&(1u<<i)))continue;
    auto *row=target(list,0,60*n++,340,56,nullptr);
    auto *name=caption(row,cities[i].name,0,0);lv_obj_align(name,LV_ALIGN_LEFT_MID,4,0);
    cityRows[i]=caption(row,"",0,0);lv_obj_set_style_text_align(cityRows[i],LV_TEXT_ALIGN_RIGHT,0);lv_obj_align(cityRows[i],LV_ALIGN_RIGHT_MID,-4,0);
  }
  if(!n)caption(list,"Choose cities below",0,90);
  refreshWorld();
  key(lv_scr_act(),"Edit Cities",140,360,200,[](lv_event_t*){
    begin(Pick,"Choose Cities",[](lv_event_t*){world();});auto *box=rows(104,238);
    for(int i=0;i<cityCount;i++)key(box,cities[i].name,15,54*i,318,[](lv_event_t *e){
      unsigned bit=1u<<arg(e);favorites^=bit;tint(lv_event_get_target(e),favorites&bit);
      prefs.putUInt("cities1",favorites);
    },i,favorites&(1u<<i));
    key(lv_scr_act(),"Done",155,360,170,[](lv_event_t*){world();},0,true);
  },0,true);
}
static void format(char *s,int64_t ms,bool fraction){
  long sec=ms/1000;
  int n=snprintf(s,48,"%02ld:%02ld:%02ld",sec/3600,sec/60%60,sec%60);
  if(fraction)snprintf(s+n,48-n,".%02d",int(ms/10%100));
}
static bool timerActive;
static lv_obj_t *timerHint;
static void refreshDigits(){
  char s[48];
  if(view==Timer){
    if(!timerActive)return;
    int64_t left=duration-timer.elapsed(nowMs());
    format(s,left>0?left+999:0,false);
  }else format(s,watch.elapsed(nowMs()),true);
  updateLabel(digits,s);
}
static void timerPage(){
  begin(Timer,"Timer");
  if(!timerActive){
    wheel(0,24,duration/3600000,160,"Hours");
    wheel(1,60,duration/60000%60,160,"Min");
    wheel(2,60,duration/1000%60,160,"Sec");
    timerHint=caption(lv_scr_act(),"",0,305);
    key(lv_scr_act(),"Start",140,350,200,[](lv_event_t*){
      int seconds=3600*val(0)+60*val(1)+val(2);
      if(!seconds){updateLabel(timerHint,"Choose a duration");return;}
      duration=seconds*1000LL;timer=Watch{};timer.toggle(nowMs());timerActive=true;timerPage();
    },0,true);
  }else{
    caption(lv_scr_act(),timer.running?"Remaining":"Paused",0,132);
    digits=navLabel("",191,350,&nav_time);refreshDigits();
    key(lv_scr_act(),"Cancel",79,306,152,[](lv_event_t*){timerActive=false;timer=Watch{};timerPage();});
    key(lv_scr_act(),timer.running?"Pause":"Resume",249,306,152,[](lv_event_t*){timer.toggle(nowMs());timerPage();},0,true);
  }
}
static void stopwatch(){
  begin(Stopwatch,"Stopwatch");
  digits=navLabel("",105,350,&nav_row);refreshDigits();
  key(lv_scr_act(),watch.running?"Lap":"Reset",79,166,152,[](lv_event_t*){
    if(!watch.running){watch=Watch{};lapCount=0;}
    else if(lapCount<64){laps[lapCount]=watch.elapsed(nowMs());++lapCount;}
    stopwatch();
  });
  key(lv_scr_act(),watch.running?"Stop":"Start",249,166,152,[](lv_event_t*){watch.toggle(nowMs());stopwatch();},0,!watch.running);
  auto *list=rows(240,139);
  if(!lapCount)caption(list,"Laps",0,16);
  for(int i=int(lapCount)-1;i>=0;i--){
    char s[48],text[80];format(s,laps[i]-(i?laps[i-1]:0),true);
    snprintf(text,sizeof text,"Lap %d          %s",i+1,s);caption(list,text,0,36*(lapCount-1-i));
  }
  if(lapCount==64)caption(lv_scr_act(),"Lap limit reached",0,390);
}
// Read the output latch first. A short I2C read must never change LCD or SD pins.
static void buzz(bool on){
  static bool current=false;
  if(current==on)return;
  Wire.beginTransmission(TCA9554_ADDRESS);Wire.write(TCA9554_OUTPUT_REG);
  if(Wire.endTransmission()!=0||Wire.requestFrom(uint8_t(TCA9554_ADDRESS),size_t(1))!=1)return;
  uint8_t bits=Wire.read(),mask=1u<<(EXIO_PIN8-1);
  bits=on?(bits|mask):(bits&~mask);
  current=true; // A failed write may have reached the latch. Retry OFF.
  if(!I2C_Write(TCA9554_ADDRESS,TCA9554_OUTPUT_REG,&bits,1))current=on;
}
static void dismiss(lv_event_t *e){
  buzz(false);
  if(arg(e)){
    if(showing==256){
      timer=Watch{};timer.toggle(nowMs());timerActive=true;
      if(page==CLOCK_TOOLS&&view==Timer)timerPage();
    }else for(int i=0;i<8;i++)if(showing&(1u<<i))snooze[i]=nowMs()+540000;
  }
  if(page==CLOCK_TOOLS&&view==Alarms)for(int i=0;i<8;i++)if(alarmStates[i])state(i);
  lv_obj_del(overlay);overlay=nullptr;showing=0;
}
static void alert(int64_t now){
  setScreenAwake(true); // Alarm/timer completion wakes the display.
  showing=pending&255?pending&255:256;pending&=~showing;ringStart=now;testUntil=0;
  overlay=target(lv_layer_top(),0,0,480,480,nullptr);
  lv_obj_add_flag(overlay,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_set_style_bg_color(overlay,lv_color_hex(0x122842),0);
  lv_obj_set_style_bg_opa(overlay,LV_OPA_COVER,0);
  caption(overlay,showing==256?"Timer finished":"Alarm",0,100,&nav_row);
  char s[48];
  if(showing==256)format(s,duration,false);
  else {time_t u=time(nullptr);tm t{};localtime_r(&u,&t);strftime(s,sizeof s,"%I:%M %p",&t);}
  caption(overlay,s,0,157,&nav_row);
  key(overlay,showing==256?"Repeat":"Snooze 9 min",115,238,250,dismiss,1,true);
  auto *stop=key(overlay,"Stop",115,310,250,dismiss);
  lv_obj_set_style_bg_color(stop,lv_color_hex(0x485875),0);
}
static void service(){
  int64_t now=nowMs();time_t utc=time(nullptr);
  static time_t checked=-1;
  if(utc!=checked&&utc>=firstValidClockTime){
    checked=utc;tm local{};localtime_r(&utc,&local);bool changed=false;
    for(int i=0;i<8;i++)if(alarms[i].fire(local)){pending|=1u<<i;changed=true;}
    if(changed)save();
    if(page==CLOCK_TOOLS&&view==World)refreshWorld();
  }
  for(int i=0;i<8;i++)if(snooze[i]&&now>=snooze[i]){snooze[i]=0;pending|=1u<<i;}
  if(timerActive&&timer.elapsed(now)>=duration){
    timerActive=false;timer=Watch{};pending|=256;
    if(page==CLOCK_TOOLS&&view==Timer)timerPage();
  }
  if(pending&&!overlay)alert(now);
  int64_t age=now-ringStart;
  int phase=age%1500;
  buzz(now<testUntil||(overlay&&age<120000&&(phase<180||(phase>=320&&phase<500))));
  static int64_t next=0;
  if(page==CLOCK_TOOLS&&(view==Stopwatch||view==Timer)&&now>=next){
    next=now+40;refreshDigits();
  }
}
}
