"""Exercise production save logic and every sprite without LVGL hardware."""
from pathlib import Path
import subprocess, tempfile
src = Path(__file__).resolve().parents[1] / "firmware/TrailheadFirstBoot"
logic = (src/"Wardrobe.h").read_text().split("static lv_obj_t *draw")[0].replace('#pragma once','')
test = r"""
#include <array>
#include <cstdint>
#include <cstring>
#include <cassert>
bool replayingIntro=false;
struct {uint64_t id=42; auto pet() -> decltype(*this) {return *this;}} adoption;
struct {
  uint8_t flags=0, data[4]{};
  int getUChar(const char *key,int){assert(!strcmp(key,"fieldFinds")); return flags;}
  size_t getBytesLength(const char*){return 4;}
  size_t getBytes(const char*,void *out,size_t n){memcpy(out,data,n);return n;}
  size_t putBytes(const char*,const void *in,size_t n){memcpy(data,in,n);return n;}
} prefs;
""" + logic + r"""
}
int main(){
  using namespace closet;
  Look old{{10,10,10,10}}, holiday{{11,11,11,11}}, prize{{14,0,0,12}};
  assert(save(old)&&read()==old);
  assert(count(0)==13 && count(1)==11 && count(2)==11 && count(3)==12);
  assert(save(holiday)&&read()==holiday);
  assert(!save(prize)&&read()==holiday);
  replayingIntro=true;
  assert(save(prize)&&read()==prize);
  replayingIntro=false;
  assert(read()==holiday);
  prefs.flags=4;
  assert(count(0)==14 && save(prize)&&read()==prize);
  assert(!strcmp(item(0,14).name,"Diamond ball cap"));
  assert(!strcmp(item(3,12).name,"Mini Dinglehopper"));
  assert(!save({{15,0,0,0}}));
  size_t pos=0;
  for(auto &art:catalog){
    assert(art.offset==pos);
    int remaining=art.w*art.h;
    while(remaining>0){assert(pos+4<=sizeof runs && runs[pos]);remaining-=runs[pos];pos+=4;}
    assert(!remaining);
  }
  assert(pos==sizeof runs);
}
"""
with tempfile.TemporaryDirectory() as d:
    exe=Path(d)/"wardrobe"
    subprocess.run(["g++","-std=c++11","-I",src,"-x","c++","-","-o",exe],input=test,text=True,check=True)
    subprocess.run([exe],check=True)
