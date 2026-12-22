const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:630}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});p.setDefaultTimeout(2500);
 const html=fs.readFileSync(__dirname+'/../../'+(mobile?'mobile/':'')+'index.html','utf8'),i=html.lastIndexOf('\n})();');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,C,setTool,loadDoc,refreshAll,openExport,startExport,renderFrameCanvas};saveFile=(n,b)=>window.saved=b;'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{
   const {C,S}=M,d=C.mkDoc(),l=d.layers[0],o=C.mkPath([C.rectContour(260,240)],{fill:'#ff0000'},{x:170,y:210});
   o.grad={type:'radial',m:[.125,0,0,.125,0,0],stops:[{o:0,c:'#ff0000',a:1},{o:1,c:'#0000ff',a:1}]};
   l.kfs[0].objs=[o];M.loadDoc(d);M.setTool('gradient');S.autoFit=false;S.view={z:1,px:0,py:0};S.sel=[{lid:l.id,id:o.id}];M.refreshAll();
 });
 const r=await p.locator('#stage').boundingBox();
 const tap=(x,y)=>mobile?p.touchscreen.tap(x+r.x,y+r.y):p.mouse.click(x+r.x,y+r.y);
 const stops=()=>p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs[0].grad.stops);
 const add=async(x,y)=>{
   if(mobile){await p.locator('#gradientPlus').tap();await tap(x,y);}
   else await p.mouse.dblclick(r.x+x,r.y+y);
 };
 await tap(170,261);assert.equal((await stops()).length,2);
 await add(170,261);assert.equal((await stops()).length,3);
 await tap(246,210);assert.equal((await stops()).length,3);
 await add(246,210);assert.equal((await stops()).length,4);
 if(!mobile){
   await p.mouse.move(r.x+170,r.y+261);await p.mouse.down();await p.mouse.move(r.x+170,r.y+238);await p.mouse.up();
   assert(Math.abs((await stops())[1].o-.274)<.01);
   await tap(170,238);assert(await p.locator('#gradientPopup').isHidden());
   await p.mouse.dblclick(r.x+170,r.y+238);assert(await p.locator('#gradientPopup').isVisible());
   const chip=p.locator('#gradientSwatches button').last();
   await chip.click();assert.equal((await stops())[1].c.toLowerCase(),(await chip.getAttribute('title')).toLowerCase());
   await p.keyboard.press('Escape');
   await p.locator('#gReverse').click();assert.equal((await stops())[0].c,'#0000ff');
   await p.locator('#gAdd').click();assert.equal((await stops()).length,5);
   await p.locator('#gstops .gx').click();assert.equal((await stops()).length,4);
 }else{
   const c=await p.context().newCDPSession(p);
   await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:170+r.x,y:261+r.y}]});
   await p.waitForTimeout(640);
   await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert(await p.locator('#gradientPopup').isVisible());
   assert.equal(await p.locator('#gradientSwatches button').count(),12);
   await p.locator('#gradientSample').tap();await tap(140,156);
   assert(await p.locator('#gradientPopup').isVisible());
   await p.locator('#gradientPopup .gx').tap();assert.equal((await stops()).length,3);
   await p.locator('#gradientPopup').getByText('Done').tap();
   const touch=(type,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:170+r.x,y:y+r.y}]:[]});
   await touch('touchStart',286);await p.waitForTimeout(140);await touch('touchMove',250);await p.waitForTimeout(80);await touch('touchEnd');
   assert(Math.abs((await stops())[1].o-.39)<.02);
   await p.locator('#mobilePropsToggle').tap();
   await p.locator('#gStrip').scrollIntoViewIfNeeded();
   const bar=await p.locator('#gStrip').boundingBox();
   await p.touchscreen.tap(bar.x+bar.width*.67,bar.y+12);
   assert.equal((await stops()).length,4);
   await p.locator('#gReverse').tap();assert.equal((await stops())[0].c,'#0000ff');
 }
 for(const tween of ['motion','shape']){
   const frames=await p.evaluate(async tween=>{
     const {C,S}=M,d=C.mkDoc(),l=d.layers[0];Object.assign(d,{frames:11,w:120,h:80,fps:12});
     const o=C.mkPath([C.rectContour(120,80)],{fill:'#ff0000'},{x:60,y:40});
     const b=structuredClone(o);b.fill='#0000ff';
     b.grad={type:'linear',m:[.075,0,0,.075,0,0],stops:[{o:0,c:'#0000ff',a:1},{o:.5,c:'#00ff00',a:1},{o:1,c:'#0000ff',a:.5}]};
     if(tween==='shape')o.grad={type:'linear',m:[-.075,0,0,-.075,0,0],stops:[{o:0,c:'#ff0000',a:1},{o:1,c:'#ff0000',a:1}]};
     l.kfs=[C.mkKf(0,[o]),C.mkKf(10,[b])];l.kfs[0].tween=tween;M.loadDoc(d);
     const mid=C.evalDoc(S.doc,5)[0].objs[0].grad;
     if(!mid||mid.stops.length!==3||mid.stops[2].a!==.75||Math.hypot(...mid.m.slice(0,2))<.07)throw Error('midpoint');
     M.openExport('gif');await M.startExport();return Array.from(new Uint8Array(await saved.arrayBuffer()));
   },tween);
   const rgb=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{input:Buffer.from(frames)});
   const colors=[0,5,10].map(f=>{const start=((f*80+40)*120+60)*3;return [...rgb.subarray(start,start+3)]});
   console.log(mobile,tween,colors);assert(colors[0][0]>220&&colors[1][0]>90&&colors[1][1]>90&&colors[2][1]>220);
 }
 assert.deepEqual(errors,[]);await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
