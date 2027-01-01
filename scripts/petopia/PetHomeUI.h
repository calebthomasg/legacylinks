#pragma once
namespace petopia::home {
static constexpr uint32_t ink=0x102951,paper=0xfff9eb;
static bool bedTab=false;
static lv_obj_t *tabs[2],*swatches[5],*name;
static void refresh(){
  const auto active=bedTab?draft.bed:draft.wall;
  lv_label_set_text(name,(bedTab?bedsNames:wallsNames)[active]);
  for(int i=0;i<2;i++){
    panel(tabs[i],i==bedTab?ink:paper,23);
    lv_obj_set_style_text_color(lv_obj_get_child(tabs[i],0),lv_color_hex(i==bedTab?paper:ink),0);
  }
  for(int i=0;i<5;i++){
    panel(swatches[i],i==active?ink:0xffffff,26);
    panel(lv_obj_get_child(swatches[i],0),(bedTab?bedsColors:wallsColors)[i],21);
  }
}
static void choose(lv_event_t *event){
  auto *target=lv_event_get_target(event);
  for(int i=0;i<5;i++)if(target==swatches[i]){
    (bedTab?draft.bed:draft.wall)=i;
    auto *image=lv_obj_get_child(lv_scr_act(),0);
    auto *scene=static_cast<const lv_img_dsc_t*>(lv_img_get_src(image));
    paint(reinterpret_cast<uint16_t*>(const_cast<uint8_t*>(scene->data)),false);
    lv_img_cache_invalidate_src(scene);
    lv_obj_invalidate(image);
  }
  refresh();
}
static void edit(){
  draft=saved;bedTab=false;editing=true;
  if(!background("home",showPetHome)){editing=false;return;}
  if(!roomCat(false)){editing=false;showPetHome();return;}
  auto *root=lv_scr_act();
  for(int i=0;i<2;i++){
    tabs[i]=control(root,i?"Bed":"Room",130+114*i,46,106,[](lv_event_t *e){
      bedTab=lv_event_get_target(e)==tabs[1];refresh();
    });
  }
  for(int i=0;i<5;i++){
    auto *key=swatches[i]=hit(root,90+62*i,111,52,52,choose);
    surface(key,5,5,42,42);
  }
  name=message(root,"",146,192,188);
  lv_obj_set_style_text_font(name,&nav_text,0);
  lv_obj_set_style_text_color(name,lv_color_hex(ink),0);
  for(int i=0;i<2;i++){
    auto *key=hit(root,i?346:66,171,68,68,[](lv_event_t *e){
      if(lv_obj_get_x(lv_event_get_target(e))>240){
        if(!prefs.putBytes("home",&draft,sizeof draft)){
          lv_label_set_text(name,"Save failed");return;
        }
      }
      editing=false;showPetHome();
    });
    auto *symbol=closet::draw(key,closet::catalog[closet::starts[4]+4+i]);
    if(symbol){
      lv_img_set_pivot(symbol,0,0);lv_img_set_zoom(symbol,192);lv_obj_set_pos(symbol,4,4);
    }else{
      panel(key,i?0x90c97b:0xff7c75,34);
      auto *text=message(key,i?LV_SYMBOL_OK:LV_SYMBOL_CLOSE,0,20,68);
      lv_obj_set_style_text_font(text,&lv_font_montserrat_24,0);
    }
  }
  refresh();
}
static void attach(){
  if(replayingIntro)return;
  auto *key=control(lv_scr_act(),"Decorate",304,245,116,[](lv_event_t*){edit();},ink);
  lv_obj_set_style_text_color(lv_obj_get_child(key,0),lv_color_hex(paper),0);
}
}
