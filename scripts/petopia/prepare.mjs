// The device-only SD interface and artwork test menu surround these production definitions.
import fs from "node:fs";
export function prepare(dir){
 const first=dir+"/PetopiaFirstVisit.h";
 const source=fs.readFileSync(first,"utf8");
 const anchor="  addBack();\n}\n\nstatic void continueGame()";
 if(!source.includes(anchor))throw Error("Room navigation changed");
 const scene="} else if(scene->pixels && mountCard()) {";
 if(!source.includes(scene))throw Error("Scene loader changed");
 fs.writeFileSync(first,source.replace(anchor,"  home::attach();\n"+anchor.slice("  addBack();\n".length))
   .replace("  bool loaded=false;",`  if(desktop && fileName){
    // Match the original shelf and pillow positions without resizing the cat.
    roomOffset=!strcmp(fileName,"home")?148:!strcmp(fileName,"zoom")?166:0;
    lv_obj_set_style_pad_left(lv_scr_act(),roomOffset,0);
  }
  const size_t imageBytes=home::width()*480*sizeof(lv_color_t);
  bool loaded=false;`)
   .replace("heap_caps_malloc(sceneSize","heap_caps_malloc(imageBytes")
   .replace("scene->image.header.w = displaySize","scene->image.header.w = home::width()")
   .replace("scene->image.data_size = sceneSize","scene->image.data_size = imageBytes")
   .replace("lv_img_set_src(image, &scene->image);","lv_img_set_src(image, &scene->image); if(roomOffset)lv_obj_set_x(image,-roomOffset);")
   .replace("surface(lv_scr_act(), 0, 0, displaySize, displaySize)","surface(lv_scr_act(), -roomOffset, 0, home::width(), displaySize)")
   .replace("surface(lv_scr_act(),0,0,480,480)","surface(lv_scr_act(),-roomOffset,0,home::width(),480)")
   .replace("if(!background(nullptr,showFood,22)) return;","if(!background(nullptr,showFood,22)) return; foodPrompt=true;")
   .replace(scene,` } else if(scene->pixels && (!strcmp(fileName,"home")||!strcmp(fileName,"zoom"))){
      home::paint(reinterpret_cast<uint16_t*>(scene->pixels),!strcmp(fileName,"zoom"));
      loaded=true;
    `+scene)
   .replaceAll("  panel(surface(lv_scr_act(),100,209,108,10),0x793c00,5);",""));
 const room=dir+"/PetopiaRoom.h";
 const motion=fs.readFileSync(room,"utf8");
 if(!motion.includes("  return cat;"))throw Error("Room motion changed");
 fs.writeFileSync(room,motion.replace("  return cat;","  visibleCat=cat; return cat;"));
 const wardrobe=dir+"/WardrobeUI.h";
 const ui=fs.readFileSync(wardrobe,"utf8");
 if(!ui.includes("hit(root,x,110+i*68"))throw Error("Wardrobe navigation changed");
 fs.writeFileSync(wardrobe,ui.replace("hit(root,x,110+i*68","hit(root,roomOffset?770-roomOffset:x,110+i*68"));
 const header=fs.readFileSync(dir+"/Petopia.h","utf8");
 const take=(from,to)=>{
   const a=header.indexOf(from),b=header.indexOf(to,a+1);
   if(a<0||b<0)throw Error("Petopia.h adapter boundary changed");
   return header.slice(a,b);
 };
 fs.writeFileSync(dir+"/layers.inc",[
   take("constexpr int canvas","static unsigned"),
   take("struct Layer {","static Layer layers"),
   take("static void releaseLayers","template<size_t N>")
 ].join("\n"));
}
