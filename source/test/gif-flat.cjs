const assert=require('node:assert/strict'),fs=require('fs');
(async()=>{
 const browser=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await browser.newPage();
 await p.addScriptTag({content:fs.readFileSync(__dirname+'/../src/core.js','utf8')});
 const results=await p.evaluate(async()=>{
   const w=640,h=360,c=document.createElement('canvas');c.width=w;c.height=h;
   const x=c.getContext('2d',{willReadFrequently:true});
   const read=async blob=>{
     const image=await createImageBitmap(blob);
     x.clearRect(0,0,w,h);x.drawImage(image,0,0);image.close();
     return x.getImageData(0,0,w,h).data;
   };
   x.fillStyle='#4700ff';x.fillRect(0,0,w,h);
   x.fillStyle='#884100';x.fillRect(0,240,w,120);
   for(let i=0;i<60;i++){
     x.fillStyle=i%2?'#ffff54':'#111328';
     x.beginPath();x.arc(13+i*10,120+Math.sin(i)*75,4.7,0,Math.PI*2);x.fill();
   }
   for(let i=0;i<600;i++){
     x.fillStyle='rgb('+[i%256,i*37%256,i*19%255]+')';x.fillRect(i,2,1,1);
   }
   const png=await read(await new Promise(r=>c.toBlob(r)));
   const out=[];
   for(const dither of ['diffusion','none','pattern']){
     const writer=FCCore.gifWriter(w,h,{colors:256,dither});
     writer.addFrame(png,4);
     const gif=await read(new Blob([writer.finish()],{type:'image/gif'}));
     let changed=0,bad=0;
     for(let i=0;i<png.length;i+=4){
       const diff=Math.max(...[0,1,2].map(j=>Math.abs(png[i+j]-gif[i+j])));
       if(diff>60)bad++;
       if(i>=240*w*4&&diff)changed++;
     }
     out.push({dither,changed,bad});
   }
   return out;
 });
 console.log(results);
 for(const r of results)assert.equal(r.changed,0);
 assert.equal(results[0].bad,0);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
