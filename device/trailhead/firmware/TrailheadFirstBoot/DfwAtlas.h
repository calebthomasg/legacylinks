#pragma once
#include <stdint.h>
#include <string.h>
#include <algorithm>

// One 768x768 RGB565 window, shared with the original field map.
// Tile indices are row-major within a level. Payloads need not be sequential.
namespace dfwAtlas {
constexpr int maxZoom=32768;
constexpr uint32_t indexEnd=24+4*196605;
constexpr uint32_t expectedBytes=243292260;
constexpr const char *path="/trailhead/dfw-streets.bin";
struct Window {
  int left=-1,top=-1,zoom=-1;
  void reset(){zoom=-1;}
  template<class Reader> bool valid(Reader &f){
    char id[8];
    return f.size()==expectedBytes && f.seek(0) && f.read((uint8_t*)id,8)==8 && !memcmp(id,"DFW2025A",8);
  }
  template<class Reader> bool tile(Reader &f,uint32_t index,uint16_t *dst,const uint16_t *colors){
    uint32_t address;
    if(!f.seek(24+4*index)||f.read((uint8_t*)&address,4)!=4||
       address<indexEnd||address>=f.size()||!f.seek(address))return false;
    uint16_t buf[1024];
    unsigned done=0;
    while(done<65536){
      size_t bytes=f.read((uint8_t*)buf,sizeof(buf));
      if(!bytes||bytes%2)return false;
      for(size_t i=0;i<bytes/2&&done<65536;i++){
        unsigned n=buf[i]>>4,c=buf[i]&15;
        if(!n||n>65536-done||c>=8)return false;
        while(n){
          unsigned part=std::min(n,256-(done%256));
          std::fill_n(dst+768*(done/256)+done%256,part,colors[c]);
          done+=part;n-=part;
        }
      }
    }
    return true;
  }
  int origin(int offset,int scale) const {
    return std::min(-offset/256,std::max(0,3*(scale/256)-3));
  }
  bool current(int x,int y,int scale) const {
    return zoom==scale&&left==origin(x,scale)&&top==origin(y,scale);
  }
  template<class Reader> bool load(Reader &f,uint16_t *dst,int x,int y,int scale){
    reset();
    if(scale<160||scale>maxZoom||!valid(f))return false;
    uint16_t colors[8];
    if(f.read((uint8_t*)colors,16)!=16)return false;
    int factor=std::max(1,scale/256),cols=3*factor;
    left=origin(x,scale);top=origin(y,scale);
    int base=3*(factor*factor-1);
    for(int row=0;row<3;row++)
      for(int col=0;col<3;col++)
        if(!tile(f,base+(top+row)*cols+left+col,dst+row*256*768+col*256,colors))return false;
    zoom=scale;
    return true;
  }
};
}
