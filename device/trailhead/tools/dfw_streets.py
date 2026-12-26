"""Compile TIGER2025/ROADS county ZIP files into indexed RGB palette runs.
Usage: python3 dfw_streets.py ~/Downloads dfw-streets.bin
Requires Pillow and NumPy. Coordinates are normalized to the DFW sheet.
"""
import sys, struct, zipfile, itertools
from pathlib import Path
from collections import defaultdict
import numpy as np
from PIL import Image,ImageDraw,ImageFont
from build_dfw_map import CITIES

CITIES.update({'Justin':(-97.296,33.084),'Flower Mound':(-97.096,33.014),
 'Irving':(-96.949,32.814),'Grapevine':(-97.078,32.934),'Plano':(-96.699,33.02),
 'Lewisville':(-96.995,33.046),'Garland':(-96.638,32.913),'Keller':(-97.251,32.934),
 'Mansfield':(-97.141,32.564),'Mesquite':(-96.6,32.766),'Grand Prairie':(-97.003,32.746),
 'Southlake':(-97.135,32.941),'Burleson':(-97.32,32.54),'Greenville':(-96.11,33.14)})
counties='085 113 121 139 143 181 221 231 251 257 349 363 367 397 425 439 497 097 237 035 217 467 379 213 147 337'.split()
palette=['f5f1e6','c1b9a8','a3b79c','cc9755','c47940','172f45','ffffff','918b83']
def roads(folder):
    for c in counties:
        name=f'tl_2025_48{c}_roads'
        with zipfile.ZipFile(folder/(name+'.zip')) as z:
            db=z.read(name+'.dbf')
            n,h,r=struct.unpack_from('<IHH',db,4)
            assert (h,r)==(161,129)
            with z.open(name+'.shp') as f:
                f.read(100)
                for i in range(n):
                    b=f.read(struct.unpack('>ii',f.read(8))[1]*2)
                    rec=db[h+i*r:h+(i+1)*r]
                    kind={b'S1100':4,b'S1200':3,b'S1630':3,b'S1400':1,b'S1820':2,b'S1710':2}.get(rec[-5:])
                    if not kind:continue
                    w,s,e,t,m,k=struct.unpack_from('<4dii',b,4)
                    if w>-96 or e<-98 or t<32.1 or s>33.6:continue
                    starts=(*struct.unpack_from(f'<{m}i',b,44),k)
                    pts=[((x+98)/2,(33.6-y)/1.5) for x,y in struct.iter_unpack('<dd',b[44+m*4:])]
                    for a,d in zip(starts,starts[1:]):
                        if d-a>1:yield kind,rec[23:123].strip().decode('ascii','ignore'),pts[a:d]

def encode(tile):
    v=tile.flatten()
    cuts=np.flatnonzero(v[1:]!=v[:-1])+1
    edges=np.union1d(cuts,np.arange(0,65536,4095))
    return ((np.diff(edges,append=65536)<<4)|v[edges]).astype('<u2').tobytes()

def level(z,data,out,offsets):
    side=768<<z
    block=min(side,1536)
    bins=defaultdict(list)
    def add(obj,x,y,X,Y,pad):
        for j in range(max(0,(y-pad)//block),min(side//block,(Y+pad)//block+1)):
            for i in range(max(0,(x-pad)//block),min(side//block,(X+pad)//block+1)):
                bins[i,j].append(obj)
    for kind,name,pts in data:
        if kind<3 and z<4:continue
        if kind==3 and z==0:continue
        p=[(round(x*side),round(y*side)) for x,y in pts]
        xs,ys=zip(*p)
        add((kind,name,p),min(xs),min(ys),max(xs),max(ys),145 if z>=6 else 4)
    labels=[]
    for name,(lon,lat) in CITIES.items():
        x,y=round((lon+98)*side/2),round((33.6-lat)*side/1.5)
        if z==0 and name in ('Arlington','Irving','Keller','Lewisville','Grapevine','Southlake','Grand Prairie','Mesquite','Garland','Plano'):continue
        labels.append((name,x,y))
    font=ImageFont.load_default(size=16 if z else 13)
    small=ImageFont.load_default(size=13)
    n=side//256
    base=len(offsets)
    offsets.extend([0]*n*n)
    for j in range(side//block):
        for i in range(side//block):
            ox,oy=i*block,j*block
            im=Image.new('P',(block,block))
            im.putpalette(bytes.fromhex(''.join(palette)))
            d=ImageDraw.Draw(im);d.fontmode='1'
            names={}
            for kind,name,p in bins.pop((i,j),[]):
                width=([0,1,1,1,2] if z<5 else [0,2,2,4,6] if z<7 else [0,4,3,7,9])[kind]
                d.line([(x-ox,y-oy) for x,y in p],fill=kind,width=width)
                if z>=6 and name and len(name)<24:
                    x,y=p[len(p)//2]
                    if 0<=x<side and 0<=y<side:
                        key=x//192,y//96
                        if key not in names or kind>names[key][0]:names[key]=(kind,name,x,y)
            for (gx,gy),(_,name,x,y) in names.items():
                if 80<=x%192<=112 and 18<=y%96<=78:
                    d.text((x-ox,y-oy),name,5,font=small,anchor='mm',stroke_width=2,stroke_fill=0)
            for name,x,y in labels:
                x-=ox;y-=oy
                d.ellipse((x-3,y-3,x+3,y+3),fill=5)
                d.text((x,y+6),name,5,font=font,anchor='mt',stroke_width=2,stroke_fill=0)
            if z==0:im.save(out.name+'.png')
            arr=np.asarray(im)
            for y in range(0,block,256):
                for x in range(0,block,256):
                    offsets[base+(oy+y)//256*n+(ox+x)//256]=out.tell()
                    out.write(encode(arr[y:y+256,x:x+256]))
    print(z,out.tell(),flush=True)

if __name__=='__main__':
    data=sorted(roads(Path(sys.argv[1])),key=lambda r:r[0])
    print(len(data),'road parts',flush=True)
    with open(sys.argv[2],'wb') as out:
        out.write(b'DFW2025A')
        out.write(b''.join(struct.pack('<H',(int(c[:2],16)>>3)<<11|(int(c[2:4],16)>>2)<<5|int(c[4:],16)>>3) for c in palette))
        offsets=[]
        out.seek(24+4*sum(9*4**z for z in range(8)))
        for z in range(8):level(z,data,out,offsets)
        out.seek(24);out.write(np.array(offsets,dtype='<u4').tobytes())
