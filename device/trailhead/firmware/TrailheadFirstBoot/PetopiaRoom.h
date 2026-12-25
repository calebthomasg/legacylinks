#pragma once

// Revision 2 cats use a 240px canvas, with the cushion at row 233.
// Keep all motion local to the room. No writes to the card or starter record.
struct RoomCat {
  closet::Look look{};
  lv_obj_t *gear[4]{};
  bool dressing=false;
  void alignGear(int height){
    for(int i=0;i<4;i++)if(gear[i]){
      const auto &a=closet::catalog[10*i+look[i]-1];
      int dy=i==3?0:(foot-height)*(foot-a.y-a.h/2)/foot;
      if(i==1 && parts[3].y>=52 && (look[1]==1||look[1]==6||look[1]==7||look[1]==8))dy+=5;
      int dx=i==1 && look[1]==8 && parts[3].y>=52?-10:0;
      lv_img_set_pivot(gear[i],120-a.x-dx,foot-a.y-dy);
      lv_obj_set_pos(gear[i],20+a.x+dx,22+a.y+dy);
    }
  }
  bool equip(int slot,int id){
    lv_obj_t *next=nullptr;
    if(id){
      next=closet::draw(group,closet::catalog[slot*10+id-1]);
      if(!next)return false;
      lv_img_set_zoom(next,lastZoom>0?lastZoom:256);
    }
    if(gear[slot])lv_obj_del(gear[slot]);
    gear[slot]=next;look[slot]=id;
    for(auto *piece:gear)if(piece)lv_obj_move_foreground(piece);
    if(slot==1){
      const int h=lastHeight;
      lastHeight=-1;
      pose(h,lastSniff,lastBlink,lastTail);
    }else alignGear(lastHeight);
    return true;
  }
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
    alignGear(height);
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
    // Avoid showing the upper edges of tall eyes above filled sunglasses.
    if(look[1]!=2 && look[1]!=3 && look[1]!=5 && look[1]!=9 && look[1]!=10)
      overlay(frame,eyes,top+(h-open)*2/3,open);
    if(group) lv_obj_invalidate(group);
  }

  void scale(int zoom){
    if(dressing && zoom>256)zoom=256;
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

  bool feeding=false;
  lv_obj_t *bag=nullptr,*heart=nullptr,*bites[6]{},*glow[4]{};
  void mealFrame(int t){
    if(!bag) return;
    if(t>=2650){showPetHome();return;}
    int retreat=t<300?t:300;
    int flight=t<300?0:t<880?t-300:580;
    int tilt=t<640?0:t<960?t-640:320;
    int x=199-80*retreat/300-35*flight/580;
    int y=214-70*retreat/300+82*flight/580-42*pulse(flight,580)/100;
    lv_obj_set_pos(bag,x,y);
    lv_img_set_zoom(bag,582-326*retreat/300);
    lv_img_set_angle(bag,1230*tilt/320);
    if(t>=1580) lv_obj_add_flag(bag,LV_OBJ_FLAG_HIDDEN);
    for(int i=0;i<6;i++){
      int u=t-900-100*i;
      if(u<0 || u>=440){lv_obj_add_flag(bites[i],LV_OBJ_FLAG_HIDDEN);continue;}
      lv_obj_clear_flag(bites[i],LV_OBJ_FLAG_HIDDEN);
      lv_obj_set_pos(bites[i],143+44*u/440+(i%3)*3,270+80*u*u/(440*440));
    }
    int chew=t<1290?0:pulse((t-1290)%310,310);
    pose(foot-14*chew/100,2*chew/100,chew,0);
    if(heart && t>=1950){
      lv_obj_clear_flag(heart,LV_OBJ_FLAG_HIDDEN);
      lv_img_set_zoom(heart,75+35*pulse(t-1950,650)/100);
      lv_obj_set_y(heart,205-(t-1950)/12);
    }
  }
  void addAura(){
    static const uint32_t colors[]={0xcfffff,0xffef79,0xc8a9ff,0xffd0a4};
    int offset=close?6:4;
    for(int i=0;i<4;i++){
      auto *edge=lv_img_create(group);
      glow[i]=edge;
      lv_img_set_src(edge,&image);
      lv_obj_set_pos(edge,20+(i==0?-offset:i==1?offset:0),22+(i==2?-offset:i==3?offset:0));
      lv_obj_set_style_img_recolor(edge,lv_color_hex(colors[adoption.pet().appearance.coat]),0);
      lv_obj_set_style_img_recolor_opa(edge,LV_OPA_COVER,0);
      lv_obj_move_background(edge);
    }
  }

  void tick(){
    uint32_t age=lv_tick_elaps(start);
    if(feeding && bag){mealFrame(age);return;}
    if(glow[0]){
      int opacity=85+pulse(age%2100,2100);
      for(auto *edge:glow)lv_obj_set_style_img_opa(edge,opacity,0);
    }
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

static RoomCat *roomCat(bool close,bool feeding=false){
  auto *cat=new (std::nothrow) RoomCat;
  if(!cat || !cat->prepare(adoption.pet().appearance)){delete cat;return nullptr;}
  cat->close=close; cat->feeding=feeding;
  cat->start=lv_tick_get();
  cat->wagAt=700+esp_random()%550;
  cat->blinkAt=1300+esp_random()%1500;
  cat->sniffAt=3000+esp_random()%1700;
  cat->pose(RoomCat::foot,0,0,0);
  // Fixed pivot at bottom center. Extra margins accommodate the moving tip.
  const int cx=close?261:214, bottom=close?374:425;
  cat->group=surface(lv_scr_act(),cx-140,bottom-255,280,270);
  lv_obj_add_flag(cat->group,LV_OBJ_FLAG_OVERFLOW_VISIBLE);
  auto *image=lv_img_create(cat->group);
  lv_img_set_src(image,&cat->image);
  lv_obj_set_pos(image,20,22);
  roomContrast(cat->group);
  if(!feeding && adoption.charged()) cat->addAura();
  for(unsigned i=0;i<lv_obj_get_child_cnt(cat->group);i++)
    lv_img_set_pivot(lv_obj_get_child(cat->group,i),120,RoomCat::foot);
  lv_obj_add_event_cb(cat->group,[](lv_event_t *e){
    delete static_cast<RoomCat*>(lv_event_get_user_data(e));
  },LV_EVENT_DELETE,cat);
  auto outfit=closet::read();
  for(int i=0;i<4;i++)if(outfit[i])cat->equip(i,outfit[i]);
  cat->tick();
  cat->timer=lv_timer_create([](lv_timer_t *timer){
    static_cast<RoomCat*>(timer->user_data)->tick();
  },40,cat);
  if(!cat->timer) cat->scale(close?265:135);
  return cat;
}
