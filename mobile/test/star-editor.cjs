const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const mobile=true;
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(2500);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{M.loadDoc(M.C.mkDoc());M.setTool('star')});
 const c=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]});
 async function swipe(x,y,dx,dy){
   await touch('touchStart',x,y);await touch('touchMove',x+dx,y+dy);await touch('touchEnd');
 }
 await swipe(174,240,0,-38);
 const shape=()=>p.evaluate(()=>M.singleSel().o.star),initial=await shape();
 await p.locator('#starCountHUD button').tap();
 const dialog=p.locator('#starEditor'),tip=dialog.locator('[data-handle="right"]');
 await tip.tap();await tip.tap();
 const b=await tip.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
 await swipe(x,y,2,2);
 const button=name=>dialog.getByRole('button',{name,exact:true});
 assert(await button('Undo').isDisabled());
 await swipe(x,y,32,44);
 assert(await tip.isHidden());assert(await button('Undo').isEnabled());
 await swipe(130,200,12,16);
 await button('Undo').tap();assert(await button('Undo').isEnabled());
 await button('Undo').tap();assert(await button('Undo').isDisabled());
 await button('Redo').tap();await button('Back').tap();
 assert.deepEqual(await shape(),initial);
 await button('Done').tap();
 const a=await shape();assert(a.corners.right.depth>0);assert(a.corners.right.turn);
 await p.locator('#bUndo').tap();assert.deepEqual(await shape(),initial);
 assert.deepEqual(errors,[]);console.log('PASS mobile star touch editor');
 }finally{await browser.close();}
})();
