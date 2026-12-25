#pragma once
#include "WardrobeArt.h"
namespace closet {
using Look=std::array<uint8_t,4>;
static Look rehearsal{};
// 11 base64 digits hold the complete pet ID within NVS' 15 character limit.
static void key(char *out){
  static const char digits[]="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  uint64_t id=adoption.pet().id;
  memcpy(out,"fit1",4);
  for(int i=4;i<15;i++,id>>=6) out[i]=digits[id&63];
  out[15]=0;
}
static Look read(){
  if(replayingIntro)return rehearsal;
  char name[16];key(name);
  Look result{};
  if(prefs.getBytesLength(name)!=result.size() ||
     prefs.getBytes(name,result.data(),result.size())!=result.size())return {};
  for(auto &v:result)if(v>10)v=0;
  return result;
}
static bool save(const Look &look){
  if(replayingIntro){rehearsal=look;return true;}
  char name[16];key(name);
  return prefs.putBytes(name,look.data(),look.size())==look.size();
}
static lv_obj_t *draw(lv_obj_t *parent,const Item &art){
  auto *layer=new(std::nothrow) Layer{};
  if(!layer)return nullptr;
  auto &im=layer->image;
  im.header.cf=LV_IMG_CF_TRUE_COLOR_ALPHA;im.header.w=art.w;im.header.h=art.h;
  im.data_size=3u*art.w*art.h;
  auto *dst=layer->pixels=static_cast<uint8_t*>(heap_caps_malloc(im.data_size,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
  if(!dst){delete layer;return nullptr;}
  im.data=dst;
  auto *run=runs+art.offset;
  while(dst<im.data+im.data_size){
    int n=*run++,k=*run++;
    uint16_t rgb=lv_color_hex(inks[k]).full;
    while(n--){*dst++=uint8_t(rgb);*dst++=rgb>>8;*dst++=k?255:0;}
  }
  auto *obj=lv_img_create(parent);
  lv_obj_clear_flag(obj,LV_OBJ_FLAG_CLICKABLE);
  lv_img_set_src(obj,&im);
  lv_obj_add_event_cb(obj,[](lv_event_t *e){
    auto *l=static_cast<Layer*>(lv_event_get_user_data(e));
    lv_img_cache_invalidate_src(&l->image);
    heap_caps_free(l->pixels);delete l;
  },LV_EVENT_DELETE,layer);
  return obj;
}
}
