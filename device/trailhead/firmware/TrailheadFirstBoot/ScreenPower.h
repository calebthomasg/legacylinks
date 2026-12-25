#pragma once
#include <stdint.h>

// Screen standby only: no CPU sleep, no radio disconnect and no preference writes.
// GPIO0 is also a boot strap. A held button is ignored until a stable release.
struct ScreenPower {
  static constexpr uint32_t debounceMs=35, wakeGuardMs=180;
  bool awake=true, raw=false, stable=false, armed=false;
  bool contact=false, suppressContact=false, wakeGuard=false;
  uint32_t rawSince=0, wokeAt=0;

  void begin(bool pressed,uint32_t now) {
    raw=stable=pressed; armed=!pressed; rawSince=now;
  }
  // A single action on the debounced press; holding cannot retrigger it.
  bool sampleButton(bool pressed,uint32_t now) {
    if(pressed!=raw){raw=pressed;rawSince=now;}
    if(raw==stable||uint32_t(now-rawSince)<debounceMs)return false;
    stable=raw;
    if(!stable){armed=true;return false;}
    if(!armed)return false;
    armed=false;return true;
  }

  bool setAwake(bool value,uint32_t now) {
    if(value==awake)return false;
    awake=value;wakeGuard=value;wokeAt=now;
    suppressContact=contact;
    return true;
  }

  // Continue polling the touch hardware in standby to consume old reports.
  // A finger held across wake must release before it can interact again.
  bool acceptTouch(uint32_t now,bool fresh,unsigned count) {
    if(fresh){
      contact=count!=0;
      if(!contact)suppressContact=false;
    }
    if(wakeGuard&&uint32_t(now-wokeAt)>=wakeGuardMs)wakeGuard=false;
    if(!awake||wakeGuard){
      if(contact)suppressContact=true;
      return false;
    }
    return !suppressContact;
  }
};
