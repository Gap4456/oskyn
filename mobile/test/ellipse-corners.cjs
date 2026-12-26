const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={SHAPER,shapeRectSelection,shapeRectHandles,finishShape,refreshAll,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 const [x,y]=await p.evaluate(()=>{
   const {S,C}=M;M.loadDoc(C.mkDoc());S.view={px:0,py:0,z:1};S.autoFit=false;
   M.setTool('rect');M.SHAPER.enabled.rect=true;
   M.finishShape({type:'rect',start:{x:70,y:140},cur:{x:300,y:300},shift:false});
   M.refreshAll();return M.shapeRectHandles(M.shapeRectSelection())[5].p;
 });
 const stage=await p.locator('#stage').boundingBox(),a=stage.x+x,b=stage.y+y;
 if(mobile){
   const c=await p.context().newCDPSession(p);
   for(const [type,points] of [['touchStart',[{x:a,y:b}]],['touchMove',[{x:a-85,y:b+24}]],['touchEnd',[]]])
     await c.send('Input.dispatchTouchEvent',{type,touchPoints:points});
 }else{
   await p.mouse.move(a,b);await p.mouse.down();await p.mouse.move(a-85,b+24);await p.mouse.up();
 }
 const radii=await p.evaluate(()=>M.C.rectRadii(M.singleSel().o.shapeRect,1));
 assert(Math.abs(radii[0]-85)<.1&&Math.abs(radii[1]-24)<.1,JSON.stringify(radii));
 assert.deepEqual(errors,[]);await p.close();console.log('PASS ellipse corners',mobile);
 }
 }finally{await browser.close();}
})();
