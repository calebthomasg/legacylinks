#include <lvgl.h>
#include <fstream>
#include <cassert>
#include <cstdio>
#include <array>
#include <map>
#include <vector>
#include "OpeningArtwork.h"
enum Page {CLOCK_TOOLS,OPEN,DASH,SETTINGS,NETWORKS,PREVIEW,CONNECTION,CLOCK_VIEW,PETOPIA_PLAY,PETOPIA_ASSETS};
static Page page=OPEN;static bool scanRequested=false,cloudAvailable=true;
static lv_obj_t *statusIcon=nullptr,*statusGlyph=nullptr,*statusLabel=nullptr,*passwordBox=nullptr,*networkList=nullptr,*image=nullptr;
static void showPetopia();
static void showDashboard();static void showConnectionStatus();static void showDialPreview(int);static void showSettings();static void showNetworks(){}static void showUpdates(){}static void showSignal(){}static void showDiagnostics(){}static void cancelNetwork(){}struct Prefs {
 uint8_t stored[5]{};
 size_t length=0;
 std::array<uint8_t,38> starter{};
 size_t starterLength=0;
 bool failWrite=false;
 unsigned getUInt(const char*,unsigned v){return v;} void putUInt(const char*,unsigned){}
 std::map<std::string,std::vector<uint8_t>> packs;
 bool remove(const char *key){return packs.erase(key)>0;}
 size_t getBytesLength(const char *key){
   if(!strcmp(key,"petCat"))return length;
   if(!strcmp(key,"starterPet"))return starterLength;
   auto it=packs.find(key);return it!=packs.end()?it->second.size():0;
 }
 size_t getBytes(const char *key,void *dst,size_t n){
   assert(n==getBytesLength(key));
   if(!strcmp(key,"petCat"))memcpy(dst,stored,n);
   else if(!strcmp(key,"starterPet"))memcpy(dst,starter.data(),n);
   else memcpy(dst,packs.at(key).data(),n);
   return n;
 }
 size_t putBytes(const char *key,const void *src,size_t n){
   if(failWrite)return 0;
   if(!strcmp(key,"starterPet")){
     assert(n==starter.size());memcpy(starter.data(),src,n);starterLength=n;return n;
   }
   if(!strcmp(key,"petCat")){
     assert(n==sizeof(stored));memcpy(stored,src,n);length=n;return n;
   }
   const auto *bytes=static_cast<const uint8_t *>(src);
   packs[key]=std::vector<uint8_t>(bytes,bytes+n);
   return n;
 }

} prefs;static bool credentialsVerified=false;static const char *wifiMessage="";
static lv_color_t blue(){return lv_color_hex(0x0f1d3a);}static lv_color_t sand(){return lv_color_hex(0xf5f1e6);}
static lv_obj_t* label(const char *text,int y,int width=330){auto *o=lv_label_create(lv_scr_act());lv_label_set_text(o,text);lv_obj_set_width(o,width);lv_obj_set_style_text_align(o,LV_TEXT_ALIGN_CENTER,0);lv_obj_set_style_text_color(o,blue(),0);lv_obj_align(o,LV_ALIGN_TOP_MID,0,y);return o;}
static lv_obj_t* button(const char *text,int y,lv_event_cb_t cb,int width=240){auto *o=lv_btn_create(lv_scr_act());lv_obj_set_size(o,width,46);lv_obj_align(o,LV_ALIGN_TOP_MID,0,y);lv_obj_set_style_bg_color(o,blue(),0);lv_obj_set_style_text_color(o,sand(),0);lv_obj_set_style_radius(o,23,0);auto *l=lv_label_create(o);lv_label_set_text(l,text);lv_obj_center(l);lv_obj_add_event_cb(o,cb,LV_EVENT_CLICKED,nullptr);return o;}
static void clearPage(Page next){page=next;if(next!=NETWORKS)scanRequested=false;statusIcon=statusGlyph=nullptr;statusLabel=passwordBox=networkList=image=nullptr;lv_obj_clean(lv_scr_act());lv_obj_clear_flag(lv_scr_act(),LV_OBJ_FLAG_SCROLLABLE);lv_obj_set_style_bg_color(lv_scr_act(),sand(),0);lv_obj_set_style_text_font(lv_scr_act(),&lv_font_montserrat_16,0);}

static lv_img_dsc_t artwork={};
static void showImage(lv_obj_t *parent){artwork.header.cf=LV_IMG_CF_TRUE_COLOR;artwork.header.w=480;artwork.header.h=480;artwork.data_size=480*480*2;artwork.data=OPENING_PIXELS;image=lv_img_create(parent);lv_img_set_src(image,&artwork);lv_obj_center(image);}
#include "Petopia.h"
namespace trailheadField { static void show() {} static void showCompass() {} }
namespace nfcI2cCheck { static void show() {} }
static void showGpsDiagnostic() {}
static void showCompassDiagnostic() {}
void setScreenAwake(bool){}
int64_t esp_timer_get_time(){return lv_tick_get()*1000;}
const int TCA9554_ADDRESS=32,TCA9554_OUTPUT_REG=1,EXIO_PIN8=8,firstValidClockTime=1735689600;
uint8_t latch=13;
struct Bus{
 void beginTransmission(int){} void write(int){} int endTransmission(){return 0;}
 int requestFrom(int,size_t){return 1;}int read(){return latch;}
}Wire;
bool I2C_Write(int,int,uint8_t *b,int){latch=*b;return false;}
#include "DialUI.h"
static uint32_t esp_random() {
  static uint32_t deterministic = 41;
  return deterministic = deterministic * 1664525U + 1013904223U;
}
#include "PetopiaFirstVisit.h"
namespace petopia { static void showAssets() { clearPage(PETOPIA_ASSETS); } }
static void homeValues(char *date,char *clock,char *battery){strcpy(date,"Thu Nov 19");strcpy(clock,"11:45");strcpy(battery,LV_SYMBOL_BATTERY_3);}
static int visitedRow=-1;
static void settingsAction(unsigned index){visitedRow=index;clearPage(PREVIEW);}
static void showConnectionStatus(){page=CONNECTION;}
static uint16_t pixels[480*480];
static lv_point_t touchPoint;static bool down=false;
#include "PetopiaTouch.h"
static PetopiaTouch probe;
static bool freshReport=true;
void readTouch(lv_indev_drv_t*,lv_indev_data_t*d){
 if(page==PETOPIA_PLAY){
   d->state=probe.sample(lv_tick_get(),freshReport,down, touchPoint.x,touchPoint.y)?LV_INDEV_STATE_PR:LV_INDEV_STATE_REL;
   d->point={lv_coord_t(probe.x),lv_coord_t(probe.y)};
   return;
 }
 probe=PetopiaTouch{};d->point=touchPoint;d->state=down?LV_INDEV_STATE_PR:LV_INDEV_STATE_REL;}
void flush(lv_disp_drv_t*d,const lv_area_t*a,lv_color_t*c){for(int y=a->y1;y<=a->y2;y++)for(int x=a->x1;x<=a->x2;x++)pixels[y*480+x]=(c++)->full;lv_disp_flush_ready(d);}
void step(int x,int y,bool pressed,int time=40){touchPoint={lv_coord_t(x),lv_coord_t(y)};down=pressed;for(int i=0;i<time;i+=5){lv_tick_inc(5);lv_timer_handler();}}
void shot(const char*name){lv_obj_update_layout(lv_scr_act());lv_refr_now(nullptr);std::ofstream o(name,std::ios::binary);o<<"P6\n480 480\n255\n";for(auto v:pixels){char rgb[3]={char(((v>>11)&31)*255/31),char(((v>>5)&63)*255/63),char((v&31)*255/31)};o.write(rgb,3);}}
static void tap(int x, int y) { if(page==PETOPIA_PLAY)step(x,y,false,310);step(x,y,true,75); step(x,y,false,110); }

static void testArtworkInstall() {
 using namespace petopia;
 const char *pack=getenv("PETOPIA_PACK");
 const String previousCard=getenv("PETOPIA_TEST_CARD");
 const String blank=previousCard+"-blank";
 std::filesystem::create_directory(blank);
 setenv("PETOPIA_TEST_CARD",blank.c_str(),1);
 showPetopia();
 assert(page==PETOPIA_ASSETS && activePackSlot<0);

 const PackRecord first{artworkFormat,1,uint32_t(std::filesystem::file_size(pack))};
 auto fetch=[&](bool interrupt, bool failWrite){
   std::ifstream source(pack,std::ios::binary);
   File staged=SD_MMC.open(pendingPackPath,FILE_WRITE);
   unsigned blocks=0;
   return copyPack(first.size,[&](uint8_t *bytes,size_t size){
     if(interrupt && blocks++>5)return -1;
     source.read(reinterpret_cast<char*>(bytes),size);
     return int(source.gcount());
   },[&](const uint8_t *bytes,size_t size){
     if(failWrite)return size_t(0);
     return staged.write(bytes,size);
   },[](uint32_t){});
 };
 assert(!fetch(true,false));
 restoreAssetPack();
 assert(activePackSlot<0 && !prefs.getBytesLength(packKeys[0]));
 assert(!fetch(false,true));
 assert(fetch(false,false) && activateAssetPack(first));
 assert(activePackRecord.revision==1 && activePack.find("title.rgb565"));
 assert(!fetch(true,false));
 activePackSlot=-1;
 restoreAssetPack();
 assert(activePackRecord.revision==1 && activePackSlot==0);
 assert(fetch(false,false));
 const PackRecord second{artworkFormat,2,first.size};
 prefs.failWrite=true;
 assert(!activateAssetPack(second) && activePackRecord.revision==1);
 prefs.failWrite=false;
 activePackSlot=-1;
 restoreAssetPack();
 assert(activePackSlot==0 && activePackRecord.revision==1);
 assert(fetch(false,false) && activateAssetPack(second));
 assert(activePackSlot==1 && activePackRecord.revision==2);
 assert(SD_MMC.remove(packPaths[1]));
 activePackSlot=-1;
 restoreAssetPack();
 assert(activePackSlot==0 && activePackRecord.revision==1);
 printf("PASS: blank card, interrupted download, failed write, retry, failed activation, restart, and last-working pack fallback\n");
}

static void testFirstVisit() {
 using namespace petopia;
 showDashboard();
 tap(382,382); assert(page==PETOPIA_ASSETS);
 activePackRecord.revision=2;
 showPetopia();
 for(const char *name:starterNames) {
   for(bool gift:{false,true}) {
     auto *label=personalize(gift,name);
     lv_obj_update_layout(label);
     assert(lv_obj_get_y(label)+lv_obj_get_height(label)<(gift?175:137));
     lv_obj_del(label);
   }
 }
 StarterRecord original{};
 unsigned seen=0;
 for(int i=0;i<25;i++) {
   tap(240,i?294:186);
   step(240,186,false,2000);
   assert(!adoption.adopted() && lineIndex==0 && replayingIntro==bool(i));
   for(unsigned n=0;n<10;++n){
     assert(lineIndex==n);
     if(!i)shot(("line"+std::to_string(n)+".ppm").c_str());
     step(435,240,false,500);
     step(435,240,true,90);
     freshReport=false;step(435,240,false,120);freshReport=true;
     assert(lineIndex==n);
     step(435,240,true,120);step(435,240,false,30);
     step(435,240,true,90);assert(lineIndex==n);
     step(435,240,false,120);
     step(435,240,true,75); step(435,240,false,120);
     assert(lineIndex==n+1 && !carousel.confirming());
   }
   step(240,391,false,3000);
   assert(!carousel.confirming() && !adoption.adopted());
   if(!i)shot("choose.ppm");
   tap(435,220);step(435,220,false,300);assert(carousel.position()==1&&!outgoingCat);
   tap(43,220);step(43,220,false,300);assert(!carousel.position());
   tap(240,391);assert(carousel.confirming());
   if(!i)shot("confirm.ppm");
   tap(435,240);assert(!carousel.confirming() && carousel.position()==1);
   tap(43,240);step(43,240,false,300);tap(240,391);
   tap(178,405);assert(!carousel.confirming());
   tap(240,391);
   prefs.failWrite=true;
   if(!i){tap(300,405);assert(!adoption.adopted());prefs.failWrite=false;tap(240,253);}
   tap(300,405);assert(adoption.adopted()&&adoption.pet().hasStarterFood);
   unsigned coat=adoption.pet().appearance.coat;
   seen|=1u<<coat;
   if(!i)shot("awe.ppm");
   tap(435,240);
   assert(reaction==1);
   tap(43,240);assert(reaction==0);
   tap(435,240);assert(reaction==1);
   if(!i)shot("name.ppm");
   tap(435,240);
   shot(("gift"+std::to_string(coat)+".ppm").c_str());
   tap(435,240);shot(("pack"+std::to_string(coat)+".ppm").c_str());tap(240,365);
   step(240,412,false,450);
   if(!i)shot("door.ppm");
   step(220,180,false,5500);
   assert(allocated==1);
   tap(220,180);assert(allocated==1);
   tap(435,240);
   shot(("room"+std::to_string(coat)+".ppm").c_str());
   tap(214,359);step(214,359,false,300);
   if(!i)shot("zoom.ppm");
   if(i==1){
     for(int n=0;n<125;++n){
       step(0,0,false,40);
       if(n%10==0)shot(("idle"+std::to_string(n)+".ppm").c_str());
     }
   }
   tap(240,240);step(240,240,false,250);
   assert(!adoption.charged());
   tap(140,150);step(0,0,false,400);
   shot(("food"+std::to_string(coat)+".ppm").c_str());
   tap(164,392);assert(adoption.pet().hasStarterFood && !adoption.charged());
   tap(140,150);
   if(!i){
     prefs.failWrite=true;tap(314,392);assert(adoption.pet().hasStarterFood);
     prefs.failWrite=false;tap(240,253);
   }
   tap(314,392);assert(!adoption.pet().hasStarterFood && adoption.charged());
   tap(314,392);
   step(0,0,false,750);
   if(!i)shot("pour.ppm");
   step(0,0,false,840);
   if(!i)shot("heart.ppm");
   step(0,0,false,1600);
   shot(("charged"+std::to_string(coat)+".ppm").c_str());
   tap(214,359);step(0,0,false,1000);if(!i)shot("chargedZoom.ppm");
   tap(240,240);step(0,0,false,300);
   prefs.failWrite=false;
   if(!i)original=prefs.starter;
   assert(original==prefs.starter);
   tap(56,229);
   if(!i)tap(382,382);
   assert(!replayingIntro && allocated==0);
 }
 assert(seen==15);
 tap(240,186);assert(adoption.adopted()&&!adoption.pet().hasStarterFood);
 tap(56,229);assert(page==DASH && !allocated);
 puts("PASS: 4 coats, 25 adoption flows, close-ups, feeding, replay isolation, save retry");
}

static void testRoomMotion(){
 using namespace petopia;
 assert(!allocated);
 for(unsigned i=0;i<appearanceCount;++i){
   RoomCat cat;
   const auto traits=appearanceFromIndex(i);
   assert(cat.prepare(traits));
   for(int h:{209,233,239}){
     cat.pose(h,3,100,-10);
     // Paw line fixed. No overflow at either edge or below the cushion.
     auto alpha=[&](int x,int y){return cat.frame[(y*canvas+x)*3+2];};
     assert(alpha(90,232)>200 && !alpha(90,233));
     for(int y=0;y<canvas;++y)assert(!alpha(0,y)&&!alpha(239,y));
   }
   cat.pose(233,0,0,14);
   assert(memcmp(cat.rest+232*720,cat.frame+232*720,720)==0);
 }
 assert(!allocated);
 for(int i=0;i<20;i++){
   showPetHome();
   step(0,0,false,100);
   tap(214,359);
   step(0,0,false,i?450:8500);
   tap(240,240);
   step(0,0,false,350);
   tap(56,229);
   assert(page==DASH && !allocated);
 }
 puts("PASS: 1200 appearances, paw contact, tail bounds, 20 zoom/return/exit cycles");
}

static void testWardrobe(){
 using namespace petopia;
 using namespace petopia::closet;
 replayingIntro=false;
 StarterPet sample{};sample.id=1234;strcpy(sample.name,"Waffles");sample.appearance={3,0,1,2};sample.hasStarterFood=true;
 assert(adoption.restore(encodeStarterPet(sample)));
 auto record=prefs.starter;
 showPetHome();tap(214,359);step(0,0,false,800);shot("tabs.ppm");
 for(int i=0;i<4;i++){
   tap(i==0||i==3?390:413,138+68*i);
   assert(editor.active==i);
   for(int j=1;j<=11;j++){
     tap(336,71);assert(editor.cat->look[i]==j%11);
     if(j<11)shot(("item"+std::to_string(10*i+j)+".ppm").c_str());
   }
   tap(140,71);assert(editor.cat->look[i]==10);
   tap(336,71);tap(336,71);
 }
 Look all{1,1,1,1};
 assert(editor.cat->look==all);shot("look.ppm");
 for(int n=1;n<=10;n++){
   editor.choose(n);
   for(int slot=0;slot<4;slot++)assert(editor.cat->equip(slot,n));
   editor.cat->pose(233,0,0,0);
   lv_obj_update_layout(lv_scr_act());assert(lv_obj_get_height(editor.title)<32);
   shot(("combo"+std::to_string(n)+".ppm").c_str());
 }
 const Look examples[]={{4,0,3,1},{1,0,6,0},{6,2,10,0},{10,8,7,4},{5,5,5,0},{7,1,9,2}};
 int n=0;
 for(auto example:examples){
   for(int i=0;i<4;i++)assert(editor.cat->equip(i,example[i]));
   editor.active=0;editor.refresh();editor.cat->pose(233,0,0,0);
   assert(lv_obj_get_height(editor.title)<32);
   shot(("example"+std::to_string(n++)+".ppm").c_str());
 }
 editor.active=3;editor.refresh();
 for(int slot=0;slot<4;slot++)assert(editor.cat->equip(slot,1));
 tap(177,414);step(0,0,false,800);assert(editor.cat->look==Look{});
 for(int i=0;i<4;i++){tap(i==0||i==3?390:413,138+68*i);tap(336,71);}
 prefs.failWrite=true;tap(297,414);assert(editor.cat->look==all && closet::read()==Look{});
 prefs.failWrite=false;tap(297,414);assert(closet::read()==all);shot("saved.ppm");
 tap(214,359);step(0,0,false,800);assert(editor.cat->look==all);
 tap(412,206);tap(140,71);tap(297,414);
 assert(closet::read()==(Look{1,0,1,1}));
 replayingIntro=true;assert(save(all));assert(closet::read()==all);
 replayingIntro=false;assert(closet::read()==(Look{1,0,1,1}));
 sample.id+=UINT64_C(1)<<63;assert(adoption.restore(encodeStarterPet(sample)));
 assert(closet::read()==Look{} && prefs.starter==record);
 showDashboard();assert(!allocated);
 puts("PASS: 40 wardrobe pieces, wrapping, cancel, save failure, re-open, unequip, replay, per-pet isolation");
}
int main(){lv_init();static lv_color_t buf[480*40];static lv_disp_draw_buf_t db;lv_disp_draw_buf_init(&db,buf,nullptr,480*40);static lv_disp_drv_t d;lv_disp_drv_init(&d);d.hor_res=480;d.ver_res=480;d.draw_buf=&db;d.flush_cb=flush;lv_disp_drv_register(&d);static lv_indev_drv_t in;lv_indev_drv_init(&in);in.type=LV_INDEV_TYPE_POINTER;in.read_cb=readTouch;lv_indev_drv_register(&in);
 showOpen();
 step(240,400,false);
 auto *openerSurface = lv_obj_get_child(lv_scr_act(), -1);
 auto *openerLayer = lv_obj_get_child(openerSurface, 0);
 shot("opener.ppm");
 auto original = pixels[460*480+240];
 step(240,400,true); step(240,370,true);
 shot("opener-partial.ppm");
 assert(page==OPEN && lv_obj_get_y(openerLayer)==-30);
 assert(pixels[460*480+240]!=original);
 step(240,370,false,250);
 assert(page==OPEN && lv_obj_get_y(openerLayer)==0);
 step(240,400,true); step(365,300,true); step(365,300,false,250);
 assert(page==OPEN && lv_obj_get_y(openerLayer)==0);
 step(240,400,true); step(240,400,false,250);
 assert(page==OPEN);
 step(240,400,true); step(240,300,true); step(240,300,false);
 assert(page==OPEN);
 step(240,300,false,350);
 assert(page==DASH && !lv_obj_is_valid(openerSurface));
 shot("dial-home.ppm");
 for(const auto &shortcut : {lv_point_t{98,382}, lv_point_t{98,98}}) {
   step(shortcut.x,shortcut.y,true); step(shortcut.x,shortcut.y,false);
   assert(page==PREVIEW);
   auto *rows=lv_obj_get_child(lv_scr_act(),2);
   assert(lv_obj_get_child_cnt(rows)==(shortcut.y==382 ? 5 : 4));
   step(30,239,true); step(30,239,false);
   assert(page==DASH);
 }
 step(382,98,true); step(382,98,false);
 assert(page==PREVIEW);
 step(240,240,true); step(240,240,false);
 assert(page==CLOCK_TOOLS);
 shot("alarm-preview.ppm");
 step(30,239,true); step(30,239,false);
 assert(page==PREVIEW);
 step(240,184,true); step(240,184,false);
 assert(page==CLOCK_VIEW && strcmp(lv_label_get_text(timeText),"11:45")==0);
 step(30,239,true); step(30,239,false); assert(page==PREVIEW);
 step(30,239,true); step(30,239,false); assert(page==DASH);
 step(240,40,true);step(240,40,false);assert(page==SETTINGS);shot("settings.ppm");
 auto *list=lv_obj_get_child(lv_scr_act(),2);
 assert(lv_obj_get_style_text_opa(lv_obj_get_child(lv_obj_get_child(list,2),0),0)>lv_obj_get_style_text_opa(lv_obj_get_child(lv_obj_get_child(list,1),0),0));
 step(240,184,true);step(240,184,false);assert(visitedRow==1 && page==PREVIEW);
 showSettings();step(240,295,true);step(240,262,true);step(240,226,true);step(240,199,true);step(240,199,false,450);assert(page==SETTINGS && settingsOffset>112);
 int offset=settingsOffset;showSettings();assert(settingsOffset==offset);
 step(30,239,false,120);
 step(30,239,true);step(30,239,false);assert(page==DASH);
 step(40,240,true);step(40,240,false);assert(page==CONNECTION);
 showDashboard();showPetopiaTest();assert(page==PREVIEW && allocated==4);
 shot("petopia.ppm");step(160,306,true);step(160,306,false);assert(petopia::coat==1 && allocated==4);
 for(unsigned i=0;i<5;i++){step(320,306,true);step(320,306,false);assert(petopia::pattern==(i+1)%5);assert(allocated==(petopia::pattern==4?3:4));}
 // Exercise every packaged coat/pattern combination, including wraparound.
 for(unsigned c=0;c<4;c++){
   step(160,306,true);step(160,306,false);
   assert(petopia::coat==(2+c)%4 && allocated==4);
   for(unsigned p=0;p<5;p++){
     step(320,306,true);step(320,306,false);
     assert(petopia::pattern==(p+1)%5 && allocated==(p==3?3:4));
   }
 }
 // Remove exactly one pattern and recover via the coat control after re-entry.
 String path=String(getenv("PETOPIA_TEST_CARD"))+"/trailhead/petopia/Spotted-Midnight-on-body.pet";
 String backup=path+".bak";
 assert(std::rename(path.c_str(),backup.c_str())==0);
 step(160,306,true);step(160,306,false);assert(petopia::coat==2 && allocated==0);
 step(312,411,true);step(312,411,false);assert(page==DASH);
 showPetopiaTest();assert(page==PREVIEW && allocated==0);
 step(168,411,true);step(168,411,false);assert(!allocated);
 step(160,306,true);step(160,306,false);assert(petopia::coat==3 && allocated==4);
 assert(std::rename(backup.c_str(),path.c_str())==0);
 step(320,306,true);step(320,306,false);
 step(160,356,true);step(160,356,false);
 step(320,356,true);step(320,356,false);
 step(171,428,true);step(171,428,false);
 assert(prefs.length==5 && petopia::coat==3 && petopia::pattern==1 && petopia::nose==1 && petopia::eye==1);
 step(160,306,true);step(160,306,false);
 prefs.failWrite=true;
 step(171,428,true);step(171,428,false);
 prefs.failWrite=false;
 step(309,428,true);step(309,428,false);assert(page==DASH && allocated==0);
 petopia::coat=petopia::pattern=petopia::nose=petopia::eye=0;
 petopia::restoreCat();
 assert(petopia::coat==3 && petopia::pattern==1 && petopia::nose==1 && petopia::eye==1);
 petopia::mounted=false; SD_MMC.present=false;showPetopiaTest();assert(!allocated);
 SD_MMC.present=true;step(168,411,false,120);step(168,411,true);step(168,411,false);assert(allocated==4);
 assert(petopia::coat==3 && petopia::pattern==1 && petopia::nose==1 && petopia::eye==1);
 prefs.stored[4]=255;
 petopia::coat=petopia::pattern=petopia::nose=petopia::eye=0;
 petopia::restoreCat();assert(!petopia::coat && !petopia::pattern && !petopia::nose && !petopia::eye);
 for(int i=0;i<100;i++){showPetopiaTest();showDashboard();assert(allocated==0);}
 if(getenv("PETOPIA_PACK")) { testArtworkInstall(); testFirstVisit();testWardrobe();testRoomMotion(); }
 for(int i=0;i<100;i++){showOpen();showDashboard();}lv_mem_monitor_t m;lv_mem_monitor(&m);assert(m.free_size>8000);printf("PASS: fixed Home shortcuts, off-center row tap, swipe, center fade, back position, Wi-Fi and Petopia, 100 screen cycles; %u bytes free\n",unsigned(m.free_size));
}


