#pragma once
namespace closet {
struct Editor {
  RoomCat *cat=nullptr;
  lv_obj_t *bar=nullptr,*title=nullptr,*tabs[4]{};
  int active=-1;
  void choose(int id){
    if(!cat->equip(active,id)){
      lv_label_set_text(title,"Try again");return;
    }
    refresh();
  }
  void refresh(){
    const int id=cat->look[active];
    static const char *empty[]={"No hat","No glasses","No outfit","No toy"};
    lv_label_set_text(title,id?catalog[10*active+id-1].name:empty[active]);
    for(int i=0;i<4;i++)panel(tabs[i],i==active?0xffda5a:0xfff9e9,28);
  }
};
static Editor editor;
static void stepItem(lv_event_t *e){
  auto &ui=editor;
  if(ui.active<0)return;
  int direction=lv_event_get_user_data(e)?1:10;
  ui.choose((ui.cat->look[ui.active]+direction)%11);
}
static void openTab(lv_event_t *e){
  auto &ui=editor;
  if(ui.cat->leaving)return;
  for(int i=0;i<4;i++)if(lv_event_get_target(e)==ui.tabs[i])ui.active=i;
  ui.cat->dressing=true;ui.cat->scale(233);
  lv_obj_clear_flag(ui.bar,LV_OBJ_FLAG_HIDDEN);
  ui.refresh();
}
static void attach(RoomCat *cat){
  editor=Editor{};
  editor.cat=cat;
  auto *root=lv_scr_act();
  auto *bar=editor.bar=surface(root,0,0,480,480);
  lv_obj_add_flag(bar,LV_OBJ_FLAG_HIDDEN);
  auto *pill=surface(bar,112,46,256,50);panel(pill,0xfff9e9,25);
  auto *title=editor.title=message(pill,"",49,15,158);
  lv_obj_set_style_text_color(title,lv_color_hex(0x102951),0);
  static lv_img_dsc_t arrows[2]{};
  for(int i=0;i<2;i++){
    auto &icon=arrows[i];
    icon.header.cf=LV_IMG_CF_TRUE_COLOR_ALPHA;icon.header.w=32;icon.header.h=50;
    icon.data_size=sizeof(boards::back);icon.data=i?boards::next:boards::back;
    auto *a=surface(bar,i?295:102,39,83,66);
    lv_obj_add_flag(a,LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(a,stepItem,LV_EVENT_CLICKED,i?bar:nullptr);
    auto *image=lv_img_create(a);lv_img_set_src(image,&icon);
    lv_img_set_zoom(image,136);lv_obj_set_pos(image,25,8);
    lv_obj_clear_flag(image,LV_OBJ_FLAG_CLICKABLE);
  }
  control(bar,"Cancel",132,390,103,[](lv_event_t*){showCloseUp();},0x9e3541);
  control(bar,"Save",245,390,103,[](lv_event_t*){
    if(save(editor.cat->look))showPetHome();
    else lv_label_set_text(editor.title,"Save failed");
  },0x086652);
  static const int symbols[]={0,10,20,30};
  static const char *labels[]={"Hat","Eyes","Wear","Toy"};
  for(int i=0;i<4;i++){
    int x=i==0||i==3?363:387;
    auto *tab=editor.tabs[i]=hit(root,x,110+i*68,56,56,openTab);
    panel(tab,0xfff9e9,28);
    const auto &art=catalog[symbols[i]];
    if(auto *img=draw(tab,art)){
      lv_obj_set_pos(img,28-art.w/2,28-art.h/2);
      lv_img_set_zoom(img,256*42/(art.w>art.h?art.w:art.h));
    }else{
      auto *text=message(tab,labels[i],0,18,56);lv_obj_set_style_text_color(text,lv_color_hex(0x102951),0);
    }
  }
}
}
