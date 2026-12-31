export const SLIDE_PATTERN = [4,2,2,4,.5,.5,.5,.5,2] as const;
export const DEFAULT_PHOTOS = 22;
export const MAX_PHOTOS = 80;
export const OUTRO_SECONDS = 2;
export function makeTimeline<T>(photos: T[]) {
 let duration=0;
 const slides=photos.slice(0,MAX_PHOTOS).map((photo,index)=>{
  const seconds=SLIDE_PATTERN[index%SLIDE_PATTERN.length];
  const slide={photo,start:duration,end:duration+seconds,seconds};
  duration+=seconds;return slide;
 });
 return {slides,photoSeconds:duration,total:slides.length?duration+OUTRO_SECONDS:0};
}
export function slideIndexAt(timeline:ReturnType<typeof makeTimeline>,seconds:number){
 return timeline.slides.findIndex(s=>seconds>=s.start&&seconds<s.end);
}
