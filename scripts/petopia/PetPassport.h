#pragma once
#include "TravelMiles.h"
// Include after PetopiaFirstVisit. No network, clock, account or storage dependencies.
namespace petopia::passport {
#include "passport-art.inc"
struct Info {
  char number[32],adopted[32],discovery[32];
};
static Info info{};
static uint32_t meters=0;
static int days=0,page=0;
static lv_obj_t *button=nullptr;
static constexpr uint32_t ink=0x0a264f,paper=0xfff9eb;

static lv_obj_t *label(const char *text,int x,int y,int w,const lv_font_t *font=&nav_text,uint32_t color=ink){
  auto *obj=message(lv_scr_act(),text,x,y,w);
  lv_obj_set_style_text_font(obj,font,0);
  lv_obj_set_style_text_color(obj,lv_color_hex(color),0);
  return obj;
}
template<size_t N>
static void art(const uint8_t (&data)[N],int x,int y,int w,bool alpha=false){
  // Descriptor lifetime follows the image object. Some layers share a size.
  auto *src=new(std::nothrow) lv_img_dsc_t{};
  if(!src)return;
  src->header.cf=alpha?LV_IMG_CF_TRUE_COLOR_ALPHA:LV_IMG_CF_TRUE_COLOR;
  src->header.w=w;src->header.h=N/w/(alpha?3:2);
  src->data=data;src->data_size=N;
  auto *obj=lv_img_create(lv_scr_act());
  lv_img_set_src(obj,src);lv_obj_set_pos(obj,x,y);
  lv_obj_add_event_cb(obj,[](lv_event_t *e){
    auto *s=static_cast<lv_img_dsc_t*>(lv_event_get_user_data(e));
    lv_img_cache_invalidate_src(s);delete s;
  },LV_EVENT_DELETE,src);
}
static void show(int next);
static void navigate(int delta){
  if(!page)return;
  show(delta?1+(page-1+delta+3)%3:0);
}
static void gesture(lv_event_t *event){
  static lv_point_t origin;
  auto *input=lv_indev_get_act();
  if(!input)return;
  if(lv_event_get_code(event)==LV_EVENT_PRESSED){lv_indev_get_point(input,&origin);return;}
  if(lv_event_get_code(event)!=LV_EVENT_RELEASED)return;
  lv_point_t p;lv_indev_get_point(input,&p);
  int dx=p.x-origin.x,dy=p.y-origin.y;
  if((dy>65&&dy>abs(dx))||(origin.y>=420&&origin.x>=160&&origin.x<=320&&abs(dx)<40))navigate(0);
  else if(abs(dx)>40&&abs(dx)>abs(dy))navigate(dx<0?1:-1);
  else if(abs(dy)<40)navigate(origin.x>=240?1:-1);
}
static void show(int next){
  if(!next||!info.number[0]){page=0;showPetHome();return;}
  page=next;
  clearPage(PETOPIA_PLAY);
  auto *root=lv_scr_act();
  lv_obj_set_style_bg_color(root,lv_color_hex(paper),0);
  const bool found=info.discovery[0];
  const bool earned=travel::tenMiles(meters);
  const auto miles=travel::hundredths(meters);
  char mileage[32];
  lv_snprintf(mileage,sizeof mileage,"%u.%02u",unsigned(miles/100),unsigned(miles%100));
  const auto &pet=adoption.pet();
  if(page<3){
    if(page==1)art(coverArt,0,0,480);else art(logArt,0,0,480);
    auto *portrait=page==1?drawCat(root,pet.appearance,157,72,185):drawCat(root,pet.appearance,180,101,158);
    if(portrait)roomContrast(portrait);
    art(rimArt,0,222,480,true);
    panel(surface(root,110,354,260,2),0xdcd8c9,0);
    const char *title=page==1?pet.name:found?"The Lost Scout":"No finds yet";
    for(int offset: {0,1}){
      auto *line=label(title,40+offset,265,400,&lv_font_montserrat_24);
      lv_obj_set_style_text_letter_space(line,1,0);
    }
    if(page==1){
      lv_label_set_text_fmt(label("",48,313,384),"Adopted %s",info.adopted);
      char age[28];
      if(days==0)strcpy(age,"Today");else lv_snprintf(age,sizeof age,"%d day%s",days,days==1?"":"s");
      lv_label_set_text_fmt(label("",60,369,360),"%s  /  %s",age,found?"1 find":"0 finds");
      label(info.number,96,404,288,&nav_text,0x296369);
    }else{
      label(found?"North Shore Trail":"Explore Trailhead",48,313,384);
      label(found?info.discovery:"Find a treasure box",60,369,360);
      lv_label_set_text_fmt(label("",84,403,312,&nav_text,0x296369),"%s mi traveled",mileage);
    }
  }else{
    label("MY BADGES",100,42,280,&lv_font_montserrat_24);
    art(badgeArt,0,84,480);
    if(!earned){
      auto *mask=surface(root,185,94,110,110);
      panel(mask,paper,0);lv_obj_set_style_bg_opa(mask,174,0);
    }
    if(!found){
      auto *mask=surface(root,303,150,114,112);
      panel(mask,paper,0);lv_obj_set_style_bg_opa(mask,178,0);
    }
    art(navArt,0,222,480,true);
    label("Adopted",60,270,120);label("10 miles",180,212,120);label("First find",300,270,120);
    const int count=1+int(found)+int(earned);
    label(count==3?"3 badges":count==2?"2 badges":"1 badge",80,319,320,&lv_font_montserrat_24);
    if(!earned)lv_label_set_text_fmt(label("",65,367,350),"%s / 10 miles",mileage);
    else label(found?"10 miles earned":"Next up: First find",65,367,350);
    panel(surface(root,150,411,180,9),0xd3e6df,4);
    panel(surface(root,150,411,count*60,9),0x36bfaf,4);
  }
  for(int i=1;i<=3;i++){
    int r=i==page?7:5;
    panel(surface(root,156+26*i-r,451-r,2*r,2*r),i==page?ink:0xb5c3c5,LV_RADIUS_CIRCLE);
  }
  art(backArt,252,432,48,true);
  auto *area=surface(root,0,0,480,480);
  lv_obj_add_flag(area,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(area,gesture,LV_EVENT_ALL,nullptr);
}
static void roomButton(){
  if(replayingIntro)return;
  button=control(lv_scr_act(),"Passport",304,305,116,[](lv_event_t*){show(1);},paper);
  lv_obj_set_style_text_color(lv_obj_get_child(button,0),lv_color_hex(ink),0);
  lv_obj_add_event_cb(button,[](lv_event_t*){button=nullptr;},LV_EVENT_DELETE,nullptr);
  if(!info.number[0])lv_obj_add_flag(button,LV_OBJ_FLAG_HIDDEN);
}
static void update(int age,bool open,uint32_t distance){
  meters=distance;
  days=age;
  info.number[31]=info.adopted[31]=info.discovery[31]=0;
  if(button){
    if(!info.number[0])lv_obj_add_flag(button,LV_OBJ_FLAG_HIDDEN);
    else if(open)show(1);
    else lv_obj_clear_flag(button,LV_OBJ_FLAG_HIDDEN);
  }else if(page)show(page);
}
}
