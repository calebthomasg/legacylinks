// Read-only snapshot of the preview engine. No account or storage fields.
const int *sceneState(){
  using namespace petopia;
  static int v[64];
  memset(v,0,sizeof v);
  if(!desktop)return v;
  auto *c=visibleCat;
  if(!passport::page && !c && !foodPrompt)return v;
  const auto &p=adoption.pet();
  v[1]=p.appearance.coat;v[2]=p.appearance.pattern;v[3]=p.appearance.nose;v[4]=p.appearance.eye;
  if(passport::page){v[0]=7+passport::page;return v;}
  if(foodPrompt){v[0]=7;v[8]=lv_img_get_zoom(lv_obj_get_child(lv_scr_act(),1));return v;}
  v[0]=c->feeding?6:c->close?5:1+category;
  const auto choice=home::editing?home::draft:home::saved;
  v[5]=choice.wall;v[6]=choice.bed;v[7]=p.hasStarterFood;
  v[8]=c->lastZoom;v[9]=c->lastHeight;v[10]=c->lastSniff;v[11]=c->lastBlink;v[12]=c->lastTail;
  v[13]=c->parts[3].y;v[14]=c->parts[3].image.header.h;
  v[15]=c->glow[0]?lv_obj_get_style_img_opa(c->glow[0],0):0;
  v[16]=c->dressing?closet::editor.active:-1;
  auto *title=c->dressing?closet::editor.title:home::editing?home::name:nullptr;
  v[17]=title&&!strcmp(lv_label_get_text(title),"Save failed");
  v[18]=c->look[1];
  for(int i=0;i<4;i++){
    int k=20+3*i;
    v[k]=-1;
    if(!c->gear[i])continue;
    const auto &a=closet::item(i,c->look[i]);
    v[k]=closet::starts[i]+c->look[i]-1;
    v[k+1]=lv_obj_get_x(c->gear[i])-20-a.x;
    v[k+2]=lv_obj_get_y(c->gear[i])-22-a.y;
  }
  if(c->feeding){
    for(int i=0;i<8;i++){
      auto *o=i==0?c->bag:i==1?c->heart:c->bites[i-2];
      if(!o||lv_obj_has_flag(o,LV_OBJ_FLAG_HIDDEN))continue;
      int k=32+i*4;
      v[k]=lv_obj_get_x(o)+roomOffset;v[k+1]=lv_obj_get_y(o);
      v[k+2]=i<2?lv_img_get_zoom(o):256;v[k+3]=i<2?lv_img_get_angle(o):0;
    }
  }
  return v;
}
