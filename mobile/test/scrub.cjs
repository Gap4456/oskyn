const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 let html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),end=html.lastIndexOf('\n})();');
 html=html.slice(0,end)+'\nwindow.M={C,S,H,REC,SK,CW,RH,loadDoc,setTool,setTab,setFrame,w2s,fitView,selectionControlsHidden,refreshAll,mobile,mobileMods,mobileKey,mobileTouch,mobileOpenPanel,mobileClosePanel,mobileApplyPanel,mobileSyncModifiers,clearDirty,boxFrom,drawPenPreview,SHAPER,dirty:()=>unsaved};\n'+html.slice(end);
 const desktop=fs.readFileSync(path.join(__dirname,'../../oskyn.html'),'utf8'),core=s=>s.match(/<script id="fcCore">([\s\S]*?)<\/script>/)[1];assert.equal(core(html),core(desktop));assert(!desktop.includes('mobileModifiers'));
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://mobile.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://mobile.test/');await p.waitForSelector('#mobileToolsToggle');
 await p.locator('#mFoot .primary').click();
  await p.setViewportSize({width:375,height:545});
  await p.locator('#mobileTimelineToggle').tap();
  const cdp=await context.newCDPSession(p),touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id])=>({x,y,id,radiusX:4,radiusY:4,force:.5}))});
  await p.evaluate(()=>{
    const {C}=M,d=C.mkDoc(),l=C.mkLayer('Second');
    d.layers.push(l);d.onionFrames=[0];
    for(const [i,layer] of d.layers.entries()) layer.kfs[0].objs=[C.mkPath([C.rectContour(100,80)],{fill:i?'#ff0000':'#0000ff'},{x:160+i*320,y:180})];
    M.loadDoc(d);M.setFrame(0);
  });
  const peek=p.locator('#mobileFramePeek');
  const colors=()=>peek.locator('canvas').evaluate(c=>[.25,.75].map(x=>[...c.getContext('2d').getImageData(c.width*x,c.height/2,1,1).data].slice(0,3)));
  const r=await p.locator('#tlRuler').boundingBox(),x=r.x+20,y=r.y+34;
  await touch('touchStart',[[x,y,1]]);
  assert(await peek.isVisible());
  assert.deepEqual(await colors(),[[0,0,255],[255,0,0]]);
  await touch('touchMove',[[x+120,y,1]]);
  assert.equal(await p.evaluate(()=>M.S.frame),3);
  await touch('touchMove',[[x+40,y,1]]);
  await touch('touchEnd',[]);
  assert.deepEqual(await p.evaluate(()=>[M.S.frame,M.S.doc.onionFrames]),[1,[0]]);
  assert(await peek.isHidden());
  const cell=await p.locator('#tlCells').boundingBox();
  await touch('touchStart',[[cell.x+20,cell.y+22,1]]);
  await p.waitForTimeout(360);
  assert(await peek.isVisible());
  const [a,b]=await colors();
  assert.notDeepEqual(a,[0,0,255]);assert.deepEqual(b,[255,0,0]);
  await touch('touchEnd',[]);assert(await peek.isHidden());
  assert.equal(await p.evaluate(()=>M.S.frame),1);
  assert.deepEqual(errors,[]);console.log('PASS scrub, static onion, preview isolation and release');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
