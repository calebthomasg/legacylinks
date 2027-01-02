// Repackage the three existing unencrypted pilot OTA images with the new RGB565 opening artwork.
// Run from repository root with Node and sharp. The input hashes pin the exact builds and DROM layout.
const fs = require('node:fs'), crypto = require('node:crypto'), assert = require('node:assert/strict');
const sharp = require('sharp');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const root = 'public/firmware/trailhead';
const sources = [
  'a2ab551a9c6cd2ef258fa24452be52b256f2b5868c57a1ef231730adc951be36',
  'fcd15c65854aaa9e5f88708eca9c1f37af19f0aa410c2adae6c987717e1cea3d',
  '042c2db64c96ff7d6fbb4581424111ac7afb594593f4cc7d7f94a4270702c75a'
];
function validate(bin, rebuild=false) {
  assert.equal(bin[0],0xe9);
  assert.equal(bin[23],1);
  assert.equal(bin[1],6);
  assert(bin.length <= 4194304);
  let offset=24, sum=0xef;
  for(let segment=0;segment<bin[1];segment++){
    const len=bin.readUInt32LE(offset+4);
    offset+=8;
    if(segment===0) assert(offset+len>487000 && bin.readUInt32LE(24)===0x3c130020);
    assert(offset+len<=bin.length-33);
    for(const byte of bin.subarray(offset,offset+len)) sum^=byte;
    offset+=len;
  }
  assert.equal(Math.ceil((offset+1)/16)*16+32,bin.length);
  if(rebuild) bin[bin.length-33]=sum;
  assert.equal(bin[bin.length-33],sum);
  const hash=sha(bin.subarray(0,-32));
  if(rebuild) bin.write(hash,bin.length-32,32,'hex');
  assert.equal(bin.subarray(-32).toString('hex'),hash);
}
async function build(){
  const pixels=await sharp('public/dinglehopper/open-2027.svg',{density:720}).resize(480,480)
    .flatten({background:'#f5f1e6'}).removeAlpha().raw().toBuffer();
  assert.equal(pixels.length,480*480*3);
  const art=Buffer.alloc(460800);
  for(let i=0,j=0;i<pixels.length;i+=3,j+=2)
    art.writeUInt16LE(((pixels[i]>>3)<<11)|((pixels[i+1]>>2)<<5)|(pixels[i+2]>>3),j);
  for(const [idx,digest] of sources.entries()){
    const from=53+idx,to=from+3, version='0.1.'+to;
    const old=fs.readFileSync(root+'/releases/0.1.'+from+'/trailhead-0.1.'+from+'-app.bin');
    assert.equal(sha(old),digest);
    validate(old);
    const bin=Buffer.from(old), start=20305;
    assert.equal(sha(bin.subarray(start,start+art.length)),'317481cf63cd3e31ff67e05470c2ff6de7a5e43c7837b1e3cf50a984d94bfecb');
    art.copy(bin,start);
    const allowed=new Set();
    for(const prefix of ['Installed v','Trailhead/']){
      const text=prefix+'0.1.'+from, pos=bin.indexOf(text);
      assert(pos>start+art.length && pos<487000 && pos===bin.lastIndexOf(text));
      bin.write(version,pos+prefix.length,'ascii');
      allowed.add(pos+text.length-1);
    }
    validate(bin,true);
    validate(bin);
    for(let i=0;i<bin.length-33;i++)
      if(old[i]!==bin[i] && (i<start||i>=start+art.length)) assert(allowed.has(i));
    const dest=root+'/releases/'+version+'/trailhead-'+version+'-app.bin';
    fs.mkdirSync(root+'/releases/'+version,{recursive:true});
    fs.writeFileSync(dest,bin);
    const catalog=JSON.parse(fs.readFileSync(root+'/pilot'+from+'.json','utf8'));
    assert.equal(catalog.release.sha256,digest);
    Object.assign(catalog.release,{version,size:bin.length,sha256:sha(bin),url:'https://www.legacylinks.io/'+dest.slice(7),notes:'Updated Dinglehopper logo and opening screen. Your device pairing, pet and settings stay the same.'});
    fs.writeFileSync(root+'/pilot'+to+'.json',JSON.stringify(catalog,null,2)+'\n');
    console.log(version,sha(bin),bin.length);
  }
}
build().catch(e=>{console.error(e);process.exitCode=1});
