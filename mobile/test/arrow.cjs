const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{M.loadDoc(M.C.mkDoc());M.setTool('star')});
 const c=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]});
 async function swipe(x,y,dx,dy){
   await touch('touchStart',x,y);await touch('touchMove',x+dx,y+dy);await touch('touchEnd');
 }
 if(mobile)await p.locator('#mobileToolsToggle').tap();
 const tool=p.locator('[data-tool=star]').first();await tool.scrollIntoViewIfNeeded();
 await p.waitForTimeout(300);
 const r=await tool.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
 if(mobile)await touch('touchStart',x,y);else{await p.mouse.move(x,y);await p.mouse.down();}
 await p.waitForTimeout(540);if(mobile)await touch('touchEnd');else await p.mouse.up();
 await p.locator('#mBody button').last().click();
 if(mobile)await swipe(100,245,165,0);else{await p.mouse.move(350,310);await p.mouse.down();await p.mouse.move(600,310);await p.mouse.up();}
 const read=()=>p.evaluate(()=>M.singleSel()?.o.arrow);
 assert((await read()).length>0);
 const box=p.locator('#arrowEditor'),btn=name=>box.getByRole('button',{name,exact:true});
 await p.locator('#arrowEdit').click();
 await btn('Spiral').click();
 await btn('Curved').click();await btn('Double head').click();await btn('Done').click();
 assert.equal((await read()).mode,'Curved');assert((await read()).double);
 await p.evaluate(()=>{
   const {C,S}=M,o=M.singleSel().o,l=C.mkLayer('targets'),k=l.kfs[0];
   k.objs=[10,210].map(x=>C.mkPath([C.rectContour(20,20)],{}, {x,y:50}));
   const next=structuredClone(k);next.f=10;next.objs[1].t.x+=100;k.tween='motion';l.kfs.push(next);
   S.doc.layers.push(l);C.setSkeletonScope(S.doc.layers);
   S.view={px:60,py:260,z:1};S.autoFit=false;
 });
 const stage=await p.locator('#stage').boundingBox();
 for(const [key,x] of [['tail',70],['tip',270]]){
   await p.locator('#arrowEdit').click();await btn('Attach '+key).click();
   if(mobile)await p.touchscreen.tap(stage.x+x,stage.y+310);
   else await p.mouse.click(stage.x+x,stage.y+310);
   await p.waitForTimeout(150);assert((await read())[key],key);
 }
 await p.evaluate(()=>{
   const {C,S}=M,o=M.singleSel().o;
   for(const f of [0,5,10]){
     const a=C.evalDoc(S.doc,f)[0].objs[0];
     if(Math.abs(a.arrow.length-(200+10*f))>.01||a.arrow.width!==o.arrow.width)throw Error('attachment '+f+' '+a.arrow.length);
   }
 });
 assert.deepEqual(errors,[]);console.log('PASS arrow',mobile);await p.close();
 }
 }finally{await browser.close();}
})();
