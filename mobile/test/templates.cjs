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
 const tool=p.locator('[data-tool=star]');
 await tool.scrollIntoViewIfNeeded();
 const r=await tool.boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
 if(mobile)await touch('touchStart',x,y);else{await p.mouse.move(x,y);await p.mouse.down();}
 await p.waitForTimeout(540);if(mobile)await touch('touchEnd');else await p.mouse.up();
 const gallery=p.locator('#starGallery'),button=(name,root=gallery)=>root.getByRole('button',{name,exact:true});
 const press=async loc=>mobile?loc.tap():loc.click();
 await gallery.waitFor();assert.equal(await gallery.locator('.sgGrid button').count(),16);
 await press(button('Clover'));
 if(process.env.SHOTS)await p.screenshot({path:'/tmp/presets'+mobile+'.png'});
 await press(button('Apply'));
 if(mobile)await swipe(100,245,130,130);else{await p.mouse.move(350,310);await p.mouse.down();await p.mouse.move(600,560);await p.mouse.up();}
 const read=()=>p.evaluate(()=>M.singleSel()?.o);
 assert.equal((await read()).star.points,3);
 const editor=p.locator('#starEditor');
 async function open(){
   if(mobile){await p.locator('#starCountHUD button:visible').tap();await press(button('▦ Templates',editor));}
   else await p.locator('#starTemplates').click();
   await gallery.waitFor();
 }
 await p.evaluate(()=>{
   const o=M.S.doc.layers[0].kfs[0].objs[0];
   o.t.r=17;o.pivot=[5,-4];o.sw=2;o.fill='#88ff55';
   o.grad={type:'linear',m:[.1,0,0,.1,0,0],stops:[{o:0,c:'#88ff55',a:1},{o:1,c:'#22aa00',a:1}]};
 });
 await open();await press(button('Gear'));await press(button('Mutate'));
 assert.equal(await gallery.locator('.sgGrid button').count(),9);
 await press(button('Variation 3'));
 p.once('dialog',d=>d.accept('My gear'));await press(button('+ Save current'));
 await button('My gear').waitFor();
 await press(button('Built-in'));await press(button('Lucky Clover'));
 const before=await read();await press(button('Apply'));
 if(mobile){await press(button('Undo',editor));await press(button('Redo',editor));await press(button('Done',editor));}
 const after=await read();assert.equal(after.star.points,4);
 for(const key of ['t','pivot','fill','stroke','grad','sw'])assert.deepEqual(before[key],after[key]);
 await open();await press(button('My templates'));await press(button('My gear'));
 const download=p.waitForEvent('download');await press(button('Export'));
 const file=await (await download).path();
 p.once('dialog',d=>d.accept('Renamed'));await press(button('Rename'));
 await button('Renamed').waitFor();
 p.once('dialog',d=>d.accept());await press(button('Delete'));
 const chooser=p.waitForEvent('filechooser');await press(button('Import'));
 await (await chooser).setFiles({name:'gear.star.json',mimeType:'application/json',buffer:fs.readFileSync(file)});
 await button('My gear').waitFor();
 await press(button('Close'));assert.deepEqual(await read(),after);
 assert.deepEqual(errors,[]);console.log('PASS templates',mobile);await p.close();
 }
 }finally{await browser.close();}
})();
