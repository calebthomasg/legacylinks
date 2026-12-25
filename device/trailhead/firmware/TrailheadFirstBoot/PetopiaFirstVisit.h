#pragma once

#include <new>

namespace petopia {

constexpr int displaySize = 480;
constexpr size_t sceneSize = displaySize * displaySize * sizeof(lv_color_t);
static_assert(sizeof(lv_color_t) == 2, "Petopia scenes use RGB565");
constexpr char starterKey[] = "starterPet";
static StarterAdoption adoption;
static bool replayingIntro = false;
static void showEntryMenu();
static StarterCarousel carousel([](unsigned) { return 0; });
static lv_obj_t *catViewport;
static lv_obj_t *displayedCat;
static lv_obj_t *outgoingCat;
static unsigned lineIndex;

static void showAssets();
static void showWelcome();

static void showCarousel();
static void showPetHome();

static bool saveStarter(const StarterRecord &record) {
  // The adoption model holds replay changes in RAM only, including feeding.
  if (replayingIntro) return true;
  return prefs.putBytes(starterKey, record.data(), record.size()) == record.size();
}

static lv_obj_t *surface(lv_obj_t *parent, int x, int y, int w, int h) {
  auto *object = lv_obj_create(parent);
  lv_obj_remove_style_all(object);
  lv_obj_clear_flag(object, LV_OBJ_FLAG_SCROLLABLE | LV_OBJ_FLAG_CLICKABLE);
  lv_obj_set_pos(object, x, y);
  lv_obj_set_size(object, w, h);
  return object;
}

static void panel(lv_obj_t *object, uint32_t color, int radius) {
  lv_obj_set_style_bg_color(object, lv_color_hex(color), 0);
  lv_obj_set_style_bg_opa(object, LV_OPA_COVER, 0);
  lv_obj_set_style_radius(object, radius, 0);
}

static lv_obj_t *control(lv_obj_t *parent, const char *text, int x, int y, int w,
                         lv_event_cb_t action, uint32_t color = 0x0f1d3a, void *data = nullptr) {
  auto *key = surface(parent, x, y, w, 48);
  lv_obj_add_flag(key, LV_OBJ_FLAG_CLICKABLE);
  panel(key, color, 24);
  auto *title = lv_label_create(key);
  lv_obj_set_style_text_color(title, navSand(), 0);
  lv_obj_set_style_text_font(title, &lv_font_montserrat_16, 0);
  lv_label_set_text(title, text);
  lv_obj_center(title);
  lv_obj_add_event_cb(key, action, LV_EVENT_CLICKED, data);
  return key;
}

static lv_obj_t *message(lv_obj_t *parent, const char *text, int x, int y, int width) {
  auto *out = lv_label_create(parent);
  lv_obj_set_pos(out, x, y);
  lv_obj_set_width(out, width);
  lv_label_set_long_mode(out, LV_LABEL_LONG_WRAP);
  lv_obj_set_style_text_align(out, LV_TEXT_ALIGN_CENTER, 0);
  lv_obj_set_style_text_font(out, &lv_font_montserrat_16, 0);
  lv_obj_set_style_text_color(out, navSand(), 0);
  lv_label_set_text(out, text);
  return out;
}

#include "IntroBoards.h"
// Same navy pixels and 90-degree join as the selection artboard.
static void petArrow(bool right,lv_event_cb_t action){
  static lv_img_dsc_t icons[2]{};
  auto &icon=icons[right?1:0];
  icon.header.cf=LV_IMG_CF_TRUE_COLOR_ALPHA;
  icon.header.w=32;icon.header.h=50;
  icon.data_size=sizeof(boards::back);
  icon.data=right?boards::next:boards::back;
  auto *key=surface(lv_scr_act(),right?390:0,185,90,110);
  lv_obj_add_flag(key,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(key,action,LV_EVENT_CLICKED,nullptr);
  auto *img=lv_img_create(key);
  lv_img_set_src(img,&icon);
  lv_obj_set_pos(img,right?33:25,30);
  lv_obj_clear_flag(img,LV_OBJ_FLAG_CLICKABLE);
}

static void errorScreen(const char *text, void (*retry)(), bool cardRelated) {
  clearPage(PETOPIA_PLAY);
  navBackground();
  navTitle(7, "Petopia");
  message(lv_scr_act(), text, 86, 154, 308);
  static void (*retryAction)();
  retryAction = retry;
  control(lv_scr_act(), "Retry", 176, 234, 128, [](lv_event_t *) { retryAction(); });
  if (cardRelated)
    control(lv_scr_act(), "Artwork updates", 153, 297, 174, [](lv_event_t *) {
      assetRepairRequested = true;
      showAssets();
    });
  petArrow(false,[](lv_event_t *) { showDashboard(); });
}

struct SceneImage {
  lv_img_dsc_t image{};
  uint8_t *pixels = nullptr;
};



// Decode directly into the same PSRAM buffer used for SD scenes.
static bool decodeBoard(uint16_t *dst,unsigned index) {
  if(index>=sizeof(boards::frames)/sizeof(*boards::frames)) return false;
  const auto &frame=boards::frames[index];
  const auto *p=frame.words, *end=p+frame.count;
  const size_t limit=displaySize*displaySize;
  size_t pos=0;
  while(p<end) {
    uint16_t token=*p++;
    unsigned n=token&0x3fff;
    if(!n || n>limit-pos) return false;
    switch(token>>14) {
      case 0:
        if(end-p<n) return false;
        memcpy(dst+pos,p,n*2);
        p+=n;
        break;
      case 1:
        if(p==end) return false;
        for(unsigned j=0;j<n;++j) dst[pos+j]=*p;
        ++p;
        break;
      case 2:
        if(pos<displaySize) return false;
        for(unsigned j=0;j<n;++j) dst[pos+j]=dst[pos+j-displaySize];
        break;
      default:return false;
    }
    pos+=n;
  }
  return pos==limit;
}

static bool background(const char *fileName, void (*retry)(),unsigned board=0) {
  clearPage(PETOPIA_PLAY);
  bool loaded=false;
  auto *scene=new (std::nothrow) SceneImage;
  if(scene) {
    scene->pixels=static_cast<uint8_t*>(heap_caps_malloc(sceneSize,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT));
    if(scene->pixels && !fileName) {
      loaded=decodeBoard(reinterpret_cast<uint16_t*>(scene->pixels),board);
    } else if(scene->pixels && mountCard()) {
      ArtworkFile file(String(fileName)+".rgb565","/trailhead/petopia/scenes/");
      loaded=file && file.size()==sceneSize && file.read(scene->pixels,sceneSize)==sceneSize;
    }
  }
  if (!loaded) {
    if (scene) {
      heap_caps_free(scene->pixels);
      delete scene;
    }
    if (mounted) SD_MMC.end();
    mounted = false;
    errorScreen("Petopia artwork could not be read. Open Artwork updates to retry.",
                retry, true);
    return false;
  }
  scene->image.header.cf = LV_IMG_CF_TRUE_COLOR;
  scene->image.header.w = displaySize;
  scene->image.header.h = displaySize;
  scene->image.data_size = sceneSize;
  scene->image.data = scene->pixels;
  auto *image = lv_img_create(lv_scr_act());
  lv_img_set_src(image, &scene->image);
  lv_obj_add_event_cb(image, [](lv_event_t *event) {
    auto *scene = static_cast<SceneImage *>(lv_event_get_user_data(event));
    lv_img_cache_invalidate_src(&scene->image);
    heap_caps_free(scene->pixels);
    delete scene;
  }, LV_EVENT_DELETE, scene);
  return true;
}

struct CatImages { Layer layers[4]; };

static lv_obj_t *drawCat(lv_obj_t *parent, CatAppearance appearance, int x, int y, int size) {
  auto *art = new (std::nothrow) CatImages;
  if (!art) return nullptr;
  String failedFile;
  if (loadCat(appearance, art->layers, failedFile)) {
    delete art;
    return nullptr;
  }
  auto *group = surface(parent, x, y, size, size);
  // Layer image bounds are unscaled inside their objects. The parent still
  // clips the group to its scaled canvas and the carousel viewport.
  for (auto &layer : art->layers) {
    if (!layer.pixels) continue;
    auto *image = lv_img_create(group);
    lv_img_set_src(image, &layer.image);
    lv_img_set_pivot(image, 0, 0);
    lv_img_set_zoom(image, (size * 256 + canvas / 2) / canvas);
    lv_obj_set_pos(image, (layer.x * size + canvas / 2) / canvas,
                   (layer.y * size + canvas / 2) / canvas);
  }
  lv_obj_add_event_cb(group, [](lv_event_t *event) {
    auto *art = static_cast<CatImages *>(lv_event_get_user_data(event));
    releaseLayers(art->layers);
    delete art;
  }, LV_EVENT_DELETE, art);
  return group;
}

static void addBack() {
  petArrow(false,[](lv_event_t *) {
    if (replayingIntro) showEntryMenu();
    else showDashboard();
  });
}

static void animate(lv_obj_t *target, lv_anim_exec_xcb_t update, int start, int end,
                    unsigned ms, unsigned delay = 0, lv_anim_ready_cb_t ready = nullptr) {
  lv_anim_t motion;
  lv_anim_init(&motion);
  lv_anim_set_var(&motion, target);
  lv_anim_set_exec_cb(&motion, update);
  lv_anim_set_values(&motion, start, end);
  lv_anim_set_time(&motion, ms);
  lv_anim_set_delay(&motion, delay);
  lv_anim_set_path_cb(&motion, lv_anim_path_ease_in_out);
  lv_anim_set_ready_cb(&motion, ready);
  lv_anim_start(&motion);
}

static void coverOpacity(void *object, int32_t opacity) {
  lv_obj_set_style_bg_opa(static_cast<lv_obj_t *>(object), opacity, 0);
}

static lv_obj_t *fadeCover() {
  auto *cover = surface(lv_scr_act(), 0, 0, displaySize, displaySize);
  panel(cover, 0x0f1d3a, 0);
  lv_obj_add_flag(cover, LV_OBJ_FLAG_CLICKABLE);
  return cover;
}

static void showTitle() {
  if (!background("title", showTitle)) return;
  auto *cover = fadeCover();
  animate(cover, coverOpacity, 255, 0, 340, 0, [](lv_anim_t *fade) {
    animate(static_cast<lv_obj_t *>(fade->var), coverOpacity, 0, 255, 300, 900, [](lv_anim_t *) {
      showWelcome();
    });
  });
}

static lv_obj_t *hit(lv_obj_t *parent,int x,int y,int w,int h,lv_event_cb_t cb) {
  auto *area=surface(parent,x,y,w,h);
  lv_obj_add_flag(area,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(area,cb,LV_EVENT_CLICKED,nullptr);
  return area;
}

static bool sprite(lv_obj_t *parent,const char *stem,int x,int y) {
  auto *layer=new (std::nothrow) Layer;
  if (!layer) return false;
  if (loadLayer(*layer,stem,true)) {
    heap_caps_free(layer->pixels);
    delete layer;
    return false;
  }
  auto *obj=lv_img_create(parent);
  lv_img_set_src(obj,&layer->image);
  lv_obj_set_pos(obj,x,y);
  lv_obj_add_event_cb(obj,[](lv_event_t *e){
    auto *l=static_cast<Layer*>(lv_event_get_user_data(e));
    lv_img_cache_invalidate_src(&l->image);
    heap_caps_free(l->pixels);
    delete l;
  },LV_EVENT_DELETE,layer);
  return true;
}

static void arrow(bool right,lv_event_cb_t cb) {
  hit(lv_scr_act(),right?390:0,185,90,110,cb);
}

static void introFrame() {
  if(!background(nullptr,introFrame,lineIndex)) return;
  if(lineIndex) arrow(false,[](lv_event_t*){--lineIndex;introFrame();});
  arrow(true,[](lv_event_t*){
    if(++lineIndex==10) showCarousel();
    else introFrame();
  });
}

static void showWelcome() {
  lineIndex=0;
  introFrame();
  animate(fadeCover(),coverOpacity,255,0,300,0,[](lv_anim_t *fade){
    lv_obj_del_async(static_cast<lv_obj_t*>(fade->var));
  });
}

static void moveX(void *cat, int32_t x) { lv_obj_set_x(static_cast<lv_obj_t *>(cat), x); }

static void browse(bool next) {
  if (outgoingCat || carousel.confirming()) return;
  constexpr int center = 137;
  constexpr int travel = 350;
  const int distance = next ? travel : -travel;
  carousel.move(next);
  auto *incoming = drawCat(catViewport, carousel.visibleCat(), center + distance, 0, 220);
  if (!incoming) {
    carousel.move(!next);
    errorScreen("Cat artwork unavailable.",showCarousel,true);
    return;
  }

  outgoingCat = displayedCat;
  displayedCat = incoming;
  animate(outgoingCat, moveX, center, center - distance, 225);
  animate(incoming, moveX, center + distance, center, 225, 0, [](lv_anim_t *) {
    lv_obj_del(outgoingCat);
    outgoingCat = nullptr;
  });
}

static void sparkle(int x,int y,unsigned delayMs) {
  auto *star=surface(lv_scr_act(),x,y,24,24);
  const uint32_t color=x%3?0xffdc47:0xffffff;
  for(int k=0;k<5;++k){
    const int w=4+4*k, h=24-4*k;
    panel(surface(star,12-w/2,12-h/2,w,h),color,2);
  }
  animate(star,[](void *p,int32_t v){lv_obj_set_y(static_cast<lv_obj_t*>(p),v);},
          y,y-60,650,delayMs,[](lv_anim_t *a){lv_obj_del_async(static_cast<lv_obj_t*>(a->var));});
}

static void leaveShop() {
  if (!background("door",leaveShop)) return;
  petArrow(true,[](lv_event_t*){showPetHome();});
  animate(fadeCover(),coverOpacity,255,0,280,0,[](lv_anim_t *a){
    lv_obj_del_async(static_cast<lv_obj_t*>(a->var));
  });
}

// Board slots 14..17 and 18..21 follow the same coat order as the room.
static const char *const bags[]={"bag0","bag1","bag2","bag3"};
static_assert(coatCount==4,"Update gift and pack art for new coats");
static unsigned reaction;
static const char *const starterNames[] = {"Biscuit", "Pepper", "Juniper", "Maple", "Pebble", "Clover", "Pippin", "Mochi",
                                         "Fig", "Bean", "Pickle", "Waffles", "Dumpling", "Olive", "Sprout", "Poppy"};
static lv_obj_t *personalize(bool gift,const char *name) {
    auto *label=message(lv_scr_act(),"",gift?116:126,gift?59:52,gift?206:232);
    lv_obj_set_style_text_color(label,lv_color_hex(0x0b2b52),0);
    lv_obj_set_style_text_align(label,LV_TEXT_ALIGN_LEFT,0);
    if(gift) lv_label_set_text_fmt(label,"This one's for %s. Tap the bag on the shelf at home for them to enjoy!",name);
    else lv_label_set_text_fmt(label,"That's %s. And yes, %s knows exactly how cute they are!",name,name);
    return label;
}

static void afterAdoption(){
  const auto &pet=adoption.pet();
  unsigned index=reaction<2?12+reaction:14+4*(reaction-2)+pet.appearance.coat;
  if(!background(nullptr,afterAdoption,index)) return;
  if(reaction==0) {
    for(int i=0;i<6;++i) sparkle(i%2?356+i*6:94-i*9,198+19*i,75*i);
  } else if(reaction==1 || reaction==3) {
    personalize(reaction==3,pet.name);
  }
  if(reaction==3) {
    hit(lv_scr_act(),85,308,310,104,[](lv_event_t*){leaveShop();});
    return;
  }
  if(reaction) arrow(false,[](lv_event_t*){--reaction;afterAdoption();});
  arrow(true,[](lv_event_t*){++reaction;afterAdoption();});
}

static void confirmPet(lv_event_t*) {
    const uint64_t high = esp_random();
    const uint64_t id = (high << 32) | esp_random();
    const char *name = starterNames[esp_random() % (sizeof(starterNames) / sizeof(*starterNames))];
    if (adoption.confirm(carousel, id ? id : 1, name, saveStarter) != StarterAction::Saved) {
      errorScreen("Couldn't save. Try confirming again.",showCarousel,false);
      return;
    }
    reaction=0;
    afterAdoption();
}

static void chooseAdjacent(bool next) {
  if(!carousel.confirming()) return browse(next);
  carousel.keepBrowsing();
  carousel.move(next);
  showCarousel();
}

static void showCarousel() {
  if(!background(nullptr,showCarousel,carousel.confirming()?11:10)) return;
  outgoingCat=nullptr;
  catViewport=surface(lv_scr_act(),0,96,displaySize,220);
  displayedCat=drawCat(catViewport,carousel.visibleCat(),137,0,220);
  if(!displayedCat) {
    errorScreen("Cat artwork unavailable. Open Artwork updates to retry.", showCarousel, true);
    return;
  }
  arrow(false,[](lv_event_t*){chooseAdjacent(false);});
  arrow(true,[](lv_event_t*){chooseAdjacent(true);});
  if(carousel.confirming()) {
    hit(lv_scr_act(),119,348,100,98,[](lv_event_t*){carousel.keepBrowsing();showCarousel();});
    hit(lv_scr_act(),261,348,100,98,confirmPet);
  } else {
    hit(lv_scr_act(),172,335,136,118,[](lv_event_t*){
      if(outgoingCat) return;
      carousel.openConfirmation();
      showCarousel();
    });
  }
}

#include "Wardrobe.h"
static void startIntro(bool replay) {
  replayingIntro = replay;
  closet::rehearsal={};
  adoption = StarterAdoption{};
  carousel = StarterCarousel([](unsigned bound) { return esp_random() % bound; });
  showTitle();
}

// Sky shares the wall color. Outline the silhouette in the blue room.
static void roomContrast(lv_obj_t *cat) {
  if(adoption.pet().appearance.coat!=0) return;
  auto *base=lv_obj_get_child(cat,0);
  lv_obj_update_layout(cat);
  const int offset=lv_obj_get_width(cat)>200?3:2;
  for(int i=0;i<4;i++){
    auto *edge=lv_img_create(cat);
    lv_img_set_src(edge,lv_img_get_src(base));
    lv_img_set_pivot(edge,0,0);
    lv_img_set_zoom(edge,lv_img_get_zoom(base));
    lv_obj_set_pos(edge,lv_obj_get_x(base)+(i==0?-offset:i==1?offset:0),
                        lv_obj_get_y(base)+(i==2?-offset:i==3?offset:0));
    lv_obj_set_style_img_recolor(edge,lv_color_hex(0x216eb0),0);
    lv_obj_set_style_img_recolor_opa(edge,LV_OPA_COVER,0);
    lv_obj_move_background(edge);
  }
}

#include "PetopiaRoom.h"
static void showCloseUp();
#include "WardrobeUI.h"

static void showCloseUp() {
  if(!background("zoom",showCloseUp)) return;
  auto *cat=roomCat(true);
  if(!cat){
    errorScreen("Cat artwork unavailable.",showCloseUp,true);
    return;
  }
  auto *area=surface(lv_scr_act(),0,0,480,480);
  lv_obj_add_flag(area,LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(area,[](lv_event_t *e){
    auto *cat=static_cast<RoomCat*>(lv_event_get_user_data(e));
    if(cat->dressing)return;
    if(!cat->timer){showPetHome();return;}
    if(!cat->leaving){
      cat->leaving=true;
      cat->exitAt=lv_tick_get();
    }
  },LV_EVENT_CLICKED,cat);
  closet::attach(cat);
  animate(fadeCover(),coverOpacity,160,0,160,0,[](lv_anim_t *a){
    lv_obj_del_async(static_cast<lv_obj_t*>(a->var));
  });
}

static void showFood();
static void playMeal(){
  if(!background("home",showPetHome)) return;
  panel(surface(lv_scr_act(),100,209,108,10),0x793c00,5);
  auto *cat=roomCat(false,true);
  if(!cat || !cat->timer || !sprite(lv_scr_act(),bags[adoption.pet().appearance.coat],119,144)){
    showPetHome();
    return;
  }
  cat->bag=lv_obj_get_child(lv_scr_act(),-1);
  lv_img_set_pivot(cat->bag,35,33);
  for(int i=0;i<6;i++){
    cat->bites[i]=surface(lv_scr_act(),0,0,9,9);
    panel(cat->bites[i],i%2?0x965024:0xf4b44c,5);
  }
  if(sprite(lv_scr_act(),"love",105,208)){
    cat->heart=lv_obj_get_child(lv_scr_act(),-1);
    lv_img_set_pivot(cat->heart,88,80);
    lv_obj_add_flag(cat->heart,LV_OBJ_FLAG_HIDDEN);
  }
  cat->start=lv_tick_get();
  cat->mealFrame(0);
}

static void showFood(){
  if(!adoption.pet().hasStarterFood){showPetHome();return;}
  if(!background(nullptr,showFood,22)) return;
  if(!sprite(lv_scr_act(),bags[adoption.pet().appearance.coat],199,214)){
    errorScreen("Snack artwork unavailable.",showFood,true);
    return;
  }
  auto *bag=lv_obj_get_child(lv_scr_act(),-1);
  lv_img_set_pivot(bag,35,33);
  animate(bag,[](void *p,int32_t z){lv_img_set_zoom(static_cast<lv_obj_t*>(p),z);},256,582,260);
  auto *text=message(lv_scr_act(),"",95,82,290);
  lv_obj_set_style_text_color(text,blue(),0);
  lv_label_set_text_fmt(text,"Do you want to feed\n%s?",adoption.pet().name);
  hit(lv_scr_act(),114,342,104,102,[](lv_event_t*){showPetHome();});
  hit(lv_scr_act(),262,342,104,102,[](lv_event_t*){
    // Commit inventory and charge together before the first animation frame.
    if(adoption.feedStarterFood(saveStarter)!=StarterAction::Saved){
      errorScreen("Couldn't save. Your snack is still here.",showFood,false);
      return;
    }
    playMeal();
  });
}

static void showPetHome() {
  if (!background("home", showPetHome)) return;
  const auto &pet=adoption.pet();
  auto *cat=roomCat(false);
  if(!cat){
    errorScreen("Cat artwork unavailable.",showPetHome,true);
    return;
  }
  hit(lv_scr_act(),143,288,146,145,[](lv_event_t*){showCloseUp();});
  panel(surface(lv_scr_act(),100,209,108,10),0x793c00,5);
  if(pet.hasStarterFood) {
    if(!sprite(lv_scr_act(),bags[pet.appearance.coat],119,144)){
      errorScreen("Snack artwork unavailable.",showPetHome,true);
      return;
    }
    hit(lv_scr_act(),107,129,94,90,[](lv_event_t*){showFood();});
  }
  addBack();
}

static void continueGame() {
  replayingIntro = false;
  adoption = StarterAdoption{};
  StarterRecord record{};
  const size_t length = prefs.getBytesLength(starterKey);
  if (length) {
    if (length != record.size() ||
        prefs.getBytes(starterKey, record.data(), record.size()) != record.size() ||
        !adoption.restore(record)) {
      errorScreen("Couldn't read your saved pet. Try reopening Petopia.", showEntryMenu, false);
      return;
    }
    showPetHome();
    return;
  }
  startIntro(false);
}

static void showEntryMenu() {
  replayingIntro = false;
  adoption = StarterAdoption{};
  clearPage(PETOPIA_PLAY);
  auto *root = lv_scr_act();
  lv_obj_set_style_bg_color(root, navSand(), 0);
  auto *heading = message(root, "Petopia", 90, 104, 300);
  lv_obj_set_style_text_font(heading, &lv_font_montserrat_24, 0);
  lv_obj_set_style_text_color(heading, blue(), 0);
  control(root, prefs.getBytesLength(starterKey) ? "Continue" : "Start Game",
          117, 162, 246, [](lv_event_t *) { continueGame(); }, 0x087d70);
  auto *dev = message(root, "Developer Mode", 80, 239, 320);
  lv_obj_set_style_text_color(dev, blue(), 0);
  control(root, "Replay Intro", 117, 270, 246, [](lv_event_t *) { startIntro(true); });
  auto *note = message(root, "Replay won't change your save.", 80, 335, 320);
  lv_obj_set_style_text_color(note, blue(), 0);
  addBack();
}

}  // namespace petopia

static void showPetopia() {
  using namespace petopia;
  if (petopiaAssetsBusy || !mountCard()) {
    showAssets();
    return;
  }
  restoreAssetPack();
  if (activePackSlot < 0 || activePackRecord.revision < 2) {
    showAssets();
    return;
  }
  showEntryMenu();
}
