const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={enterSym,exitSym,convertToSymbol,arrowEndPoint,arrowControls,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{M.loadDoc(M.C.mkDoc());M.setTool('star')});
 const c=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]});
 async function swipe(x,y,dx,dy){
   await touch('touchStart',x,y);await touch('touchMove',x+dx,y+dy);await touch('touchEnd');
 }
 if(mobile)await p.locator('#mobileToolsToggle').tap();
 const tool=p.locator('[data-tool=arrow]');
 await tool.scrollIntoViewIfNeeded();
 if(mobile)await tool.tap();else await tool.click();
 assert.equal(await p.evaluate(()=>M.S.tool),'arrow');
 if(mobile)await swipe(100,245,165,0);else{await p.mouse.move(350,310);await p.mouse.down();await p.mouse.move(600,310);await p.mouse.up();}
 const read=()=>p.evaluate(()=>M.singleSel()?.o.arrow);
 assert((await read()).length>0);
 await p.keyboard.press('F8');
 const sym=await p.evaluate(()=>M.singleSel().o.sym);
 assert(sym);
 if(mobile)await p.evaluate(s=>M.enterSym(s),sym);
 else await p.mouse.dblclick(420,310);
 await p.locator('#arrowEdit').waitFor();
 assert.equal(await p.evaluate(()=>M.S.edit.length),1);
 const stage=await p.locator('#stage').boundingBox();
 if(!mobile){
   for(const k of ['tip','tail']){
     const [x,y]=await p.evaluate(k=>M.arrowControls(M.singleSel()).find(h=>h.k===k).p,k);
     const length=(await read()).length;
     await p.mouse.move(stage.x+x,stage.y+y);await p.mouse.down();
     await p.mouse.move(stage.x+x+(k==='tip'?-20:20),stage.y+y,{steps:4});await p.mouse.up();
     assert((await read()).length<length);
   }
   await p.mouse.dblclick(stage.x+stage.width*.4,stage.y+stage.height/2);
 }else await p.locator('#arrowEdit').tap();
 const btn=name=>p.locator('#arrowEditor').getByRole('button',{name,exact:true});
 await btn('Curved')[mobile?'tap':'click']();await btn('Done')[mobile?'tap':'click']();
 await p.evaluate(s=>{M.exitSym();M.enterSym(s)},sym);
 assert.equal((await read()).mode,'Curved');
 await p.locator('#arrowEdit').waitFor();
 assert.deepEqual(errors,[]);await p.close();console.log('PASS symbol arrow',mobile);
 }
 }finally{await browser.close();}
})();
