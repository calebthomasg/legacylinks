// Host renderer for the same LVGL configuration and fonts as TrailheadFirstBoot.
#include "lvgl.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
LV_FONT_DECLARE(nav_text);
static lv_color_t panel[480*480], buf[480*30];
static void flush(lv_disp_drv_t *drv,const lv_area_t *a,lv_color_t *pixels){
 for(int y=a->y1;y<=a->y2;y++){
   int count=a->x2-a->x1+1;
   memcpy(panel+y*480+a->x1,pixels,count*sizeof(*pixels));pixels+=count;
 }
 lv_disp_flush_ready(drv);
}
static lv_obj_t *label(lv_obj_t *obj,const char *str,int x,int y,int width,int size,int color,int left){
 lv_obj_t *o=lv_label_create(obj);
 lv_obj_set_pos(o,x,y);
 lv_obj_set_width(o,width);
 lv_label_set_long_mode(o,LV_LABEL_LONG_WRAP);
 lv_obj_set_style_text_font(o,size==22?&nav_text:size==24?&lv_font_montserrat_24:&lv_font_montserrat_16,0);
 lv_obj_set_style_text_color(o,lv_color_hex(color),0);
 lv_obj_set_style_text_align(o,left?LV_TEXT_ALIGN_LEFT:LV_TEXT_ALIGN_CENTER,0);
 lv_label_set_text(o,str);
 return o;
}
static void button(const char *text,int y,int color){
 lv_obj_t *b=lv_obj_create(lv_scr_act());
 lv_obj_remove_style_all(b);
 lv_obj_set_pos(b,117,y);lv_obj_set_size(b,246,48);
 lv_obj_set_style_bg_color(b,lv_color_hex(color),0);
 lv_obj_set_style_bg_opa(b,255,0);lv_obj_set_style_radius(b,24,0);
 lv_obj_t *o=lv_label_create(b);
 lv_obj_set_style_text_font(o,&lv_font_montserrat_16,0);
 lv_obj_set_style_text_color(o,lv_color_hex(0xf5f2e8),0);
 lv_label_set_text(o,text);lv_obj_center(o);
}
int main(void){
 lv_init();
 static lv_disp_draw_buf_t db;
 static lv_disp_drv_t driver;
 lv_disp_draw_buf_init(&db,buf,NULL,480*30);
 lv_disp_drv_init(&driver);driver.hor_res=480;driver.ver_res=480;driver.draw_buf=&db;driver.flush_cb=flush;
 lv_disp_t *display=lv_disp_drv_register(&driver);
 char str[512];
 while(fgets(str,sizeof str,stdin)){
   int size,width,left,offset;
   if(sscanf(str,"%d %d %d %n",&size,&width,&left,&offset)!=3)return 1;
   char *p=str+offset;p[strcspn(p,"\n")]=0;
   for(char *q=p;*q;q++)if(*q=='|')*q='\n';
   lv_obj_t *root=lv_scr_act();
   lv_obj_clean(root);lv_obj_set_style_bg_color(root,lv_color_hex(size?0:0xf5f2e8),0);
   if(size)label(root,p,0,0,width,size,0xffffff,left);
   else{
     label(root,"Petopia",90,104,300,24,0x0f1d3a,0);
     button(p,162,0x087d70);
     if(!left){
       label(root,"Developer Mode",80,239,320,16,0x0f1d3a,0);
       button("Replay Intro",270,0x0f1d3a);
       label(root,"Replay won't change your save.",80,335,320,16,0x0f1d3a,0);
     }
   }
   lv_refr_now(display);
   fwrite(panel,sizeof(lv_color_t),480*(size?100:480),stdout);
 }
 return 0;
}
