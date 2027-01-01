#pragma once
// RGB565 room + transparent bed, composed once into the existing scene buffer.
// The animated cat, clothing, food and interactive objects stay above the scene.
namespace petopia { namespace home {
#include "home-art.inc"
struct Choice {uint8_t wall,bed;};
static_assert(sizeof(Choice)==2);
static Choice saved{},draft{};
static bool editing=false;
static int width(){return 480;}
static void layer(uint16_t *dst,const uint8_t *runs,bool overlay){
  unsigned pos=0;
  while(pos<width()*480u){
    unsigned id=*runs++;
    if(id>=192)id=((id-192)<<8)|*runs++;
    if(id>=sizeof(triples)/5)return;
    const auto *r=triples+id*5;
    const unsigned count=r[0]+256u*r[1],color=r[2]+256u*r[3],a=r[4];
    if(!count||count>width()*480u-pos)return;
    if(overlay&&!a){pos+=count;continue;}
    for(unsigned i=0;i<count;i++,pos++){
      if(!overlay||a==255){dst[pos]=color;continue;}
      const unsigned old=dst[pos];
      unsigned mixed=0;
      for(unsigned shift:{0u,5u,11u}){
        const unsigned mask=shift==5?63:31;
        mixed|=((((color>>shift)&mask)*a+((old>>shift)&mask)*(255-a)+127)/255)<<shift;
      }
      dst[pos]=mixed;
    }
  }
}
static void paint(uint16_t *dst,bool zoom){
  const auto choice=editing?draft:saved;
  layer(dst,(zoom?walls1:walls0)[choice.wall],false);
  layer(dst,(zoom?beds1:beds0)[choice.bed],true);
}
static void attach();
}
}
