const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={CW,RH,undo,redo,setFrame,frameAction,refreshAll,getPivot,multiTransformState,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{
   const {S,C}=M,d=C.mkDoc(),l=d.layers[0];
   l.kfs[0].objs=[C.mkPath([C.rectContour(60,40)],{}, {x:100,y:100})];
   d.layers.push(C.mkLayer('Other'));M.loadDoc(d);M.setTool('select');
   S.layerId=l.id;S.sel=[{lid:l.id,id:l.kfs[0].objs[0].id}];M.setFrame(3);M.refreshAll();document.activeElement.blur();
 });
 await p.keyboard.press('ArrowRight');
 const read=()=>p.evaluate(()=>M.S.doc.layers[0].kfs.map(k=>[k.f,k.objs[0]?.t.x,k.tween,k.pendingFrom??null]));
 const draft=[[0,100,'none',null],[3,101,'none',0]];
 assert.deepEqual(await read(),draft);
 await p.evaluate(()=>{const d=JSON.parse(JSON.stringify(M.S.doc));M.loadDoc(d);M.S.layerId=d.layers[0].id;M.setFrame(3);M.refreshAll();});assert.deepEqual(await read(),draft);
 const press=k=>p.keyboard.press(k);
 const frame=()=>p.evaluate(()=>M.S.frame);
 await press('PageUp');assert.equal(await p.evaluate(()=>M.S.layerId===M.S.doc.layers[1].id),true);
 await press('PageDown');assert.equal(await frame(),3);
 await press('Shift+.');assert.equal(await frame(),13);
 await press('Alt+,');assert.equal(await frame(),0);
 await press('Control+.');assert.equal(await frame(),3);
 await press('Alt+.');assert.equal(await frame(),47);
 await press('Control+,');assert.equal(await frame(),3);
 assert.deepEqual(await read(),draft);
 await p.evaluate(()=>{const l=M.S.doc.layers[0];M.S.sel=[{lid:l.id,id:l.kfs[1].objs[0].id}]});
 await p.keyboard.down('Backspace');await p.keyboard.down('Backspace');await p.keyboard.up('Backspace');
 assert.deepEqual(await read(),[[0,100,'none',null]]);
 await press('Control+z');assert.deepEqual(await read(),draft);
 for(const [key,type] of [['Enter','none'],['Control+Enter','none'],['t','motion'],['Shift+t','shape']]){
   await press(key);assert.deepEqual(await read(),[[0,100,type,null],[3,101,'none',null]]);
   await press('Control+z');assert.deepEqual(await read(),draft);
 }
 await p.evaluate(()=>{const l=M.S.doc.layers[0];M.S.sel=[{lid:l.id,id:l.kfs[1].objs[0].id}]});
 await press('.');await press('ArrowRight');
 const next=[[0,100,'none',null],[3,101,'none',null],[4,102,'none',3]];
 assert.deepEqual(await read(),next);
 await press('Control+z');assert.deepEqual(await read(),draft);
 await press(',');assert.equal(await frame(),3);
 for(const [key,type] of [['t','motion'],['Shift+t','shape']]){
   await press(key);await press('.');await press('ArrowRight');await press('Control+Enter');
   assert.deepEqual(await read(),[[0,100,type,null],[3,101,type,null],[4,102,'none',null]]);
   await press('Control+z');await press('Control+z');await press('Control+z');
   assert.deepEqual(await read(),draft);
 }
 if(mobile)await p.getByText('Timeline',{exact:true}).filter({visible:true}).first().tap();
 const cells=p.locator('#tlCells');await cells.waitFor();
 const click=async(f,row)=>{
   const {x,y}=await cells.boundingBox(),[w,h]=await p.evaluate(()=>[M.CW,M.RH]);
   if(mobile)await p.touchscreen.tap(x+w*(f+.5),y+h*(row+.5));
   else await p.mouse.click(x+w*(f+.5),y+h*(row+.5));
   await p.waitForTimeout(100);
 };
 await click(2,0);assert.deepEqual(await read(),draft);
 await click(2,1);assert.deepEqual(await read(),[[0,101,'none',null]]);
 await p.evaluate(()=>M.undo());assert.deepEqual(await read(),draft);
 assert.equal(await p.evaluate(()=>M.S.frame),3);
 await click(3,1);assert.deepEqual(await read(),[[0,100,'none',null],[3,101,'none',null]]);
 for(const kind of ['key','motion','shape']){
   await p.evaluate(k=>{M.undo();M.frameAction(k)},kind);
   assert.deepEqual(await read(),[[0,100,kind==='key'?'none':kind,null],[3,101,'none',null]]);
 }
 assert.deepEqual(errors,[]);await p.close();console.log('PASS pending',mobile);
 }
 }finally{await browser.close();}
})();
