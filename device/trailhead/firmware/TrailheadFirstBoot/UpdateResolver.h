#pragma once
#include <esp_netif.h>
#include <lwip/dns.h>
#include <lwip/netdb.h>

// Only the updater worker enters this path. Keep the original host for SNI,
// verification and the HTTP request. Never store a CDN address in preferences.
namespace updateResolver {
static bool resolve(const char *host){
  struct addrinfo hints={}, *answer=nullptr;
  hints.ai_family=AF_INET;
  hints.ai_socktype=SOCK_STREAM;
  int result=getaddrinfo(host,nullptr,&hints,&answer);
  bool ok=result==0 && answer;
  if(answer) freeaddrinfo(answer);
  return ok;
}

struct TemporaryResolver {
  ip_addr_t saved{}, alternate{};
  static esp_err_t install(void *p){
    auto &s=*static_cast<TemporaryResolver*>(p);
    s.saved=*dns_getserver(0);
    IP_ADDR4(&s.alternate,1,1,1,1);
    dns_setserver(0,&s.alternate);
    return ESP_OK;
  }
  static esp_err_t restore(void *p){
    auto &s=*static_cast<TemporaryResolver*>(p);
    // A new DHCP lease takes priority over the snapshot.
    if(ip_addr_cmp(dns_getserver(0),&s.alternate)) dns_setserver(0,&s.saved);
    return ESP_OK;
  }
};

enum class Result { Ready, Offline, Unresolved, RestoreFailed };
static Result lookup(bool backup){
  if(WiFi.status()!=WL_CONNECTED) return Result::Offline;
  const char *host="www.legacylinks.io";
  if(resolve(host)) return Result::Ready;
  if(WiFi.status()!=WL_CONNECTED) return Result::Offline;
  if(!backup) return Result::Unresolved;
  TemporaryResolver scoped;
  if(esp_netif_tcpip_exec(TemporaryResolver::install,&scoped)!=ESP_OK)
    return Result::Unresolved;
  // lwIP caches the answer for its DNS TTL. Restore before the TLS handshake.
  bool ok=resolve(host);
  if(esp_netif_tcpip_exec(TemporaryResolver::restore,&scoped)!=ESP_OK &&
     esp_netif_tcpip_exec(TemporaryResolver::restore,&scoped)!=ESP_OK)
    return Result::RestoreFailed;
  if(WiFi.status()!=WL_CONNECTED) return Result::Offline;
  return ok?Result::Ready:Result::Unresolved;
}
}
