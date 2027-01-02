#pragma once
#include <stdint.h>
namespace petopia::travel {
constexpr uint32_t mileMillimeters=1609344;
constexpr bool tenMiles(uint32_t meters){
  return uint64_t(meters)*1000>=10*mileMillimeters;
}
constexpr uint32_t hundredths(uint32_t meters){
  // Round to the nearest hundredth without displaying 10.00 before the award.
  auto n=(uint64_t(meters)*100000+mileMillimeters/2)/mileMillimeters;
  return n==1000&&!tenMiles(meters)?999:uint32_t(n);
}
static_assert(!tenMiles(16093)&&tenMiles(16094));
static_assert(hundredths(966)==60&&hundredths(16093)==999&&hundredths(16094)==1000);
}
