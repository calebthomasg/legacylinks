#pragma once
// Bounded, allocation-free NMEA diagnostics. Independent of the navigation parser.
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <stdlib.h>
#include <stdio.h>

namespace gpsReception {
constexpr uint32_t positionAge=3500, skyAge=15000;
enum Kind { GGA, RMC, GSA, GSV, CONFIG, OTHER };
struct Satellite { char talker[3]; uint16_t prn; int16_t cn0; };
struct Sky {
 char talker[3]={};
 unsigned expected=0,next=0,pendingTotal=0,pendingCount=0,total=0,count=0;
 uint32_t assemblingAt=0,receivedAt=0;
 bool complete=false;
 Satellite pending[40]={},satellites[40]={};
};
struct Reading {
 bool known=false;
 unsigned inView=0, measured=0, count=0;
 Satellite strongest[10]={};
};
inline bool fresh(bool seen,uint32_t at,uint32_t now,uint32_t age){return seen&&now-at<=age;}
inline int hex(char c){if(c>='0'&&c<='9')return c-'0';if(c>='A'&&c<='F')return c-'A'+10;if(c>='a'&&c<='f')return c-'a'+10;return -1;}
inline bool checksum(const char *s){
 if(!s||*s!='$')return false;
 unsigned sum=0;const char *p=s+1;for(;*p&&*p!='*';++p)sum^=uint8_t(*p);
 if(*p!='*'||!p[1]||!p[2])return false;
 int hi=hex(p[1]),lo=hex(p[2]);if(hi<0||lo<0||sum!=unsigned(hi*16+lo))return false;
 p+=3;while(*p=='\r'||*p=='\n')++p;return !*p;
}
inline bool number(const char *s,unsigned max,unsigned &value){
 if(!s||!*s)return false;
 value=0;
 for(;*s;++s){if(*s<'0'||*s>'9')return false;value=value*10+unsigned(*s-'0');if(value>max)return false;}
 return true;
}
struct Monitor {
 uint32_t valid=0,bad=0,parseFailures=0,bytes=0,probeErrors=0,lastValid=0,started=0;
 unsigned lastProbeError=0;
 uint32_t at[5]={};bool seen[5]={};
 char raw[5][128]={};
 int quality=-1,used=-1,fixMode=-1,rmcActive=-1;
 int ack314=-1,ack220=-1;
 uint32_t ggaAt=0,gsaAt=0,rmcAt=0;
 bool ggaSeen=false,gsaSeen=false,rmcSeen=false;
 Sky sky[8]={};
 void invalidate(){
  for(auto &g:sky)g=Sky{};
  memset(seen,0,sizeof(seen));memset(raw,0,sizeof(raw));memset(at,0,sizeof(at));
  ggaSeen=gsaSeen=rmcSeen=false;quality=used=fixMode=rmcActive=-1;ack314=ack220=-1;
 }
 void reset(uint32_t now){
  invalidate();valid=bad=parseFailures=bytes=probeErrors=lastValid=0;lastProbeError=0;started=now;
 }
 Kind ingest(const char *sentence,uint32_t now){
  if(!checksum(sentence)){++bad;return OTHER;}
  ++valid;lastValid=now;
  char line[128];size_t len=strcspn(sentence,"*");
  if(len>=sizeof(line)){++parseFailures;return OTHER;}
  memcpy(line,sentence,len);line[len]=0;
  char *f[32]={};unsigned n=1;f[0]=line;
  for(char *p=line;*p&&n<32;++p)if(*p==','){*p=0;f[n++]=p+1;}
  Kind k=OTHER;
  if(strlen(f[0])==6){
   const char *type=f[0]+3;
   if(!strcmp(type,"GGA"))k=GGA;else if(!strcmp(type,"RMC"))k=RMC;
   else if(!strcmp(type,"GSA"))k=GSA;else if(!strcmp(type,"GSV"))k=GSV;
  }
  if(!strncmp(f[0],"$PMTK",5)||!strncmp(f[0],"$PGTOP",6))k=CONFIG;
  if(k!=OTHER){seen[k]=true;at[k]=now;snprintf(raw[k],sizeof(raw[k]),"%s",sentence);raw[k][strcspn(raw[k],"\r\n")]=0;}
  unsigned a,b,c;
  if(k==GGA){
   ggaSeen=true;ggaAt=now;quality=used=-1;
   if(n>7&&number(f[6],9,a)&&number(f[7],99,b)){quality=int(a);used=int(b);}else ++parseFailures;
  }else if(k==RMC){
   rmcSeen=true;rmcAt=now;rmcActive=-1;
   if(n>2&&(!strcmp(f[2],"A")||!strcmp(f[2],"V")))rmcActive=*f[2]=='A';else ++parseFailures;
  }else if(k==GSA){
   gsaSeen=true;gsaAt=now;fixMode=-1;
   if(n>2&&number(f[2],3,a)&&a>=1)fixMode=int(a);else ++parseFailures;
  }else if(k==CONFIG&&!strcmp(f[0],"$PMTK001")&&n>=3&&number(f[1],999,a)&&number(f[2],3,b)){
   if(a==314)ack314=int(b);
   if(a==220)ack220=int(b);
  }else if(k==GSV){
   if(n<4||!number(f[1],20,a)||!number(f[2],20,b)||!number(f[3],99,c)||a<1||b<1||b>a){++parseFailures;return k;}
   Sky *g=nullptr;
   for(auto &s:sky)if(s.talker[0]==f[0][1]&&s.talker[1]==f[0][2]){g=&s;break;}
   if(!g)for(auto &s:sky)if(!s.talker[0]){g=&s;s.talker[0]=f[0][1];s.talker[1]=f[0][2];break;}
   if(!g){++parseFailures;return k;}
   if(b==1){g->expected=a;g->next=1;g->pendingTotal=c;g->pendingCount=0;g->assemblingAt=now;}
   if(g->expected!=a||g->next!=b||g->pendingTotal!=c||now-g->assemblingAt>skyAge){g->next=0;++parseFailures;return k;}
   for(unsigned i=4;i+3<n;i+=4){
    unsigned prn,snr;
    if(!number(f[i],999,prn)||!prn)continue;
    if(g->pendingCount>=40)continue;
    auto &s=g->pending[g->pendingCount++];
    memcpy(s.talker,g->talker,3);s.prn=uint16_t(prn);s.cn0=number(f[i+3],99,snr)?int16_t(snr):-1;
   }
   if(b==a){
    g->total=c;g->count=g->pendingCount;memcpy(g->satellites,g->pending,g->count*sizeof(Satellite));
    g->complete=true;g->receivedAt=now;g->next=0;
   }else ++g->next;
  }
  return k;
 }
 Reading reading(uint32_t now)const{
  Reading out;
  bool combined=false;for(const auto &g:sky)if(g.talker[0]=='G'&&g.talker[1]=='N'&&fresh(g.complete,g.receivedAt,now,skyAge))combined=true;
  for(const auto &g:sky){
   if(!fresh(g.complete,g.receivedAt,now,skyAge))continue;
   if(combined&&strcmp(g.talker,"GN"))continue; // use combined OR separate constellations, never both
   out.known=true;out.inView+=g.total;
   for(unsigned i=0;i<g.count;++i){
    const auto &s=g.satellites[i];if(s.cn0<=0)continue;
    ++out.measured;
    unsigned pos=0;while(pos<out.count&&out.strongest[pos].cn0>=s.cn0)++pos;
    if(pos>=10)continue;
    if(out.count<10)++out.count;
    for(unsigned j=out.count-1;j>pos;--j)out.strongest[j]=out.strongest[j-1];
    out.strongest[pos]=s;
   }
  }
  return out;
 }
};
inline void command(char *out,size_t cap,const char *body){
 unsigned sum=0;for(const char *p=body;*p;++p)sum^=uint8_t(*p);
 snprintf(out,cap,"$%s*%02X",body,sum);
}
}
