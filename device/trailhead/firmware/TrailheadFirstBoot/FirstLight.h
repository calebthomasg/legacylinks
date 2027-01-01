#pragma once
namespace firstLight {
#include "Valley.inc"
static lv_obj_t *scene=nullptr;
static lv_color_t *pixels=nullptr;
static uint32_t epoch;
static unsigned frame;

static void draw(const uint32_t *p){
 while(*p){
  const uint32_t op=*p++, color=*p++;
  lv_color_t *dest=pixels+(op>>8);
  for(unsigned n=op&255;n;--n)(dest++)->full=color;
 }
}
static void dispose(lv_event_t*){
 scene=nullptr;
 heap_caps_free(pixels);pixels=nullptr;
}
static bool open(bool complete){
 pixels=(lv_color_t*)heap_caps_malloc(480*480*sizeof(lv_color_t),MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
 if(!pixels)return false;
 draw(background);draw(complete?success:greeting);
 scene=lv_canvas_create(lv_scr_act());
 lv_canvas_set_buffer(scene,pixels,480,480,LV_IMG_CF_TRUE_COLOR);
 lv_obj_center(scene);lv_obj_clear_flag(scene,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
 lv_obj_add_event_cb(scene,dispose,LV_EVENT_DELETE,nullptr);
 epoch=millis();frame=0;
 return true;
}
static void update(uint32_t now){
 if(!scene||frame>=25)return;
 const unsigned pos=(now-epoch)/66;
 if(pos<=frame)return;
 while(frame<25&&frame<pos)draw(animation[frame++]);
 lv_area_t region={160,218,320,345};
 lv_obj_invalidate_area(scene,&region);
}
static lv_obj_t *pill(const char *text,int y,lv_event_cb_t callback,int width=238){
 auto *o=button(text,y,callback,width);
 lv_obj_set_height(o,56);lv_obj_set_style_radius(o,28,0);
 lv_obj_set_style_bg_color(o,lv_color_hex(0xffca4e),0);
 lv_obj_set_style_text_color(o,lv_color_hex(0x10274a),0);
 lv_obj_set_style_text_font(lv_obj_get_child(o,0),&lv_font_montserrat_24,0);
 return o;
}
}
