export const SLIDE_PATTERN = [4,2,2,4,1,1,1,1,2] as const;
// Two complete cycles plus 4+2+2 seconds; 44 seconds of photos and a 2-second branded ending.
export const DEFAULT_PHOTOS = 21;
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
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(n:number)=>{const x=clamp(n);return x*x*(3-2*x);};
// Use timeline time instead of starting independent animations on DOM mount.
// Pausing and seeking therefore pause/seek motion and crossfades too.
export function momentFrameAt<T>(timeline:ReturnType<typeof makeTimeline<T>>,seconds:number){
 const index=slideIndexAt(timeline,seconds);
 const slide=timeline.slides[index];
 if(!slide){
  if(!timeline.slides.length)return {index:-1,previousIndex:-1,opacity:0,scale:1,outro:false,logoScale:1};
  const time=Math.max(0,seconds-timeline.photoSeconds);
  return {index:-1,previousIndex:timeline.slides.length-1,opacity:smooth(time/1),scale:1,outro:true,logoScale:.88+.12*smooth(time/OUTRO_SECONDS)};
 }
 const time=seconds-slide.start;
 const transition=Math.min(.95,slide.seconds*.4);
 const startScale=slide.seconds>=4?.90:slide.seconds>=2?.92:.94;
 return {index,previousIndex:index>0&&time<transition?index-1:-1,opacity:index===0?1:smooth(time/transition),scale:startScale+(1-startScale)*smooth(time/slide.seconds),outro:false,logoScale:1};
}
