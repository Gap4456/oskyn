const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const mobile=true;
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(8000);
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
 await swipe(174,240,0,-38);
 const shape=()=>p.evaluate(()=>M.singleSel().o.star),initial=await shape();
 await p.locator('#starCountHUD button:not(#addStarTip):not(#starTemplates)').tap();
 const dialog=p.locator('#starEditor'),tip=dialog.locator('[data-handle="right"]');
 const demos=dialog.locator('section button canvas');
 const frames=()=>demos.evaluateAll(items=>items.map(c=>c.toDataURL()));
 assert.equal(await demos.count(),7);
 const start=await frames();await p.waitForTimeout(740);
 assert((await frames()).every((v,i)=>v!==start[i]));
 assert.deepEqual(await shape(),initial);
 await tip.tap();assert(await tip.isHidden());
 const paused=await frames();await p.waitForTimeout(220);
 assert.deepEqual(await frames(),paused);
 await buttonBack();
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
 await p.locator("#starCountHUD button:not(#addStarTip):not(#starTemplates)").tap();
 await dialog.locator("[data-handle=gap]").tap();
 const angle=initial.innerAngle+Math.PI/initial.points;
 await swipe(180,265,90*Math.sin(angle),-90*Math.cos(angle));
 await button("Back").tap();await button("Done").tap();
 assert.equal((await shape()).gap,0);
 await p.locator('#starCountHUD button:not(#addStarTip):not(#starTemplates)').tap();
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
 const edit=p.locator('#starCountHUD button:not(#addStarTip):not(#starTemplates)'),bg=dialog.locator('.starBackground');
 await edit.tap();assert.equal(await bg.innerText(),'Grid');
 await bg.tap();assert.equal(await bg.innerText(),'Transparency');
 await button('Cancel').tap();await edit.tap();assert.equal(await bg.innerText(),'Transparency');
 await bg.tap();assert.equal(await bg.innerText(),'White');await bg.tap();
 await button('Curves').tap();
 assert(await button('Tip curve').isDisabled());assert(await button('Valley curve').isDisabled());
 await button('Left curve').tap();await swipe(150,225,-20,35);
 await button('Back').tap();await button('Right curve').tap();await swipe(150,225,22,32);
 await button('Straighten').tap();assert(await button('Straighten').isDisabled());
 await button('Undo').tap();assert(await button('Straighten').isEnabled());
 await button('Redo').tap();await button('Back').tap();await button('Done').tap();
 const curves=(await shape()).curves;
 assert(curves.left.bend&&curves.left.slide);assert.deepEqual(curves.right,{bend:0,slide:0});
 await edit.tap();
 await button('Trim tips').tap();await swipe(170,200,0,20);await button('Back').tap();
 await button('Valley width').tap();await swipe(170,200,30,20);await button('Back').tap();
 await button('Curves').tap();
 for(const label of ['Tip curve','Valley curve']){
   await button(label).tap();await swipe(150,225,12,16);
   assert(await button('Straighten').isEnabled());await button('Back').tap();
 }
 await button('Done').tap();
 const result=(await shape()).curves;assert(result.tip.bend&&result.root.bend);
 await edit.tap();await button('Tip nodes').tap();
 for(let i=0;i<10;i++){
   await button(i?'Add more':'Add tip node').tap();
   await swipe(150,220,10+i,-12);
   await button('Back').tap();
 }
 assert(await dialog.locator('.tipList').evaluate(e=>e.scrollHeight>e.clientHeight));
 await button('Tip node 1').tap();await swipe(150,220,24,19);
 await button('Back').tap();await button('Done').tap();
 assert.equal((await shape()).tipNodes.length,10);
 assert(await p.evaluate(()=>{
   const a=structuredClone(M.singleSel().o.star),ns=M.C.starContour(a).nodes;
   a.tipNodes[0].x+=.25;
   return M.C.starContour(a).nodes.filter((n,i)=>n.x!==ns[i].x||n.y!==ns[i].y).length===a.points;
 }));
 // A completed adjustment becomes the next control's ghost, including curved edges.
 await p.evaluate(()=>{
   const stroke=CanvasRenderingContext2D.prototype.stroke;
   CanvasRenderingContext2D.prototype.stroke=function(path){
     if(this.canvas.closest('#starEditor')&&path&&this.getLineDash().length)window.ghost=path;
     return stroke.apply(this,arguments);
   };
 });
 await edit.tap();await button('Outer radius').tap();
 await swipe(180,265,0,-36);
 await p.evaluate(()=>{window.firstGhost=window.ghost});
 await swipe(180,265,0,-24);
 assert(await p.evaluate(()=>!!window.ghost&&window.firstGhost===window.ghost));
 await button('Back').tap();await button('Trim tips').tap();
 await swipe(180,265,0,20);
 assert(await p.evaluate(()=>window.firstGhost!==window.ghost));
 await button('Back').tap();await button('Done').tap();
 await p.evaluate(()=>{window.ghost=null});
 await edit.tap();assert.equal(await radius(),100);
 assert(await p.evaluate(()=>!window.ghost),"Ghost shown before first swipe");
 await button("Inner radius").tap();
 assert(await p.evaluate(()=>!window.ghost));
 await swipe(180,265,14,20);
 assert(await p.evaluate(()=>!!window.ghost),"Ghost missing during inner radius adjustment");
 await button("Back").tap();
 await button('Cancel').tap();
 // Select mode normally hides transform handles. Editing must still be available.
 await p.evaluate(()=>{M.setTool('select');M.S.sel=[]});
 await p.waitForTimeout(400);
 const point=await p.evaluate(()=>{const o=M.S.doc.layers[0].kfs[0].objs[0],n=o.contours[0].nodes[0];return M.w2s(o.t.x+n.x,o.t.y+n.y)});
 await p.touchscreen.tap(...point);await p.waitForTimeout(150);
 assert((await shape())?.points);
 await edit.tap();await button('Done').tap();
 await edit.tap();await button('Cancel').tap();
 assert.deepEqual(errors,[]);console.log('PASS mobile star touch editor');
 }finally{await browser.close();}
})();
