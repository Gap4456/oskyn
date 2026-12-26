const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={openPreview,buildPlayer,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 const wheel=(locator,mods)=>locator.evaluate((el,mods)=>!el.dispatchEvent(new WheelEvent('wheel',{bubbles:true,cancelable:true,deltaY:-100,...mods})),mods);
 const zoom=()=>p.evaluate(()=>M.S.view.z);
 const start=await zoom();
 await p.evaluate(()=>M.openPreview());
 for(let run=0;run<2;run++){
   const frame=p.frameLocator('#prevFrame'),canvas=frame.locator('#cv');
   await canvas.waitFor();
   assert(await wheel(canvas,{ctrlKey:true}),'Preview Ctrl+wheel');
   assert(await wheel(frame.locator('body'),{metaKey:true,deltaY:100}));
   assert(!await wheel(canvas,{}));
   assert(await wheel(p.locator('#prevTitle'),{ctrlKey:true}));
   if(!run){
     const loaded=p.waitForEvent('framenavigated',f=>f.parentFrame()===p.mainFrame());
     await p.locator('#prevRestart').click();
     await loaded;
   }
 }
 await p.locator('#prevClose').click();
 assert.equal(await zoom(),start);
 assert(await wheel(p.locator('#stage'),{ctrlKey:true}));
 assert(await zoom()>start);
 assert(!await p.evaluate(()=>M.buildPlayer({}).html.includes('preventPageWheelZoom')));
 assert.deepEqual(errors,[]);await p.close();console.log('PASS preview wheel',mobile);
 }
 }finally{await browser.close();}
})();
