#pragma once
#include <esp_mac.h>
#include <esp_random.h>
#include "FirstLight.h"
namespace pilot {
static constexpr char origin[]="https://www.legacylinks.io";
static bool eligible=false,approving=false,ready=false;
static String secret,ticket,pin,match,lastSave;
static uint32_t started=0,due=0;
static lv_obj_t *note=nullptr;
static std::atomic<bool> running(false),finished(false);
static char body[512],reply[768];
static String sent;
static bool restoring=false,celebrate=false,setupOptions=false,cancelRequested=false;
static void screen();
static String hex(const uint8_t *bytes,size_t n){
  String out;out.reserve(n*2);
  const char *digits="0123456789abcdef";
  while(n--){auto v=*bytes++;out+=digits[v>>4];out+=digits[v&15];}
  return out;
}
static String randomString(size_t n){
  uint8_t bytes[32];esp_fill_random(bytes,n);return hex(bytes,n);
}
static void init(){
  uint8_t mac[6],digest[32];
  if(esp_efuse_mac_get_default(mac)!=ESP_OK)return;
  auto id=hex(mac,6);
  if(mbedtls_sha256((const unsigned char*)id.c_str(),id.length(),digest,0)!=0)return;
  // Pilot one uses its own image. The second slot binds only after QR, PIN,
  // parent selection and confirmation on this board. No factory secret is shipped.
  eligible=hex(digest,5)!="61e88a13b7";
  secret=prefs.getString("pilotSecret","");
  linked=eligible&&secret.length()==64&&prefs.getBool("pilotActive",false);
}
static void reset(){
  ticket="";pin="";match="";approving=false;cancelRequested=false;due=0;
}
static void start(lv_event_t*){
  if(running||finished||!eligible)return;
  if(!ready||secret.length()!=64){
    setupOptions=true;screen();return;
  }
  setupOptions=false;
  reset();ticket=randomString(16);
  char digits[10];snprintf(digits,sizeof(digits),"%08u",unsigned(esp_random()%100000000));
  pin=digits;started=millis();screen();
}
static void screen(){
  clearPage(PILOT);note=nullptr;
  if(!eligible){label("Different pilot unit",155);button("Updates",255,[](lv_event_t*){showUpdates();});return;}
  if(linked&&celebrate){
    if(!firstLight::open(true))label("You are ready!",156);
    firstLight::pill("Go to Home",360,[](lv_event_t*){celebrate=false;showDashboard();});
    return;
  }
  if(linked){
    label("LegacyLink",106);label("LL-DH-000002",155);
    note=label(lastSave.length()?"Cloud save confirmed":"Device linked",208);
    if(!prefs.isKey(petopia::starterKey))button("Check backup",245,[](lv_event_t*){
      if(!running&&!finished){restoring=true;due=0;lv_label_set_text(note,"Checking over Wi-Fi...");}
    });
    button("Home",315,[](lv_event_t*){showDashboard();});return;
  }
  if(!ticket.length()){
    if(!setupOptions&&firstLight::open(false)){
      firstLight::pill("Get started  " LV_SYMBOL_RIGHT,361,start,254);
      return;
    }
    setupOptions=true;
    navBackground();
    navLabel("Set up Dinglehopper",76,364,&lv_font_montserrat_24);
    note=navLabel("Checking Wi-Fi...",128,336,&lv_font_montserrat_16);
    firstLight::pill("Continue",185,start);
    button("Wi-Fi settings",258,[](lv_event_t*){wifiFromHome=true;showConnectionStatus();});
    button("Firmware updates",318,[](lv_event_t*){showUpdates();});
    return;
  }
  if(match.length()){
    lv_obj_set_style_bg_color(lv_scr_act(),lv_color_hex(0x10274a),0);
    navLabel("Same code on\nyour phone?",83,325,&lv_font_montserrat_24);
    auto *code=navLabel(match.c_str(),171,330,&lv_font_montserrat_24);
    lv_obj_set_style_text_letter_space(code,6,0);
    lv_obj_set_style_text_color(code,lv_color_hex(0x8aefdc),0);
    note=navLabel(approving?"Connecting...":"Confirm only if both codes match",222,380,&lv_font_montserrat_16);
    firstLight::pill("Confirm link",267,[](lv_event_t*){
      if(!approving){approving=true;due=0;lv_label_set_text(note,"Connecting...");}
    });
    auto *no=button("Decline",343,[](lv_event_t*){if(!approving){reset();screen();}},194);
    lv_obj_set_style_bg_opa(no,LV_OPA_TRANSP,0);lv_obj_set_style_shadow_width(no,0,0);
    return;
  }
  lv_obj_set_style_bg_color(lv_scr_act(),lv_color_white(),0);
  note=label("Scan with your phone",50,278);
  auto *qr=lv_qrcode_create(lv_scr_act(),236,lv_color_black(),lv_color_white());
  String url=String(origin)+"/profile/devices/activate?unit=LL-DH-000002&t="+ticket;
  if(qr&&lv_qrcode_update(qr,url.c_str(),url.length())==LV_RES_OK)lv_obj_align(qr,LV_ALIGN_TOP_MID,0,94);
  else {reset();setupOptions=true;screen();return;}
  auto *digits=label(("PIN  "+pin.substring(0,4)+" "+pin.substring(4)).c_str(),350,312);
  lv_obj_set_style_text_font(digits,&lv_font_montserrat_24,0);
  button("Cancel",392,[](lv_event_t*){if(!running&&!finished){reset();setupOptions=true;screen();}else cancelRequested=true;},160);
}
static void worker(void*){
  esp_http_client_config_t cfg={};
  cfg.url="https://sktylwlzmaraifoxtfeh.supabase.co/rest/v1/rpc/dh_pilot_unit";
  cfg.crt_bundle_attach=esp_crt_bundle_attach;cfg.timeout_ms=12000;cfg.disable_auto_redirect=true;cfg.buffer_size=4096;
  auto c=esp_http_client_init(&cfg);reply[0]=0;
  if(c){
    esp_http_client_set_method(c,HTTP_METHOD_POST);
    // Public application key. The device secret is generated on the board and never compiled in.
    esp_http_client_set_header(c,"apikey","sb_publishable_qH61z1h1gNH0vogBppLVcw_vqdXtUho");
    esp_http_client_set_header(c,"Content-Type","application/json");
    esp_http_client_set_header(c,"Accept-Encoding","identity");
    int n=strlen(body);
    if(esp_http_client_open(c,n)==ESP_OK){
      if(esp_http_client_write(c,body,n)==n&&esp_http_client_fetch_headers(c)>=0&&esp_http_client_get_status_code(c)==200){
        int used=esp_http_client_read_response(c,reply,sizeof(reply)-1);
        if(used>0&&used<int(sizeof(reply)-1))reply[used]=0;else reply[0]=0;
      }
      esp_http_client_close(c);
    }
    esp_http_client_cleanup(c);
  }
  finished=true;vTaskDelete(nullptr);
}
static String snapshot(){
  petopia::StarterRecord rec{};petopia::StarterPet pet{};
  if(prefs.getBytesLength(petopia::starterKey)!=rec.size()||
     prefs.getBytes(petopia::starterKey,rec.data(),rec.size())!=rec.size()||!petopia::decodeStarterPet(rec,pet))return "";
  uint8_t extra[5]={};char key[16];memcpy(key,"of01",4);
  const char* digits="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  for(int i=4;i<15;i++,pet.id>>=6)key[i]=digits[pet.id&63];key[15]=0;
  if(prefs.isKey(key)&&prefs.getBytes(key,extra,4)!=4)return "";
  extra[4]=prefs.getUChar("ownFinds1",0);
  return hex(rec.data(),rec.size())+hex(extra,5);
}
static bool restoreBackup(const char* saved){
  if(!saved||strlen(saved)!=86||prefs.isKey(petopia::starterKey))return false;
  uint8_t data[43];
  for(size_t i=0;i<43;i++){
    const char* digits="0123456789abcdef";
    auto a=strchr(digits,saved[2*i]),b=strchr(digits,saved[2*i+1]);
    if(!a||!b)return false;
    data[i]=uint8_t((a-digits)*16+(b-digits));
  }
  petopia::StarterRecord record{};petopia::StarterPet pet{};
  memcpy(record.data(),data,record.size());
  if(!petopia::decodeStarterPet(record,pet))return false;
  char key[16];memcpy(key,"of01",4);
  const char* digits="0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_";
  for(int i=4;i<15;i++,pet.id>>=6)key[i]=digits[pet.id&63];key[15]=0;
  return prefs.putBytes(key,data+38,4)==4 &&
    prefs.putUChar("ownFinds1",data[42]|prefs.getUChar("ownFinds1",0))==1 &&
    prefs.putBytes(petopia::starterKey,data,38)==38;
}
static void service(uint32_t now){
  if(!eligible)return;
  firstLight::update(now);
  if(cancelRequested&&!running&&!finished){reset();setupOptions=true;screen();return;}
  if(page==PILOT&&setupOptions&&!linked&&!ticket.length()&&note){
    updateLabel(note,WiFi.status()!=WL_CONNECTED?"Connect to Wi-Fi to continue":time(nullptr)<firstValidClockTime?"Setting the clock. Please wait...":secret.length()!=64?"Preparing your device...":"Wi-Fi connected. Tap Continue.");
  }
  if(finished.exchange(false)){
    running=false;due=now+4000;
    if(cancelRequested){reset();setupOptions=true;screen();return;}
    auto root=cJSON_Parse(reply);
    auto state=jsonText(root,"state");auto code=jsonText(root,"match");
    if(restoring){
      restoring=false;
      if(page==PILOT&&note){
        const char* backup=jsonText(root,"progress");
        bool ok=restoreBackup(backup);
        lv_label_set_text(note,ok?"Backup restored":!state?"Connection failed":backup?"Restore unavailable":"No backup yet");
      }
    }else if(state&&!strcmp(state,"conflict")){
      if(page==PILOT&&note)lv_label_set_text(note,"Pet conflict. Backup paused.");
      due=now+60000;
    }else if(state&&!strcmp(state,"active")){
      if(!linked){
        if(prefs.putBool("pilotActive",true)==1){linked=true;celebrate=true;reset();if(page==PILOT)screen();}
      }else if(sent.length()&&cJSON_IsTrue(cJSON_GetObjectItemCaseSensitive(root,"saved"))){
        lastSave=sent;if(page==PILOT&&note)lv_label_set_text(note,"Cloud save confirmed");
      }
    }else if(!linked&&ticket.length()&&state&&!strcmp(state,"pending")&&code&&strlen(code)==6){
      if(match!=code){approving=false;match=code;if(page==PILOT)screen();}
    }else if(!linked&&page==PILOT&&note&&ticket.length()){
      if(state&&!strcmp(state,"waiting")&&match.length()){reset();screen();}
      else lv_label_set_text(note,state?"Scan with your phone":"Retrying connection...");
    }
    if(root)cJSON_Delete(root);
  }
  if(running)return;
  if(!linked&&ticket.length()&&now-started>600000){reset();if(page==PILOT)screen();}
  ready=WiFi.status()==WL_CONNECTED&&time(nullptr)>=firstValidClockTime;
  if(!ready&&restoring){restoring=false;if(page==PILOT&&note)lv_label_set_text(note,"Connect to Wi-Fi first");}
  if(approving&&page==PILOT&&note&&!ready)updateLabel(note,"Waiting for Wi-Fi...");
  if(!ready||cloudBusy||otaEnabled||uploadAllowed||connecting||scanning||trailheadField::downloading||petopia::artworkInstallBusy())return;
  if(secret.length()!=64){
    if(prefs.isKey("pilotSecret")){ready=false;return;}
    String key=randomString(32);
    if(prefs.putString("pilotSecret",key)!=64){ready=false;return;}secret=key;
  }
  if(due&&int32_t(now-due)<0)return;
  if(!linked&&(!ticket.length()||page!=PILOT||(match.length()&&!approving)))return;
  sent=linked?snapshot():String("");
  if(restoring&&(page!=PILOT||sent.length()))restoring=false;
  if(linked&&!restoring&&(sent.length()==0||sent==lastSave)){due=now+5000;return;}
  snprintf(body,sizeof(body),"{\"device_key\":\"%s\",\"ticket\":\"%s\",\"pin\":\"%s\",\"proof\":\"%s\",\"progress\":\"%s\"}",secret.c_str(),ticket.c_str(),pin.c_str(),approving?match.c_str():"",sent.c_str());
  running=true;
  if(xTaskCreate(worker,"pilotLink",12288,nullptr,1,nullptr)!=pdPASS){running=false;due=now+5000;}
}
}
