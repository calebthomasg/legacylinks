// Hardware boundary for Petopia. One module instance per simulator session.
#include <cstdlib>
#include <cstring>
#include <string>
#include <new>
#include "lvgl.h"
#include "PetopiaAdoption.h"
#include "PetopiaPack.h"
#include "PetopiaTouch.h"

LV_FONT_DECLARE(nav_text);
using String=std::string;
constexpr int MALLOC_CAP_SPIRAM=1,MALLOC_CAP_8BIT=2,PETOPIA_PLAY=1;
static void *heap_caps_malloc(size_t n,int){return malloc(n);}
static void heap_caps_free(void *p){free(p);}
static uint32_t rng;
static uint32_t esp_random(){
  rng^=rng<<13;rng^=rng>>17;rng^=rng<<5;return rng;
}
static lv_color_t blue(){return lv_color_hex(0x0f1d3a);}
static lv_color_t navSand(){return lv_color_hex(0xf5f2e8);}
static bool desktop=false;
namespace petopia {struct RoomCat;}
static petopia::RoomCat *visibleCat=nullptr;
static int category=0;
static bool foodPrompt=false;
static int roomOffset=0;
static void clearPage(int){
  visibleCat=nullptr;category=0;foodPrompt=false;
  roomOffset=0;
  if(desktop)lv_obj_set_style_pad_left(lv_scr_act(),0,0);
  auto *root=lv_scr_act();
  lv_obj_clean(root);
  lv_obj_clear_flag(root,LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_set_style_bg_color(root,lv_color_hex(0xf5f1e6),0);
  lv_obj_set_style_bg_grad_dir(root,LV_GRAD_DIR_NONE,0);
  lv_obj_set_style_text_font(root,&lv_font_montserrat_16,0);
}
static int exited;
static void showDashboard(){exited=1;}
static void navBackground(){}
static void navTitle(int,const char*){}
static bool assetRepairRequested=false,petopiaAssetsBusy=false;
static struct {void end(){}} SD_MMC;
#include "PetHome.h"
static struct {
  petopia::StarterRecord record{};
  std::array<uint8_t,4> look{};
  bool found=false,fail=false;
  uint8_t getUChar(const char*,int){return found;}
  size_t getBytesLength(const char* k){
    return !strcmp(k,"starterPet")?(record[0]?record.size():0):look.size();
  }
  size_t getBytes(const char*k,void*p,size_t n){
    if(n!=getBytesLength(k))return 0;
    memcpy(p,n==record.size()?record.data():look.data(),n);return n;
  }
  size_t putBytes(const char*k,const void*p,size_t n){
    if(!strcmp(k,"home")){
      if(fail||n!=sizeof(petopia::home::Choice))return 0;
      memcpy(&petopia::home::saved,p,n);return n;
    }
    if(fail||n!=(!strcmp(k,"starterPet")?record.size():look.size()))return 0;
    memcpy(n==record.size()?record.data():look.data(),p,n);return n;
  }
} prefs;

namespace petopia {
static uint8_t pack[maximumPackSize];
static PackDirectory directory;
struct Reader {
  size_t length,pos=0;
  size_t size() const{return length;}
  size_t read(void*p,size_t n){
    if(n>length-pos)return 0;
    memcpy(p,pack+pos,n);pos+=n;return n;
  }
};
struct ArtworkFile {
  const PackEntry *entry;
  size_t pos=0;
  ArtworkFile(const String&name,const char*,bool=true):entry(directory.find(name.c_str())){}
  explicit operator bool()const{return entry!=nullptr;}
  size_t size()const{return entry?entry->size:0;}
  size_t read(void*p,size_t n){
    if(!entry||n>size()-pos)return 0;
    memcpy(p,pack+entry->offset+pos,n);pos+=n;return n;
  }
};
static bool mounted=true;
static bool mountCard(){return mounted;}
static int activePackSlot=0;
static struct {int revision=2;} activePackRecord;
static void restoreAssetPack(){}
static void showAssets(){exited=2;}
#include "layers.inc"
}
#include "PetopiaFirstVisit.h"
#include "PetPassport.h"
#include "PetHomeUI.h"

static lv_color_t frame[854*480],stripe[480*40];
static bool dirty;
static void flush(lv_disp_drv_t *drv,const lv_area_t *a,lv_color_t *data){
  const int width=a->x2-a->x1+1;
  for(int y=a->y1;y<=a->y2;y++,data+=width)
    memcpy(frame+y*drv->hor_res+a->x1,data,width*sizeof(*data));
  dirty=true;lv_disp_flush_ready(drv);
}
static PetopiaTouch touch;
static lv_indev_t *mouse;
static void input(lv_indev_drv_t*,lv_indev_data_t *d){
  d->point.x=touch.x;d->point.y=touch.y;
  d->state=touch.down?LV_INDEV_STATE_PR:LV_INDEV_STATE_REL;
}
extern "C" {
#include "VectorState.h"
void desktopMode(){desktop=true;}
int frameWidth(){return petopia::home::width();}
uint8_t *homeBuffer(){return reinterpret_cast<uint8_t*>(&petopia::home::saved);}
char *passportBuffer(){return reinterpret_cast<char*>(&petopia::passport::info);}
void passportUpdate(int days,int open,uint32_t meters){petopia::passport::update(days,open,meters);}
int passportPage(){return petopia::passport::page;}
void passportMove(int delta){petopia::passport::navigate(delta);}
uint8_t *packBuffer(){return petopia::pack;}
uint8_t *recordBuffer(){return prefs.record.data();}
uint8_t *lookBuffer(){return prefs.look.data();}
int boot(uint32_t length,uint32_t seed,int found,int fail,int direct){
  petopia::Reader file{length};
  if(!petopia::readPackDirectory(file,length,petopia::directory))return 0;
  if(petopia::home::saved.wall>=5||petopia::home::saved.bed>=5)return 0;
  rng=seed?seed:1;prefs.found=found;prefs.fail=fail;
  lv_init();
  static lv_disp_draw_buf_t buffer;
  static lv_disp_drv_t driver;
  lv_disp_draw_buf_init(&buffer,stripe,nullptr,480*40);
  lv_disp_drv_init(&driver);driver.hor_res=desktop?854:480;driver.ver_res=480;
  driver.draw_buf=&buffer;driver.flush_cb=flush;
  lv_disp_drv_register(&driver);
  static lv_indev_drv_t pointer;
  lv_indev_drv_init(&pointer);pointer.type=LV_INDEV_TYPE_POINTER;pointer.read_cb=input;
  mouse=lv_indev_drv_register(&pointer);
  showPetopia();
  if(direct==2){petopia::startIntro(true);petopia::showCarousel();}
  else if(direct)petopia::continueGame();
  lv_refr_now(nullptr);
  return 1;
}
void pointerEvent(int count,int x,int y){if(!desktop){touch.sample(lv_tick_get(),true,count,x,y);return;}
  // Mouse and browser touch events already report a settled release.
  touch.down=count && x>=0 && x<frameWidth() && y>=0 && y<480;
  if(touch.down){touch.x=x;touch.y=y;}
  lv_indev_read_timer_cb(mouse->driver->read_timer);}
void failSaves(int active){prefs.fail=active;}
int status(){return exited;}
lv_color_t *tick(int ms){
  for(int left=ms;left>0;){
    const int step=left>5?5:left;
    lv_tick_inc(step);left-=step;
    if(!desktop)touch.sample(lv_tick_get(),false,0,0,0);
    lv_timer_handler();
  }
  if(!dirty)return nullptr;
  dirty=false;return frame;
}
}
