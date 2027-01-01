"""Dinglehopper preflight. Read only the partition table, OTA metadata and app slots."""
from pathlib import Path
import glob, hashlib, re, struct, subprocess, tempfile, zlib, os, sys
ESP = Path.home()/'Library/Arduino15/packages/esp32/tools/esptool_py/4.6/esptool'
KNOWN = {'0.1.50':(3882880,'e574b787dc1ce1f55d718b6129efb9985ac19da0273cef8a4dd4b8a9afc4d575'),
         '0.1.49':(3821328,'bce86af9107a46542f641910e7b9a3483f808f90fc95ec947670057a86d88d7a')}
LAYOUT=[(1,2,0x9000,0x5000),(1,0,0xe000,0x2000),(0,16,0x10000,0x400000),
        (0,17,0x410000,0x400000),(1,130,0x810000,0x7f0000)]
def need(ok,msg):
    if not ok: raise ValueError(msg)
def layout(data):
    for i,item in enumerate(LAYOUT):
        need(struct.unpack_from('<HBBII',data,i*32)==(0x50aa,*item),'Unexpected partition layout')
    n=32*len(LAYOUT)
    need(data[n:n+16]==b'\xeb\xeb'+b'\xff'*14 and data[n+16:n+32]==hashlib.md5(data[:n]).digest(),'Partition checksum mismatch')
def slot(data):
    valid=[]
    for i in range(2):
        seq,state,crc=struct.unpack_from('<I20xII',data,i*4096)
        if seq in (0,0xffffffff) or state not in (2,0xffffffff): continue
        if crc==zlib.crc32(struct.pack('<I',seq),0xffffffff) and (seq-1)%2==i: valid.append((seq,i))
    need(valid,'No confirmed OTA slot. Inspect manually.')
    return max(valid)[1]
def inspect_unit():
    ports=glob.glob('/dev/cu.usbmodem*')
    need(len(ports)==1,'Connect only one Dinglehopper by USB.')
    with tempfile.TemporaryDirectory() as tmp:
        tag=None
        def call(*args):
            nonlocal tag
            p=subprocess.run([str(ESP),'--chip','esp32s3','--port',ports[0],'--baud','460800',*args],
                        stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,timeout=900 if 'read_flash' in args else 60)
            found=re.search(r'MAC: ([\da-fA-F:]{17})',p.stdout)
            need(p.returncode==0 and found,'Unable to read ESP32-S3. Check the cable and port.')
            identifier=hashlib.sha256(found[1].lower().replace(':','').encode()).hexdigest()[:10]
            need(tag in (None,identifier),'Device changed during the check')
            tag=identifier
            return p.stdout
        def read(start,size):
            path=Path(tmp)/str(start)
            call('read_flash',hex(start),hex(size),str(path))
            data=path.read_bytes()
            need(len(data)==size,'Incomplete read')
            return data
        need('Detected flash size: 16MB' in call('flash_id'),'Expected 16 MB flash')
        print('ESP32-S3 16 MB · unit',tag,flush=True)
        layout(read(0x8000,4096))
        active=slot(read(0xe000,8192))
        print('Partition layout matches. Checking both application images. Keep USB connected.',flush=True)
        lines=['Unit '+tag,'ESP32-S3 16 MB, dual 4 MB OTA slots','Selected app slot '+str(active)]
        folder=Path(__file__).resolve().parents[3]/'bench'
        folder.mkdir(exist_ok=True)
        status=folder/(tag+'.progress')
        status.write_text('\n'.join(lines)+'\n')
        for i in (active,1-active):
            print('Checking slot',i,'(may take several minutes)',flush=True)
            data=read(0x10000+0x400000*i,0x400000)
            version=next((v for v,(length,digest) in KNOWN.items() if hashlib.sha256(data[:length]).hexdigest()==digest),'unverified')
            lines.append('Slot '+str(i)+': '+version)
            status.write_text('\n'.join(lines)+'\n')
            print(lines[-1],flush=True)
        return tag,'\n'.join(lines)
if __name__=='__main__':
    os.umask(0o077)
    try:
        tag,result=inspect_unit()
        folder=Path(__file__).resolve().parents[3]/'bench'
        folder.mkdir(exist_ok=True)
        (folder/(tag+'.txt')).write_text(result+'\n')
        (folder/(tag+'.progress')).unlink(missing_ok=True)
        print(result)
    except (ValueError,OSError,subprocess.TimeoutExpired) as error:
        folder=Path(__file__).resolve().parents[3]/'bench'
        folder.mkdir(exist_ok=True)
        (folder/'last-error.log').write_text(str(error))
        sys.exit('Stopped without writing flash. '+str(error))
