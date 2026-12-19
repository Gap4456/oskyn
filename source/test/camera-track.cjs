const fs=require('fs'),assert=require('assert/strict'),{chromium}=require('playwright');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8');
 const i=html.lastIndexOf('})();\n</script>');
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(4000);
  await p.setContent(html.slice(0,i)+'window.T={S,C,CW,openExport,startExport};saveFile=(n,data)=>window.out=data;'+html.slice(i));
  await p.click('[data-tool=camera]');
  const cw=await p.evaluate(()=>T.CW);
  const seek=f=>p.click('#camTrack',{position:{x:(f+.5)*cw,y:10}});
  await seek(20);
  await p.fill('#camZoom','200');await p.press('#camZoom','Tab');
  await seek(10);
  await p.waitForFunction(()=>document.querySelector('#camZoom').value==='150');
  await p.click('#camAdd');
  assert.equal(await p.evaluate(()=>T.S.doc.camera.keys.length),2);
  await p.click('#camRemove');
  assert.deepEqual(await p.evaluate(()=>{
    const {S,C}=T,d=S.doc;
    d.layers[0].kfs[0].objs.push(C.mkPath([C.rectContour(20,20,0)],{fill:'#ff0000'},{x:400,y:180}));
    return [0,10,20,30].map(f=>C.cameraAt(JSON.parse(JSON.stringify(d)),f).z);
  }),[1,1.5,2,2]);
  for(const enabled of [false,true]){
    await p.evaluate(()=>T.openExport('img'));
    if(!enabled)await p.uncheck('#xCamera');
    assert.deepEqual(await p.evaluate(async()=>{
      await T.startExport();
      const img=await createImageBitmap(window.out);
      const ctx=new OffscreenCanvas(img.width,img.height).getContext('2d');
      ctx.drawImage(img,0,0);
      return [400,440].map(x=>ctx.getImageData(x,180,1,1).data[1]);
    }),enabled?[255,0]:[0,255]);
  }
  console.log('PASS camera track, tween and both PNG exports');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
