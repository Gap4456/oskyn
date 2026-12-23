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
 await tip.tap();assert(await tip.isHidden());await buttonBack();
 async function buttonBack(){await dialog.getByText("Back",{exact:true}).tap();}
 const b=await tip.boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2;
 await swipe(x,y,2,2);await buttonBack();
 const button=name=>dialog.getByRole('button',{name,exact:true});
 assert(await button('Undo').isDisabled());
 await swipe(x,y,32,44);
 assert(await tip.isHidden());assert(await button('Undo').isEnabled());
 await swipe(130,200,12,16);
 await button('Undo').tap();assert(await button('Undo').isEnabled());
 await button('Undo').tap();assert(await button('Undo').isDisabled());
 await button('Redo').tap();await button('Back').tap();
 assert.deepEqual(await shape(),initial);
 await dialog.locator('[data-handle=points]').tap();
 const wheel=dialog.locator('aside');assert(await wheel.isVisible());
 const value=async()=>Number(await wheel.getAttribute('aria-valuenow'));
 assert.equal(await value(),initial.points);
 await swipe(150,300,0,-90);await p.waitForTimeout(650);
 assert(await value()>initial.points);await button('Undo').tap();assert.equal(await value(),initial.points);
 await button('Back').tap();
 await button('Done').tap();
 const a=await shape();assert(a.corners.right.depth>0);assert(a.corners.right.turn);
 await p.locator('#bUndo').tap();assert.deepEqual(await shape(),initial);
 await p.locator("#starCountHUD button").tap();
 await dialog.locator("[data-handle=gap]").tap();
 const angle=initial.innerAngle+Math.PI/initial.points;
 await swipe(180,265,90*Math.sin(angle),-90*Math.cos(angle));
 await button("Back").tap();await button("Done").tap();
 assert.equal((await shape()).gap,0);
 await p.locator('#starCountHUD button').tap();
 await dialog.locator('[data-handle=outer]').tap();
 const radius=async()=>parseInt((await dialog.locator('strong').getAttribute('data-size')).split('radius ')[1]);
 assert.equal(await radius(),100);
 await swipe(180,265,0,-80);
 const grown=await radius();assert(grown>100);
 await swipe(180,265,0,-80);assert(await radius()>grown);
 await button('Undo').tap();assert.equal(await radius(),grown);
 await button('Undo').tap();assert.equal(await radius(),100);
 await swipe(180,265,0,24);assert(await radius()<100);
 await button('Back').tap();await button('Cancel').tap();
 assert.equal((await shape()).outer,initial.outer);
 assert.deepEqual(errors,[]);console.log('PASS mobile star touch editor');
 }finally{await browser.close();}
})();
