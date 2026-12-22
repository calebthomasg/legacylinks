#pragma once
#include <stdint.h>

// A poll without a fresh GT911 report is not a finger lift. Keep the
// contact alive until a real zero-contact frame settles. An immediate
// second press is discarded through its own release, even across scenes.
struct PetopiaTouch {
  bool down=false, settling=false, suppress=false, quiet=false;
  uint16_t x=0,y=0;
  uint32_t lifted=0;

  bool sample(uint32_t now,bool fresh,unsigned count,uint16_t px,uint16_t py) {
    if(quiet && uint32_t(now-lifted)>=290) quiet=false;
    if(fresh && count) {
      settling=false;
      if(!down && (quiet || count!=1 || px>=480 || py>=480)) suppress=true;
      if(!suppress && count==1 && px<480 && py<480) {
        x=px; y=py; down=true;
      }
    } else if(fresh && !count) {
      suppress=false;
      if(down && !settling) { settling=true; lifted=now; }
    }
    if(settling && uint32_t(now-lifted)>=55) {
      down=false; settling=false; quiet=true; lifted=now;
    }
    return down;
  }
};
