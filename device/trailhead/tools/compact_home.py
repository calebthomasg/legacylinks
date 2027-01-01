"""Lossless RGB565 run dictionary for the device. Input is the exported home-art.inc."""
import re,collections,sys
src=open(sys.argv[1]).read()
pattern=r'uint16_t (\w+\d)\[\]=\{([\d,]+)\}'
runs={}
for name,nums in re.findall(pattern,src):
    v=list(map(int,nums.strip(',').split(',')))
    assert len(v)%3==0 and sum(v[::3])==480*480 and min(v[::3])>0
    runs[name]=list(zip(*[iter(v)]*3))
freq=collections.Counter(r for layer in runs.values() for r in layer)
order=list(dict(freq.most_common()))
ids={r:i for i,r in enumerate(order)}
assert len(order)<16384 and len(runs)==20
def array(name,v):
    print('static constexpr uint8_t '+name+'[]={')
    for i in range(0,len(v),32):print(','.join(map(str,v[i:i+32]))+',')
    print('};')
array('triples',[x for n,c,a in order for x in [n&255,n>>8,c&255,c>>8,a]])
for name,row in runs.items():
    data=[]
    for r in row:
        i=ids[r]
        data.extend([i] if i<192 else [192+(i>>8),i&255])
    array(name,data)
for line in src.splitlines():
    if not re.search(pattern,line):print(line.replace('uint16_t *const','uint8_t *const'))
