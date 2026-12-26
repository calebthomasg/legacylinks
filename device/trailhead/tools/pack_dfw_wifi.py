"""Split the atlas into resumable 4 MiB parts and independent 128 KiB deflate frames."""
import hashlib, pathlib, struct, sys, zlib
src, out, header = map(pathlib.Path,sys.argv[1:])
out.mkdir(exist_ok=True,parents=True)
with src.open('rb') as f,header.open('w') as h:
    h.write('#pragma once\nnamespace dfwWifi {\nstruct Part {uint32_t bytes; const char *digest;};\nconstexpr Part parts[]={\n')
    i=0
    while part:=f.read(4194304):
        data=bytearray()
        for start in range(0,len(part),131072):
            block=zlib.compress(part[start:start+131072],6)
            data.extend(struct.pack('<I',len(block)))
            data.extend(block)
        (out/f'{i:02}.bin').write_bytes(data)
        h.write('  {%d,"%s"},\n'%(len(data),hashlib.sha256(part).hexdigest()))
        i+=1
    h.write('};\n}\n')
