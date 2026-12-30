import {HOME_STICKERS,homeStickerLabel,homeStickerSrc,type HomeStickerKey,MAX_HOME_STICKERS} from "@/lib/home/stickers";

export function StickerPicker({count,onSelect,onEmoji,onGif,disabled}:{count:number;onSelect:(key:HomeStickerKey)=>void;onEmoji:(emoji:string)=>void;onGif:()=>void;disabled:boolean}){
 return <div className="home-sticker-picker">
  <div className="home-sticker-picker-header"><strong>Animated stickers</strong><span>{count}/{MAX_HOME_STICKERS}</span></div>
  <div className="home-sticker-grid">{HOME_STICKERS.map(([key,label])=><button key={key} type="button" disabled={disabled||count>=MAX_HOME_STICKERS} className="home-sticker-choice" onClick={()=>onSelect(key)} aria-label={`Add ${label} animated sticker`} title={label}><img src={homeStickerSrc(key)} width={50} height={50} alt="" decoding="async"/></button>)}</div>
  <div className="home-sticker-picker-header"><strong>Emojis</strong><button type="button" className="home-link" onClick={onGif} disabled={disabled}>Upload GIF</button></div>
  <div className="home-emoji-grid">{["❤️","🎉","🌟","🌈","🐾","🏕️","😂","💛"].map(emoji=><button key={emoji} type="button" className="home-sticker-choice home-emoji-choice" disabled={disabled} onClick={()=>onEmoji(emoji)} aria-label={`Add ${emoji} emoji`}>{emoji}</button>)}</div>
 </div>;
}
export function StickerStrip({keys,onRemove}:{keys:HomeStickerKey[];onRemove?:(index:number)=>void}){
 if(!keys.length)return null;
 return <div className="home-sticker-strip" aria-label="Animated stickers">{keys.map((key,i)=><div className="home-sticker-item" key={key+"-"+i}><img src={homeStickerSrc(key)} width={104} height={104} alt={homeStickerLabel(key)} decoding="async" loading={onRemove?"eager":"lazy"}/>{onRemove&&<button type="button" onClick={()=>onRemove(i)} aria-label={`Remove ${homeStickerLabel(key)} sticker`} className="home-sticker-remove">×</button>}</div>)}</div>;
}
