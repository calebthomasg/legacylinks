import sharp from "sharp";
// Render wardrobe names directly from the firmware's uncompressed 4-bit LVGL bitmap and kerning classes.
export async function titles(font,names){
 const table=name=>font.split(name+"[]")[1].split("};")[0].replace(/\/\*[\s\S]*?\*\//g,"").match(/0x[\da-f]+|-?\d+/gi).map(Number);
 const metric=name=>Number(font.match(new RegExp("\\."+name+"\\s*=\\s*(\\d+)"))?.[1]);
 const bits=table("glyph_bitmap"),left=table("kern_left_class_mapping"),right=table("kern_right_class_mapping"),kern=table("kern_class_values");
 const glyphs=Array.from(font.matchAll(/\{\.bitmap_index[^}]+/g),m=>m[0].match(/-?\d+/g).map(Number));
 const columns=metric("right_class_cnt"),height=metric("line_height"),baseline=height-metric("base_line");
 if(metric("bpp")!==4||metric("bitmap_format")!==0||metric("range_start")!==32||glyphs.length!==96||!columns||height>40)throw Error("Unsupported font");
 const out=Buffer.alloc(194*80*names.length);
 function shape(line){
   let width=0;
   const glyph=[];
   for(let i=0;i<line.length;i++){
     const id=line.charCodeAt(i)-31,next=line.charCodeAt(i+1)-31;
     const [offset,advance,w,h,x,y]=glyphs[id];
     const k=left[id]&&right[next]?kern[(left[id]-1)*columns+right[next]-1]:0;
     glyph.push({offset,w,h,x:x+width,y:baseline-h-y});
     width+=Math.floor((advance+k+8)/16);
   }
   return {width,glyph};
 }
 names.forEach((name,index)=>{
   if(!/^[ -~]{1,48}$/.test(name))throw Error("Unsupported title");
   const lines=[""];
   for(const word of name.split(" ")){
     const line=(lines.at(-1)+" "+word).trim();
     if(shape(line).width<=194)lines[lines.length-1]=line;
     else lines.push(word);
   }
   if(lines.length>2)throw Error("Long title");
   lines.forEach((line,row)=>{
     const {width,glyph}=shape(line);
     for(const g of glyph)for(let i=0;i<g.w*g.h;i++){
       const x=Math.floor((194-width)/2)+g.x+i%g.w,y=row*height+g.y+Math.floor(i/g.w);
       const byte=bits[g.offset+(i>>1)];
       if(byte===undefined||x<0||x>=194||y<0||y>=80)throw Error("Invalid glyph");
       out[(index*80+y)*194+x]=((byte>>(i%2?0:4))&15)*17;
     }
   });
 });
 return sharp(out,{raw:{width:194,height:80*names.length,channels:1}}).joinChannel(out,{raw:{width:194,height:80*names.length,channels:1}}).png().toBuffer();
}
