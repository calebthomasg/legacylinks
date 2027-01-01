#pragma once
namespace petopia::home {
static constexpr uint32_t ink=0x102951;
static bool bedTab=false;
static lv_obj_t *tabs[2],*swatches[5],*name;
static void refresh(){
  const auto active=bedTab?draft.bed:draft.wall;
  lv_label_set_text(name,(bedTab?bedsNames:wallsNames)[active]);
  for(int i=0;i<2;i++){
    lv_obj_set_style_outline_width(tabs[i],i==bedTab?4:0,0);
    lv_obj_set_style_outline_color(tabs[i],lv_color_hex(ink),0);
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
// Keep all actions on the same arc as the wardrobe categories.
static lv_obj_t *railKey(int slot,lv_event_cb_t action){
  return hit(lv_scr_act(),slot==0||slot==3?363:387,110+68*slot,56,56,action);
}
static void icon(lv_obj_t *key,int index){
  static lv_img_dsc_t icons[5]{};
  panel(key,0xfff9e9,28);
  auto &src=icons[index];
  src.header.cf=LV_IMG_CF_TRUE_COLOR;src.header.w=40;src.header.h=40;
  src.data=reinterpret_cast<const uint8_t*>(menuPixels[index]);
  src.data_size=sizeof menuPixels[index];
  auto *image=lv_img_create(key);
  lv_img_set_src(image,&src);lv_obj_set_pos(image,8,8);
  lv_obj_clear_flag(image,LV_OBJ_FLAG_CLICKABLE);
}
static void edit(){
  draft=saved;bedTab=false;editing=true;
  if(!background("home",showPetHome)){editing=false;return;}
  if(!roomCat(false)){editing=false;showPetHome();return;}
  auto *root=lv_scr_act();
  for(int i=0;i<2;i++){
    tabs[i]=railKey(i,[](lv_event_t *e){
      bedTab=lv_event_get_target(e)==tabs[1];refresh();
    });
    icon(tabs[i],i?4:1);
  }
  constexpr int centers[]={100,78,70,78,100};
  for(int i=0;i<5;i++){
    auto *key=swatches[i]=hit(root,74+58*i,centers[i]-26,52,52,choose);
    surface(key,5,5,42,42);
  }
  name=message(root,"",122,120,188);
  lv_obj_set_style_text_font(name,&nav_text,0);
  lv_obj_set_style_text_color(name,lv_color_hex(ink),0);
  const lv_event_cb_t actions[]={
    [](lv_event_t*){editing=false;showPetHome();},
    [](lv_event_t*){
      if(!prefs.putBytes("home",&draft,sizeof draft)){
        lv_label_set_text(name,"Save failed");return;
      }
      editing=false;showPetHome();
    }
  };
  for(int i=0;i<2;i++){
    auto *key=railKey(2+i,actions[i]);
    auto *symbol=closet::draw(key,closet::catalog[closet::starts[4]+4+i]);
    if(symbol){
      lv_img_set_pivot(symbol,0,0);lv_img_set_zoom(symbol,179);lv_obj_set_pos(symbol,0,0);
    }else{
      panel(key,i?0x90c97b:0xff7c75,28);
      auto *text=message(key,i?LV_SYMBOL_OK:LV_SYMBOL_CLOSE,0,15,56);
      lv_obj_set_style_text_font(text,&lv_font_montserrat_24,0);
    }
  }
  refresh();
}
static void attach(){
  if(replayingIntro){addBack();return;}
  static const lv_event_cb_t actions[]={
    [](lv_event_t*){showDashboard();},
    [](lv_event_t*){edit();},
    [](lv_event_t*){passport::show(1);},
    [](lv_event_t*){showCloseUp();}
  };
  for(int i=0;i<4;i++){
    auto *key=railKey(i,actions[i]);
    icon(key,i);
    if(i==2)passport::bindButton(key);
  }
}
}
