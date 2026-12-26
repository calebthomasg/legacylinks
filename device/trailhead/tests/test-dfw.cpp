#include "../firmware/TrailheadFirstBoot/DfwAtlas.h"
#include <vector>
#include <fstream>
#include <cassert>
#include <cstdio>
struct Card{
  std::vector<uint8_t> bytes;
  size_t pos=0;
  size_t size(){return bytes.size();}
  bool seek(size_t p){pos=p;return p<size();}
  size_t read(uint8_t *dst,size_t n){
    n=std::min(n,size()-pos);
    memcpy(dst,bytes.data()+pos,n);pos+=n;return n;
  }
};
int main(int argc,char**argv){
  assert(argc==2);
  std::ifstream stream(argv[1],std::ios::binary|std::ios::ate);
  assert(stream);
  Card card;
  card.bytes.resize(stream.tellg());stream.seekg(0);
  assert(stream.read((char*)card.bytes.data(),card.size()));
  std::vector<uint16_t> image(768*768);
  dfwAtlas::Window win;
  assert(win.valid(card));
  unsigned tiles=0;
  for(int scale=256;scale<=32768;scale*=2){
    for(int x=0;x<3*scale;x+=768)
      for(int y=0;y<3*scale;y+=768){
        assert(win.load(card,image.data(),-x,-y,scale));tiles+=9;
        assert(win.current(-x,-y,scale));
      }
  }
  assert(tiles==196605);
  printf("%u tiles decoded\n",tiles);
  struct City{const char *name;double lon,lat;};
  for(auto city:{City{"Dallas",-96.797,32.777},City{"Fort Worth",-97.33,32.75},
      City{"Flower Mound",-97.096,33.014},City{"Irving",-96.949,32.814},
      City{"Justin",-97.296,33.084},City{"Field",-97.37838,33.041}}){
    int x=int((city.lon+98)*49152)-240,y=int((33.6-city.lat)*65536)-240;
    assert(win.load(card,image.data(),-x,-y,32768));
    int count=0;
    for(int j=0;j<480;j++)
      for(int i=0;i<480;i++)
        count+=image[(y-win.top*256+j)*768+x-win.left*256+i]!=*(uint16_t*)&card.bytes[8];
    printf("%s %d foreground pixels\n",city.name,count);assert(count>1500);
  }
  card.bytes.pop_back();assert(!win.valid(card));
}
