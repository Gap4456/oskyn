const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:630}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});p.setDefaultTimeout(2500);
 const html=fs.readFileSync(__dirname+'/../../'+(mobile?'mobile/':'')+'index.html','utf8'),i=html.lastIndexOf('\n})();');
 await p.setContent(html.slice(0,i)+'\nwindow.M={S,C,setTool,loadDoc,refreshAll,REC,gradPts,w2s,findEval,setFrame,undo,gradientRefs,drawFrameObjs,selectColourPoint};saveFile=(n,b)=>window.saved=b;'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{
   const {C,S}=M,d=C.mkDoc(),l=d.layers[0],o=C.mkPath([C.rectContour(260,240)],{fill:'#ff0000'},{x:170,y:210});
   o.grad={type:'radial',m:[.125,0,0,.125,0,0],stops:[{o:0,c:'#ff0000',a:1},{o:.5,c:"#00ff00",a:1},{o:1,c:'#0000ff',a:1}]};
   l.kfs[0].objs=[o];d.frames=20;d.fps=24;const end=structuredClone(o);end.t.x+=38;l.kfs[0].tween="motion";l.kfs.push(C.mkKf(19,[end]));M.loadDoc(d);M.setTool('gradient');S.autoFit=false;S.view={z:1,px:0,py:0};S.sel=[{lid:l.id,id:o.id}];M.refreshAll();
 });
 const r=await p.locator('#stage').boundingBox();
 const c=await p.context().newCDPSession(p);
 const touch=(type,x,y)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y,id:1}]:[]});
 async function drag(x,y,dx,dy){
   if(mobile)await touch('touchStart',x,y);
   else{await p.mouse.move(x,y);await p.mouse.down();await p.keyboard.down('q');}
   await p.waitForTimeout(120);
   for(let j=1;j<=4;j++){
     if(mobile)await touch('touchMove',x+dx*j/4,y+dy*j/4);
     else await p.mouse.move(x+dx*j/4,y+dy*j/4);
     await p.waitForTimeout(55);
   }
   assert(await p.evaluate(()=>M.REC.running),'REC did not start');
   if(mobile)await touch('touchEnd');else{await p.mouse.up();await p.keyboard.up('q');}
   await p.waitForTimeout(80);
 }
 async function move(part,dx,dy){
   const [x,y]=await p.evaluate(part=>{
     const {lid,id}=M.S.sel[0],o=M.findEval(lid,id),q=M.gradPts(o).find(q=>q.id===part);
     return M.w2s(q.x,q.y);
   },part);
   await drag(r.x+x,r.y+y,dx,dy);
 }
 const poses=()=>p.evaluate(()=>Array.from({length:20},(_,i)=>{
   const o=M.C.evalLayerObjs(M.S.doc.layers.at(-1),i)[0];
   return [o.t.x,...o.grad.m,o.grad.stops[1].o,o.grad.stops[1].a];
 }));
 await p.evaluate(()=>document.querySelector('#pRecord').click());
 await move('grab',32,12);
 const first=await poses();
 assert(first.every((v,i)=>Math.abs(v[0]-170-i*2)<.01&&v[1]===.125&&v[4]===.125));
 assert(first[12][5]>30&&first[0][5]<first[12][5]);
 assert.equal(await p.evaluate(()=>M.S.doc.layers.length),2);
 await move('s',24,0);
 const second=await poses();
 assert.deepEqual(second.map(x=>x.slice(0,7)),first.map(x=>x.slice(0,7)));
 assert(second[12][7]>.65);
 if(mobile)await p.locator('#mobilePropsToggle').tap();
 await p.evaluate(()=>M.selectColourPoint(1));
 const slider=p.locator('#gstops input[type=range]').last();
 await slider.scrollIntoViewIfNeeded();const box=await slider.boundingBox();
 await drag(box.x+.85*box.width,box.y+box.height/2,-.55*box.width,0);
 const third=await poses();assert.deepEqual(third.map(x=>x.slice(0,8)),second.map(x=>x.slice(0,8)));assert(third[12][8]<.6);
 await p.evaluate(()=>M.undo());assert.deepEqual(await poses(),second);
 await p.evaluate(()=>{M.S.onion.on=true;M.S.onion.gradients=true;M.setFrame(3);M.refreshAll();});
 await p.waitForTimeout(100);
 assert.equal(await p.evaluate(()=>M.gradientRefs.length),2);
 const pixels=await p.evaluate(()=>[true,false].map(gradients=>{
   const cv=document.createElement('canvas');cv.width=350;cv.height=370;
   const ctx=cv.getContext('2d');M.drawFrameObjs(ctx,0,{tint:{c:'#0000ff',a:.3},onion:{width:1,gradients}});
   return [...ctx.getImageData(180,213,1,1).data];
 }));
 assert(pixels[0][0]>150&&pixels[1][2]>230&&Math.abs(pixels[0][3]-76)<3);
 if(mobile)await p.getByRole('button',{name:'Close Properties panel',exact:true}).tap();
 await p.evaluate(()=>{M.setFrame(0);document.querySelector('#pRecord').click()});
 await move('y',8,-30);
 const ellipse=await poses();
 assert(ellipse[15][4]<.10);
 await move('r',-29,36);
 const turned=await poses();
 assert(turned[15][2]>.03);
 for(const [i,t] of turned.entries()){
   assert(Math.abs(Math.hypot(t[3],t[4])/Math.hypot(t[1],t[2])-Math.hypot(ellipse[i][3],ellipse[i][4])/.125)<.00001);
   assert.deepEqual(t.slice(5),second[i].slice(5));
 }
 await p.evaluate(()=>{document.querySelector('#pRecord').click();M.S.onion.on=false;M.refreshAll()});
 await p.evaluate(()=>{
   const {C,S}=M,d=C.mkDoc(),l=d.layers[0],o=C.mkPath([C.rectContour(260,240)],{fill:'#ff0000'},{x:170,y:210});
   o.grad={type:'linear',m:[.125,0,0,.125,0,0],stops:[{o:0,c:'#ff0000',a:1},{o:.5,c:'#00ff00',a:1},{o:1,c:'#0000ff',a:1}]};
   l.kfs[0].objs=[o];d.frames=20;M.loadDoc(d);M.setTool('gradient');S.autoFit=false;S.view={z:1,px:0,py:0};
   S.sel=[{lid:l.id,id:o.id}];M.refreshAll();document.querySelector('#pRecord').click();
 });
 await move('grab',18,-12);const shifted=await poses();
 await move('b',-26,32);const rotated=await poses();
 assert.deepEqual(rotated.map(x=>x.slice(5)),shifted.map(x=>x.slice(5)));
 assert(rotated[16][2]>.03&&shifted[16][5]>15);
 await p.evaluate(()=>document.querySelector('#pRecord').click());
 if(mobile)await p.locator('#mobileTimelineToggle').tap();
 await p.locator('#pOnionOpt').click();
 assert(await p.locator('#opGradients').isChecked());
 await p.locator('#opGradients').uncheck();
 assert.equal(await p.evaluate(()=>M.S.onion.gradients),false);
 assert.deepEqual(errors,[]);console.log('PASS',mobile?'mobile':'desktop','gradient REC, overdub, undo, guides, tint and alpha');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
