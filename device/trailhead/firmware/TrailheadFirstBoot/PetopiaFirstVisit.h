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
static lv_obj_t *caption;
static lv_obj_t *heading;
static lv_obj_t *catViewport;
static lv_obj_t *displayedCat;
static lv_obj_t *outgoingCat;
static lv_obj_t *confirmation;
static lv_obj_t *carouselControls;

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
  backArrow([](lv_event_t *) { showDashboard(); }, navSand());
}

struct SceneImage {
  lv_img_dsc_t image{};
  uint8_t *pixels = nullptr;
};

static bool background(const char *fileName, void (*retry)()) {
  clearPage(PETOPIA_PLAY);
  bool loaded = false;
  auto *scene = new (std::nothrow) SceneImage;
  if (scene && mountCard()) {
    ArtworkFile file(String(fileName) + ".rgb565", "/trailhead/petopia/scenes/");
    if (file && file.size() == sceneSize) {
      scene->pixels = static_cast<uint8_t *>(heap_caps_malloc(sceneSize, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT));
      loaded = scene->pixels && file.read(scene->pixels, sceneSize) == sceneSize;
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
  control(lv_scr_act(), LV_SYMBOL_LEFT, 32, 206, 48, [](lv_event_t *) {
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

static const char *const welcomeLines[] = {
  "Welcome to Petopia, baby. I'm Minnie, and this is my Pet Shop.",
  "Now, I hear you're looking for a little companion to take treasure hunting.",
  "You're in luck! Five sweet little cats need a home.",
  "Come meet these babies!",
  "Now, don't ask me which one's my favorite. I've managed to narrow it down to five.",
  "Whoever you choose can come treasure hunting with you.",
  "And keep an eye on those treasure boxes. You might find another pet or a variation you've never seen before.",
  "I'm still looking for a few myself.",
  "Use the arrows to meet these babies. When one steals your heart, tap theirs.",
};

static lv_obj_t *speech(const char *line, int y, int height = 92, int width = 292) {
  auto *box = surface(lv_scr_act(), (displaySize - width) / 2, y, width, height);
  panel(box, 0x0f1d3a, 16);
  auto *words = message(box, line, 10, 7, width - 20);
  lv_obj_center(words);
  return words;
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

static void nextArrow(lv_event_cb_t advance) {
  // Keep the tap area clear of the heart and the confirmation buttons.
  auto *key=hit(lv_scr_act(),325,355,68,68,advance);
  panel(key,0x0f1d3a,34);
  static const lv_point_t chevron[]={{26,18},{42,34},{26,50}};
  auto *line=lv_line_create(key);
  lv_line_set_points(line,chevron,3);
  lv_obj_set_style_line_width(line,5,0);
  lv_obj_set_style_line_color(line,navSand(),0);
  lv_obj_clear_flag(line,LV_OBJ_FLAG_CLICKABLE);
}

static void layoutCaption() {
  if(lineIndex<2) return;
  const bool busy=lineIndex<4;
  auto *box=lv_obj_get_parent(caption);
  lv_obj_update_layout(caption);
  const int height=lv_obj_get_height(caption)+24;
  lv_obj_set_height(box,height);
  lv_obj_set_y(box,busy?252:233-height/2);
  lv_obj_center(caption);
}

static void introFrame() {
  const bool counter=lineIndex<2;
  if (!background(counter?"shop":lineIndex<4?"busy":"minnie",introFrame)) return;
  if(counter) caption=speech(welcomeLines[lineIndex],72,92,320);
  else {
    const bool busy=lineIndex<4;
    auto *box=surface(lv_scr_act(),busy?271:299,150,busy?163:153,192);
    panel(box,0x0f1d3a,17);
    caption=message(box,welcomeLines[lineIndex],10,12,busy?143:133);
    layoutCaption();
  }
  nextArrow([](lv_event_t*){
    if (++lineIndex==sizeof(welcomeLines)/sizeof(*welcomeLines)) showCarousel();
    else if (lineIndex==2 || lineIndex==4) introFrame();
    else { lv_label_set_text(caption,welcomeLines[lineIndex]); layoutCaption(); }
  });
  if(counter) addBack();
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
    lv_label_set_text(heading, "Try again");
    return;
  }
  lv_label_set_text(heading, "Choose your first pet");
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
  nextArrow([](lv_event_t*){showPetHome();});
  animate(fadeCover(),coverOpacity,255,0,280,0,[](lv_anim_t *a){
    lv_obj_del_async(static_cast<lv_obj_t*>(a->var));
  });
}

// Indexed by coats[] in Petopia.h. Both scenes use the same saved coat.
struct Treat { const char *gift; const char *bag; };
static constexpr Treat treats[]={{"gift0","bag0"},{"gift1","bag1"},{"gift2","bag2"},{"gift3","bag3"}};
static_assert(sizeof(treats)/sizeof(*treats)==coatCount,"Missing snack artwork");

static void showGift() {
  if(!background(treats[adoption.pet().appearance.coat].gift,showGift)) return;
  caption=speech("Now hold on, sugar! I always tuck a little snack in for the ride home.",292,66,306);
  nextArrow([](lv_event_t *e){
    lv_obj_del(lv_event_get_target(e));
    lv_label_set_text_fmt(caption,"This one's for %s. Tap the bag on the shelf at home!",adoption.pet().name);
    control(lv_scr_act(),"Pack 'Em Up!",148,390,184,[](lv_event_t*){leaveShop();},0x087d70);
  });
}

static void showAdopted() {
  if(!background("awe",showAdopted)) return;
  for(int i=0;i<6;++i) sparkle(i%2?356+i*6:94-i*9,162+19*i,75*i);
  caption=speech("Well, would you look at you two!",292,66,306);
  nextArrow([](lv_event_t *e){
    lv_obj_del(lv_event_get_target(e));
    lv_label_set_text_fmt(caption,"That's %s. And yes, %s knows exactly how cute they are!",adoption.pet().name,adoption.pet().name);
    nextArrow([](lv_event_t*){showGift();});
  });
}

static void roundKey(lv_obj_t *parent,const char *symbol,int x,lv_event_cb_t cb,uint32_t color,void *data=nullptr) {
  auto *key=control(parent,symbol,x,368,74,cb,color,data);
  lv_obj_set_height(key,74);
  lv_obj_set_style_radius(key,37,0);
  lv_obj_set_style_text_font(lv_obj_get_child(key,0),&lv_font_montserrat_24,0);
}

static void showConfirmation() {
  if (outgoingCat || carousel.confirming() || adoption.adopted()) return;
  carousel.openConfirmation();
  lv_obj_add_flag(carouselControls, LV_OBJ_FLAG_HIDDEN);
  confirmation = surface(lv_scr_act(), 0, 0, displaySize, displaySize);
  lv_obj_add_flag(confirmation, LV_OBJ_FLAG_CLICKABLE);
  auto *box = surface(confirmation, 94, 313, 292, 50);
  panel(box, 0x0f1d3a, 14);
  auto *prompt = message(box, "Take this little one home?", 8, 0, 276);
  lv_obj_center(prompt);
  roundKey(confirmation, LV_SYMBOL_CLOSE, 143, [](lv_event_t *) {
    carousel.keepBrowsing();
    lv_obj_clear_flag(carouselControls, LV_OBJ_FLAG_HIDDEN);
    lv_obj_del(confirmation);
    confirmation = nullptr;
  }, 0xc44850);
  roundKey(confirmation, LV_SYMBOL_OK, 263, [](lv_event_t *event) {
    static const char *const names[] = {"Biscuit", "Pepper", "Juniper", "Maple", "Pebble", "Clover", "Pippin", "Mochi",
                                         "Fig", "Bean", "Pickle", "Waffles", "Dumpling", "Olive", "Sprout", "Poppy"};
    const uint64_t high = esp_random();
    const uint64_t id = (high << 32) | esp_random();
    const char *name = names[esp_random() % (sizeof(names) / sizeof(*names))];
    if (adoption.confirm(carousel, id ? id : 1, name, saveStarter) != StarterAction::Saved) {
      auto *text = static_cast<lv_obj_t *>(lv_event_get_user_data(event));
      lv_label_set_text(text, "Couldn't save. Tap the check to retry.");
      return;
    }
    showAdopted();
  }, 0x087d70, prompt);
}

static void showCarousel() {
  if (!background("carousel", showCarousel)) return;
  outgoingCat = nullptr;
  catViewport = surface(lv_scr_act(), 0, 97, displaySize, 220);
  displayedCat = drawCat(catViewport, carousel.visibleCat(), 137, 0, 220);
  if (!displayedCat) {
    errorScreen("Cat artwork unavailable. Open Artwork updates to retry.", showCarousel, true);
    return;
  }
  carouselControls = surface(lv_scr_act(), 0, 0, displaySize, displaySize);
  heading=message(carouselControls,"Choose your first pet",82,61,316);
  lv_obj_set_style_text_font(heading,&lv_font_montserrat_24,0);
  lv_obj_set_style_text_color(heading,blue(),0);
  static const lv_point_t left[]={{20,0},{0,20},{20,40}};
  static const lv_point_t right[]={{0,0},{20,20},{0,40}};
  for(int side=0;side<2;++side){
    auto *arrow=lv_line_create(carouselControls);
    lv_line_set_points(arrow,side?right:left,3);
    lv_obj_set_style_line_width(arrow,6,0);
    lv_obj_set_style_line_color(arrow,navSand(),0);
    lv_obj_set_pos(arrow,side?428:32,203);
  }
  hit(carouselControls,6,170,86,106,[](lv_event_t*){browse(false);});
  hit(carouselControls,388,170,86,106,[](lv_event_t*){browse(true);});
  if(!sprite(carouselControls,"love",152,317)){
    errorScreen("Heart artwork unavailable.",showCarousel,true);
    return;
  }
  hit(carouselControls,172,335,136,118,[](lv_event_t*){showConfirmation();});
}

static void startIntro(bool replay) {
  replayingIntro = replay;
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

static void showCloseUp() {
  if(!background("zoom",showCloseUp)) return;
  auto *cat=drawCat(lv_scr_act(),adoption.pet().appearance,140,133,248);
  if(!cat){
    errorScreen("Cat artwork unavailable.",showCloseUp,true);
    return;
  }
  roomContrast(cat);
  lv_obj_update_layout(cat);
  // Scale every trait together around the cushion as the close-up comes in.
  animate(cat,[](void *p,int32_t size){
    auto *group=static_cast<lv_obj_t*>(p);
    for(unsigned i=0;i<lv_obj_get_child_cnt(group);++i){
      auto *part=lv_obj_get_child(group,i);
      lv_img_set_pivot(part,124-lv_obj_get_x(part),240-lv_obj_get_y(part));
      // Pivot is only for the transition. End on the exact original transform.
      if(size==256) lv_img_set_pivot(part,0,0);
      lv_img_set_zoom(part,(size*265+128)/256);
    }
  },165,256,245);
  hit(lv_scr_act(),0,0,480,480,[](lv_event_t*){showPetHome();});
  animate(fadeCover(),coverOpacity,160,0,160,0,[](lv_anim_t *a){
    lv_obj_del_async(static_cast<lv_obj_t*>(a->var));
  });
}

static void showPetHome() {
  if (!background("home", showPetHome)) return;
  const auto &pet=adoption.pet();
  auto *cat=drawCat(lv_scr_act(),pet.appearance,151,302,127);
  if(!cat){
    errorScreen("Cat artwork unavailable.",showPetHome,true);
    return;
  }
  roomContrast(cat);
  hit(lv_scr_act(),143,288,146,145,[](lv_event_t*){showCloseUp();});
  panel(surface(lv_scr_act(),100,209,108,10),0x793c00,5);
  if(pet.hasStarterFood) {
    if(!sprite(lv_scr_act(),treats[pet.appearance.coat].bag,119,144)){
      errorScreen("Snack artwork unavailable.",showPetHome,true);
      return;
    }
    hit(lv_scr_act(),107,129,94,90,[](lv_event_t*){
      if(adoption.feedStarterFood(saveStarter)!=StarterAction::Saved) {
        errorScreen("Couldn't save the feeding. Your snack is still here.",showPetHome,false);
        return;
      }
      showPetHome();
      sparkle(174,300,0);
      sparkle(220,292,110);
      sparkle(245,314,220);
    });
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
