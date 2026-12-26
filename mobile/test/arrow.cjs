const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={arrowEndPoint,arrowControls,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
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
 const box=p.locator('#arrowEditor'),btn=name=>box.getByRole('button',{name,exact:true});
 await p.locator('#arrowEdit')[mobile?'tap':'click']();
 for(const name of ['Undo','Redo'])assert.equal(await btn(name).count(),mobile?1:0);
 assert(await btn('Turns').isDisabled());
 assert(await btn('Turns').evaluate(b=>Number(getComputedStyle(b).opacity)<.6));
 assert.equal(await box.locator('canvas').count(),mobile?1:0);
 const mode=async(key,expected)=>{
   await btn(key)[mobile?'tap':'click']();
   assert(await btn(expected).evaluate(b=>b.classList.contains('on')||b.getAttribute('aria-pressed')==='true'),key+' → '+expected);
 };
 await mode('Straight','Straight');
 await mode('Curved','Curved');
 await mode('Spiral','Spiral');
 await mode('Spiral','Curved');
 await mode('Straight','Straight');
 await mode('Straight','Curved');
 await mode('Curved','Straight');
 await mode('Spiral','Spiral');
 await mode('Straight','Straight');
 await mode('Straight','Spiral');
 assert(await btn('Turns').isEnabled());
 if(!mobile){
   const stage=await p.locator('#stage').boundingBox();
   const tl=await p.locator("#tl").boundingBox(),panel=await box.boundingBox();
   assert(await p.locator("#tl").isVisible());
   assert(Math.abs(panel.y+panel.height-tl.y)<2);
   assert(panel.height<70);
   const knobs=()=>p.evaluate(()=>M.arrowControls(M.singleSel()));
   for(const k of ['length','shaft','width','head','inset','taper','bend','turns']){
     const b=box.locator('[data-k='+k+']');
     await b.click();assert.equal(await b.getAttribute('aria-pressed'),'true');
     const h=(await knobs()).find(n=>n.k===k),[x,y]=h.p;
     const before=await read(),step=k==='bend'?150:k==='turns'?50:6;
     if(k==='inset')await p.evaluate(()=>document.documentElement.dataset.theme='dark');
     await p.mouse.move(stage.x+x,stage.y+y);
     await b.evaluate(b=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
     assert.equal(await b.evaluate(b=>getComputedStyle(b).animationName),'arrowHandlePulse',k);
     assert.equal(await box.locator('.handle-lit').count(),1);
     await p.mouse.down();
     await p.mouse.move(stage.x+x+step*h.dir[0],stage.y+y+step*h.dir[1],{steps:5});await p.mouse.up();
     const after=await read();
     assert.notEqual(after[k],before[k],k);
     assert.equal(Math.sign(after.bend),Math.sign(before.bend));
   }
   await p.mouse.move(stage.x+5,stage.y+5);
   await box.locator('.handle-lit').waitFor({state:'detached'});
   assert.equal((await knobs()).length,8);
   await p.locator('#pUndo').click();assert.equal((await read()).turns,1.25);
   await p.locator('#pRedo').click();assert(Math.abs((await read()).turns-1.75)<.001);
   await btn('Length').click();assert.equal((await knobs()).length,7);
 }else{
   await btn('Turns').tap();await swipe(100,250,50,0);
   await btn('Back').tap();await btn('Bend').tap();await swipe(140,160,0,320);
   await btn('Back').tap();
 }
 const spiral=await read();
 await mode('Curved','Curved');
 if(!mobile)assert.notEqual((await read()).bend,spiral.bend);
 await mode('Curved','Spiral');
 if(!mobile)assert.equal((await read()).bend,spiral.bend);
 await mode('Curved','Curved');assert(await btn('Turns').isDisabled());await btn('Double head')[mobile?'tap':'click']();await btn('Done')[mobile?'tap':'click']();
 assert.equal((await read()).mode,'Curved');assert((await read()).double);
 if(!mobile){
   const stage=await p.locator('#stage').boundingBox();
   const edit=await p.locator('#arrowEdit').boundingBox();
   assert(Math.abs(edit.y+edit.height-stage.y-stage.height)<6);
   for(const form of ['Curved','Straight','Spiral']){
     await p.evaluate(form=>{
       const {S,C}=M,o=S.doc.layers[0].kfs[0].objs[0];
       Object.assign(o.t,{x:200,y:210,r:0,sx:1,sy:1});
       Object.assign(o.arrow,{mode:form,length:160,bend:-35,head:35});
       o.contours=[C.arrowContour(o.arrow)];S.view={px:60,py:40,z:1};S.autoFit=false;M.setTool('select');
     },form);
     for(const k of ['tip','tail']){
       const state=()=>p.evaluate(k=>{
         const one=M.singleSel(),o=one.o;
         return {fixed:M.arrowEndPoint(o,o.arrow,k==='tip'?'tail':'tip'),handle:M.arrowControls(one).find(h=>h.k===k).p,a:o.arrow};
       },k);
       const before=await state(),[x,y]=before.handle;
       await p.mouse.move(stage.x+x,stage.y+y);await p.mouse.down();
       await p.mouse.move(stage.x+x+(k==='tip'?40:-40),stage.y+y+25,{steps:4});await p.mouse.up();
       const after=await state();
       assert(after.a.length>before.a.length,form+k);
       assert.equal(after.a.head,before.a.head);
       assert(after.fixed.every((v,i)=>Math.abs(v-before.fixed[i])<.001));
     }
   }
 }
 await p.evaluate(()=>{
   const {C,S}=M,o=M.singleSel().o,l=C.mkLayer('targets'),k=l.kfs[0];
   k.objs=[10,210].map(x=>C.mkPath([C.rectContour(20,20)],{}, {x,y:50}));
   const next=structuredClone(k);next.f=10;next.objs[1].t.x+=100;k.tween='motion';l.kfs.push(next);
   S.doc.layers.push(l);C.setSkeletonScope(S.doc.layers);
   const arrow=S.doc.layers[0].kfs[0].objs[0];
   Object.assign(arrow.t,{x:110,y:-30,r:0,sx:1,sy:1});
   arrow.arrow.length=160;arrow.contours=[C.arrowContour(arrow.arrow)];
   S.view={px:60,py:260,z:1};S.autoFit=false;
 });
 const stage=await p.locator('#stage').boundingBox();
 for(const [key,x,y] of [['tail',70,310],['tip',260,300]]){
   await p.locator('#arrowEdit')[mobile?'tap':'click']();await btn('Attach '+key)[mobile?'tap':'click']();
   if(mobile)await p.touchscreen.tap(stage.x+x,stage.y+y);
   else await p.mouse.click(stage.x+x,stage.y+y);
   await p.waitForTimeout(150);assert((await read())[key],key);
 }
 await p.evaluate(()=>{
   const {C,S}=M,o=M.singleSel().o;
   if(o.arrow.tip.ni!==0||o.arrow.tail.ni!=null)throw Error('node / pivot');
   for(const f of [0,5,10]){
     const a=C.evalDoc(S.doc,f)[0].objs[0];
     if(Math.abs(a.arrow.length-(160+10*f))>.01||Math.abs(a.t.x-110-5*f)>.01||Math.abs(a.t.y+30)>.01||a.arrow.width!==o.arrow.width)throw Error('attachment '+f+' '+a.arrow.length);
   }
 });
 await p.evaluate(()=>M.setTool('arrow'));
 const dragEnd=async(x,y,dx,dy)=>{
   if(mobile)await swipe(stage.x+x,stage.y+y,dx,dy);
   else{await p.mouse.move(stage.x+x,stage.y+y);await p.mouse.down();await p.mouse.move(stage.x+x+dx,stage.y+y+dy,{steps:4});await p.mouse.up();}
 };
 await dragEnd(250,230,20,10);
 assert.deepEqual((await read()).tip.offset.map(Math.round),[10,-60]);
 await dragEnd(270,240,-10,60);
 assert.deepEqual((await read()).tip.offset,[0,0]);
 await dragEnd(90,230,15,0);
 assert.deepEqual((await read()).tail.offset.map(Math.round),[35,-80]);
 await p.evaluate(()=>{
   const {C,S}=M,doc=structuredClone(S.doc),target=doc.layers[1].kfs[0].objs[0];
   Object.assign(target.t,{r:90,sx:2,sy:3});target.pivot=[5,0];
   function check(x,y){
     const o=C.evalDoc(doc,0)[0].objs[0],r=o.t.r*Math.PI/180,d=o.arrow.length*o.t.sx/2;
     if(Math.hypot(o.t.x-d*Math.cos(r)-x,o.t.y-d*Math.sin(r)-y)>.01)throw Error('wrong tail');
   }
   check(90,95);
   const a=doc.layers[0].kfs[0].objs[0].arrow;
   delete a.tail.offset;delete a.tip.offset;check(10,60);
   C.setSkeletonScope(S.doc.layers);
 });
 assert.deepEqual(errors,[]);console.log('PASS arrow',mobile);await p.close();
 }
 }finally{await browser.close();}
})();
