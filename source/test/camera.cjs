const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}});
 p.setDefaultTimeout(3000);
 p.on('pageerror',e=>console.log(e.message));
 await p.addInitScript(()=>window.__FC_TEST=true);
 await p.route('https://oskyn.test/',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync(__dirname+'/../dist/oskyn.html')}));
 await p.goto('https://oskyn.test/');
 await p.click('[data-tool=camera]');
 const cam=()=>p.evaluate(()=>__FC.S.doc.camera);
 assert.deepEqual(await cam(),{x:.5,y:.5,z:1,show:true});
 await p.click('#camRatio');
 assert.equal(await p.evaluate(()=>__FC.S.doc.h),800);
 const box=await p.locator('#stage').boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 await p.mouse.move(x,y);await p.mouse.wheel(0,-100);await p.waitForFunction(()=>__FC.S.doc.camera.z>1);
 await p.mouse.down();await p.mouse.move(x+box.width*.47,y);await p.mouse.up();
 assert.ok((await cam()).x>1);
 await p.click('#camReset');
 await p.fill('#camZoom','200');await p.press('#camZoom','Tab');
 await p.click('#camShow');
 assert.equal((await cam()).show,false);
 assert.equal((await cam()).z,2);
 assert.deepEqual(await p.evaluate(()=>{
   const {C,S,renderFrameCanvas}=__FC,o=C.mkPath([C.rectContour(60,60,0)],{fill:'#ff0000'});
   Object.assign(o.t,{x:800,y:400});S.doc.layers[0].kfs[0].objs.push(o);
   const green=(sheet,x)=>renderFrameCanvas(0,1,{sheet}).getContext('2d').getImageData(x,400,1,1).data[1];
   return [green(false,960),green(true,960),green(true,800)];
 }),[0,255,0]);
 await p.click('#bPreview');
 const cv=p.frameLocator('#prevFrame').locator('canvas').first();
 await cv.waitFor();
 assert.deepEqual(await cv.evaluate(c=>Array.from(c.getContext('2d').getImageData(c.width*.75,c.height*.5,1,1).data)),[255,0,0,255]);
 console.log('PASS camera');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
