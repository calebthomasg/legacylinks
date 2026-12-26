#pragma once
#include "DfwParts.h"
#include <miniz.h>
namespace dfwWifi {
constexpr uint32_t block=131072,partSize=4194304;
constexpr unsigned count=sizeof(parts)/sizeof(parts[0]);
static_assert((dfwAtlas::expectedBytes+partSize-1)/partSize==count,"Map size");
static std::atomic<int> percent{0};
static std::atomic<bool> cancel{false};
constexpr const char *partial="/trailhead/dfw-2025a.part";
static bool receive(esp_http_client_handle_t http,uint8_t *data,size_t bytes){
  while(bytes&&!cancel.load()){
    int n=esp_http_client_read(http,(char*)data,std::min(bytes,size_t(4096)));
    if(n<=0)return false;
    bytes-=n;data+=n;
  }
  return !bytes;
}
static bool fetch(File &file,unsigned i,uint8_t *buf){
  char url[128];
  snprintf(url,sizeof(url),"https://www.legacylinks.io/firmware/trailhead/maps/dfw-2025a/%02u.bin",i);
  auto http=openCloudHTTP(url);
  if(!http)return false;
  size_t left=parts[i].bytes;
  bool ok=esp_http_client_get_content_length(http)==left&&file.seek(i*partSize);
  uint32_t remain=std::min(partSize,dfwAtlas::expectedBytes-i*partSize);
  while(ok&&remain){
    uint32_t len=0;
    size_t n=std::min(remain,block);
    ok=left>=4&&receive(http,(uint8_t*)&len,4)&&len>0&&len<=block+1024&&len<=left-4&&
       receive(http,buf+block,len)&&
       tinfl_decompress_mem_to_mem(buf,n,buf+block,len,TINFL_FLAG_PARSE_ZLIB_HEADER)==n&&
       file.write(buf,n)==n;
    if(ok){remain-=n;left-=4+len;}
  }
  closeCloudHTTP(http);
  file.flush();
  return ok&&left==0;
}
static bool verified(File &file,unsigned i,uint8_t *buf){
  uint32_t start=i*partSize,remain=std::min(partSize,dfwAtlas::expectedBytes-start);
  if(file.size()<start+remain||!file.seek(start))return false;
  mbedtls_sha256_context ctx;mbedtls_sha256_init(&ctx);mbedtls_sha256_starts(&ctx,0);
  while(remain&&!cancel.load()){
    size_t n=std::min(remain,block);
    if(file.read(buf,n)!=n)break;
    mbedtls_sha256_update(&ctx,buf,n);
    remain-=n;
  }
  uint8_t digest[32];mbedtls_sha256_finish(&ctx,digest);mbedtls_sha256_free(&ctx);
  char hex[65];
  for(unsigned k=0;k<32;k++)snprintf(hex+2*k,3,"%02x",unsigned(digest[k]));
  return !remain&&!strcmp(hex,parts[i].digest);
}
// Reuse the inactive 768-square framebuffer. Only verified data goes live.
static int install(uint8_t *buf){
  File file=SD_MMC.open(partial,SD_MMC.exists(partial)?"r+":"w+");
  if(!file||file.size()>dfwAtlas::expectedBytes)return -1;
  if(SD_MMC.totalBytes()-SD_MMC.usedBytes()<dfwAtlas::expectedBytes-file.size())return -2;
  for(unsigned i=0;i<count;i++){
    bool ok=verified(file,i,buf);
    for(int tries=0;!ok&&tries<3&&!cancel.load();tries++){
      if(tries)delay(1200);
      ok=fetch(file,i,buf)&&verified(file,i,buf);
    }
    if(cancel.load())return -3;
    if(!ok)return -1;
    percent.store((i+1)*100/count);
  }
  file.close();
  if(SD_MMC.exists(dfwAtlas::path))return -4;
  return SD_MMC.rename(partial,dfwAtlas::path)?1:-1;
}
}
