const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [true,false]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2500);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,H,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{M.loadDoc(M.C.mkDoc());M.setTool('pen')});
 const r=await p.locator('#stage').boundingBox();
 const tap=(x,y)=>(mobile?p.touchscreen.tap(x+r.x,y+r.y):p.mouse.click(x+r.x,y+r.y));
 const points=()=>p.evaluate(()=>M.S.pen?.nodes.map(n=>M.w2s(n.x,n.y).map(Math.round)));
 await tap(110,140);await tap(200,190);
 assert.equal((await points()).length,2);
 const undo=()=>mobile?p.locator('#bUndo').tap():p.keyboard.press('Control+z');
 await undo();assert.equal((await points()).length,1);
 await undo();assert.equal((await points()).length,0);
 if(mobile)await p.locator('#bRedo').tap();else await p.keyboard.press('Control+Shift+z');
 assert.equal((await points()).length,1);
 if(mobile){
 const c=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:r.x+x,y:r.y+y,id:1}]:[]});
 await touch('touchStart',180,250);await p.waitForTimeout(420);
 assert.deepEqual((await points()).at(-1),[180,198]);
 await touch('touchMove',210,270);await touch('touchEnd');
 assert.deepEqual((await points()).at(-1),[210,218]);
 await touch('touchStart',120,62);await p.waitForTimeout(410);await touch('touchEnd');
 assert.deepEqual((await points()).at(-1),[172,62]);
 await touch('touchStart',170,245);await p.waitForTimeout(410);
 await touch('touchMove',115,192);await p.waitForTimeout(70);
 assert.deepEqual((await points()).at(-1),[110,140]);
 await touch('touchMove',160,192);await p.waitForTimeout(70);
 assert.deepEqual((await points()).at(-1),[160,140]);
 await touch('touchMove',110,192);await touch('touchEnd');
 assert.equal(await points(),undefined);
 assert.deepEqual(await p.evaluate(()=>{const c=M.S.doc.layers[0].kfs[0].objs[0].contours[0];return [c.closed,c.nodes.length]}),[true,3]);
 await undo();assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),0);
 await tap(110,140);await tap(210,218);
 }else await tap(210,218);
 assert.equal(await p.evaluate(()=>M.H.stack.length),0);
 await p.keyboard.press('Enter');assert.equal(await p.evaluate(()=>M.H.stack.length),1);
 await undo();assert.equal(await p.evaluate(()=>M.H.stack.length),0);
 assert.deepEqual(errors,[]);console.log('PASS',mobile?'mobile':'desktop');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
