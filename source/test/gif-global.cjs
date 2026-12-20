const assert=require('node:assert/strict');
require('../src/core.js');
for(const global of [true,false])for(const transparent of [true,false]){
  const frames=[[255,0,0,255],[0,0,255,255]].map(color=>Uint8Array.from([...color,0,0,0,0]));
  const writer=FCCore.gifWriter(2,1,{global,transparent,colors:4});
  if(global)frames.forEach(f=>writer.observeFrame(f));
  frames.forEach(f=>writer.addFrame(f,4));
  const data=Buffer.from(writer.finish());
  assert.equal(!!(data[10]&128),global);
  let p=13+(global?3*(2<<(data[10]&7)):0);
  if(global){
    const table=data.subarray(13,p);
    for(const f of frames)assert(table.includes(f.subarray(0,3)));
  }
  let images=0;
  while(data[p]!==59){
    if(data[p]===33)p+=2;
    else{
      assert.equal(data[p],44);
      const flags=data[p+9];
      assert.equal(!!(flags&128),!global);
      p+=11+(global?0:3*(2<<(flags&7)));
      images++;
    }
    while(data[p])p+=1+data[p];
    p++;
  }
  assert.equal(images,2);
}
console.log('PASS global and local GIF tables, opaque and transparent');
