#pragma once

// Revision 2 cats use a 240px canvas, with the cushion at row 233.
// Keep all motion local to the room. No writes to the card or starter record.
struct RoomCat {
  static constexpr int foot=233, joint=157, stride=canvas*3;
  Layer parts[4]{};
  uint8_t *rest=nullptr, *frame=nullptr;
  lv_img_dsc_t image{};
  lv_obj_t *group=nullptr;
  lv_timer_t *timer=nullptr;
  uint32_t start=0, blinkAt=0, sniffAt=0, wagAt=0, exitAt=0;
  bool close=false, leaving=false;
  int lastHeight=-1,lastSniff=-1,lastBlink=-1,lastTail=-100,lastZoom=-1;

  ~RoomCat(){
    if(timer) lv_timer_del(timer);
    lv_img_cache_invalidate_src(&image);
    heap_caps_free(rest);
    heap_caps_free(frame);
    releaseLayers(parts);
  }

  // Composite only opaque interior features onto the coat.
  static void overlay(uint8_t *dest,const Layer &feature,int y,int height){
    if(!feature.pixels || height<=0) return;
    const int w=feature.image.header.w,h=feature.image.header.h;
    for(int j=0;j<height;j++){
      if(y+j<0 || y+j>=canvas) continue;
      auto *d=dest+(y+j)*stride+feature.x*3;
      auto *src=feature.pixels+((2*j+1)*h/(2*height))*w*3;
      for(int i=0;i<w;i++,d+=3,src+=3){
        int a=src[2];
        if(!a || !d[2]) continue;
        if(a==255){ d[0]=src[0]; d[1]=src[1]; continue; }
        lv_color_t fg{},bg{};
        fg.full=little16(src); bg.full=little16(d);
        auto c=lv_color_mix(fg,bg,a);
        d[0]=uint8_t(c.full); d[1]=uint8_t(c.full>>8);
      }
    }
  }

  bool prepare(CatAppearance traits){
    String failed;
    if(loadCat(traits,parts,failed)) return false;
    rest=static_cast<uint8_t*>(heap_caps_malloc(canvas*stride,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
    frame=static_cast<uint8_t*>(heap_caps_malloc(canvas*stride,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
    if(!rest || !frame) return false;
    memset(rest,0,canvas*stride);
    auto &base=parts[0];
    const int pitch=base.image.header.w*3;
    for(int j=0;j<base.image.header.h;j++)
      memcpy(rest+(base.y+j)*stride+base.x*3,base.pixels+j*pitch,pitch);
    overlay(rest,parts[1],parts[1].y,parts[1].image.header.h);
    overlay(rest,parts[2],parts[2].y,parts[2].image.header.h);
    // Only the eyes need to stay separate after composition.
    for(int i=0;i<3;i++){
      heap_caps_free(parts[i].pixels);
      parts[i]=Layer{};
    }
    image.header.cf=LV_IMG_CF_TRUE_COLOR_ALPHA;
    image.header.w=canvas; image.header.h=canvas;
    image.data_size=canvas*stride; image.data=frame;
    return true;
  }

  void pose(int height,int sniff,int blink,int tail){
    if(height==lastHeight && sniff==lastSniff && blink==lastBlink && tail==lastTail) return;
    lastHeight=height; lastSniff=sniff; lastBlink=blink; lastTail=tail;
    // Rows above the head and beneath the feet stay transparent.
    memset(frame,0,(foot-height+8)*stride);
    memset(frame+foot*stride,0,(canvas-foot)*stride);
    for(int y=0;y<foot;y++){
      int sy=foot-1-((foot-1-y)*foot+height/2)/height;
      if(sy<0) continue;
      auto *row=frame+y*stride;
      auto *src=rest+sy*stride;
      memcpy(row,src,stride);
      // Lift the white muzzle and nose as a unit. Sample only the clear
      // coat around the muzzle, keeping the pattern and eye line stationary.
      if(sniff && sy>=74 && sy<=117)
        memcpy(row+48*3,src+sniff*stride+48*3,73*3);
      // Quadratic bend dies away at the tail root. Preserve the lower curl.
      if(sy>=108){
        int reach=sy<209?209-sy:0;
        const int shift=tail*reach*reach;
        const int dx=shift/10000;
        const int frac=(shift<0?-shift:shift)%10000;
        // The free portion of the tail is a solid coat. Interpolate edge
        // coverage for subpixel bends without shifting the body at the join.
        if(shift){
          const int neighbor=shift>0?-1:1;
          for(int x=joint;x<canvas;x++){
            const int a=x-dx, b=a+neighbor;
            const unsigned aa=a>=joint && a<canvas?src[3*a+2]:0;
            const unsigned ab=b>=joint && b<canvas?src[3*b+2]:0;
            if(aa || ab){
              const auto *color=src+3*(aa>=ab?a:b);
              row[3*x]=color[0]; row[3*x+1]=color[1];
            }
            row[3*x+2]=(aa*(10000-frac)+ab*frac+5000)/10000;
          }
        }
      }
    }
    const auto &eyes=parts[3];
    int h=eyes.image.header.h;
    int open=h-(h-2)*blink/100;
    int top=foot-(foot-eyes.y)*height/foot;
    overlay(frame,eyes,top+(h-open)*2/3,open);
    if(group) lv_obj_invalidate(group);
  }

  void scale(int zoom){
    if(zoom==lastZoom) return;
    lastZoom=zoom;
    for(unsigned i=0;i<lv_obj_get_child_cnt(group);i++)
      lv_img_set_zoom(lv_obj_get_child(group,i),zoom);
  }

  static int pulse(int t,int duration){
    if(t<0 || t>=duration) return 0;
    return 4*t*(duration-t)/(duration*duration/100);
  }
  static int eventTime(uint32_t age,uint32_t &due,unsigned duration,unsigned gap,unsigned jitter){
    if(age<due) return -1;
    if(age-due<duration) return age-due;
    due=age+gap+esp_random()%jitter;
    return -1;
  }

  void tick(){
    uint32_t age=lv_tick_elaps(start);
    if(leaving){
      uint32_t t=lv_tick_elaps(exitAt);
      if(t>=220){ showPetHome(); return; }
      scale(265-130*t*t/(220*220));
      return;
    }
    int height=foot;
    if(close && age<640){
      // Ease in, land, compress, rebound once and settle against the bed.
      int t=age<260?260-age:0;
      scale(265-130*t*t/(260*260));
      height-=24*pulse(int(age)-230,210)/100;
      height+=6*pulse(int(age)-440,200)/100;
    }else{
      scale(close?265:135);
      int phase=age%3600;
      height+=3*pulse(phase,3600)/100;
    }
    int blink=eventTime(age,blinkAt,200,2300,4100);
    int sniff=eventTime(age,sniffAt,520,3900,5000);
    int wag=eventTime(age,wagAt,2400,900,2900);
    int tail=wag<0?0:(14*pulse(wag,950)-10*pulse(wag-950,900)+4*pulse(wag-1850,550))/100;
    int lift=sniff<0?0:(3*pulse(sniff,240)+2*pulse(sniff-280,240))/100;
    int shut=blink<0?0:blink<80?blink*100/80:blink<120?100:(200-blink)*100/80;
    pose(height,lift,shut,tail);
  }
};

static RoomCat *roomCat(bool close){
  auto *cat=new (std::nothrow) RoomCat;
  if(!cat || !cat->prepare(adoption.pet().appearance)){delete cat;return nullptr;}
  cat->close=close;
  cat->start=lv_tick_get();
  cat->wagAt=700+esp_random()%550;
  cat->blinkAt=1300+esp_random()%1500;
  cat->sniffAt=3000+esp_random()%1700;
  cat->pose(RoomCat::foot,0,0,0);
  // Fixed pivot at bottom center. Extra margins accommodate the moving tip.
  const int cx=close?261:214, bottom=close?374:425;
  cat->group=surface(lv_scr_act(),cx-140,bottom-255,280,270);
  auto *image=lv_img_create(cat->group);
  lv_img_set_src(image,&cat->image);
  lv_obj_set_pos(image,20,22);
  roomContrast(cat->group);
  for(unsigned i=0;i<lv_obj_get_child_cnt(cat->group);i++)
    lv_img_set_pivot(lv_obj_get_child(cat->group,i),120,RoomCat::foot);
  lv_obj_add_event_cb(cat->group,[](lv_event_t *e){
    delete static_cast<RoomCat*>(lv_event_get_user_data(e));
  },LV_EVENT_DELETE,cat);
  cat->tick();
  cat->timer=lv_timer_create([](lv_timer_t *timer){
    static_cast<RoomCat*>(timer->user_data)->tick();
  },40,cat);
  if(!cat->timer) cat->scale(close?265:135);
  return cat;
}
