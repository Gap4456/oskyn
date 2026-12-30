const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 let html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),end=html.lastIndexOf('\n})();');
 html=html.slice(0,end)+'\nwindow.M={nodeScreen,C,S,H,REC,SK,CW,RH,loadDoc,setTool,setTab,setFrame,w2s,fitView,selectionControlsHidden,refreshAll,mobile,mobileMods,mobileKey,mobileTouch,mobileOpenPanel,mobileClosePanel,mobileApplyPanel,mobileSyncModifiers,clearDirty,boxFrom,drawPenPreview,SHAPER,dirty:()=>unsaved};\n'+html.slice(end);
 const desktop=fs.readFileSync(path.join(__dirname,'../../oskyn.html'),'utf8'),core=s=>s.match(/<script id="fcCore">([\s\S]*?)<\/script>/)[1];assert.equal(core(html),core(desktop));assert(!desktop.includes('mobileModifiers'));
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:375,height:667},hasTouch:true,isMobile:true,deviceScaleFactor:1}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://mobile.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://mobile.test/');await p.waitForSelector('#mobileToolsToggle',{timeout:4000});p.setDefaultTimeout(4000);
 await p.locator('#skipBackupReminder').check();
 await p.locator('#mFoot .primary').click();
 const cdp=await context.newCDPSession(p);
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y,id:1}]});
 const tap=k=>p.locator('#rail'+k).tap();
 for(const k of ['Shift','Alt','Control'])await tap(k);
 assert.deepEqual(await p.evaluate(()=>Object.keys(M.mobileMods).map(k=>M.mobileKey(k))),[true,true,true]);
 await tap('Shift');await tap('Alt');
 for(const part of ['anchor','out','anchor']){
   const start=await p.evaluate(part=>{
     const {C,S}=M,d=C.mkDoc(),l=d.layers[0];
     const nodes=[{x:0,y:0,ix:0,iy:0,ox:48,oy:-10},{x:120,y:80,ix:0,iy:0,ox:0,oy:0}];
     const o=C.mkPath([{nodes,closed:false}],{fill:null,stroke:'#000000'},{x:120,y:300});
     l.kfs[0].objs=[o];M.loadDoc(d);M.setTool('node');S.layerId=l.id;
     S.sel=[{lid:l.id,id:o.id}];S.nodeSel={ci:0,ni:0};Object.assign(S.view,{px:0,py:0,z:1});M.refreshAll();
     const r=document.querySelector('#stage').getBoundingClientRect();
     return M.nodeScreen(o,nodes[0],part).map((v,i)=>v+(i?r.top:r.left));
   },part);
   const fine=await p.evaluate(()=>M.mobileKey('Control'));
   await touch('touchStart',...start);await p.waitForTimeout(600);
   const lens=p.locator('#mobileNodeLens');
   assert(await lens.isVisible(),JSON.stringify(await p.evaluate(()=>[M.S.drag?.type,M.S.drag?.part,M.S.tool,location.href]))+errors);
   await touch('touchMove',start[0]+50,start[1]);await p.waitForTimeout(100);
   const delta=await p.evaluate(()=>{const d=M.S.drag;return d.part==='anchor'?d.n.x-d.n0.x:d.n.ox-d.n0.ox});
   assert(Math.abs(delta-(fine?10:50))<.1,part+': '+delta);
   if(process.env.LENS_SHOT&&part==='out')await p.screenshot({path:process.env.LENS_SHOT});
   await touch('touchEnd');await p.waitForTimeout(60);assert(!await lens.isVisible());
   assert.equal(await p.evaluate(()=>M.mobileKey('Control')),fine);
   if(part==='out')await tap('Control');
 }
// Check symbol controls with More expanded.
 for(const k of ['Shift','Alt','Control'])if(!await p.evaluate(k=>M.mobileKey(k),k))await tap(k);
 await p.locator('#mobileMore').tap();
 for(const [width,height] of [[375,667],[375,545],[844,390],[568,320]]){
   await p.setViewportSize({width,height});
   await p.evaluate(()=>{
     document.querySelector('#crumb').classList.add('on');
     document.querySelector('#crumbPath').textContent='Scene 1 / Long nested object name / Symbol';
   });
   await p.waitForTimeout(100);
   assert(await p.locator('#mobileCommands').isVisible());
   const blocked=await p.evaluate(()=>[...document.querySelectorAll('#mobileModRail button,#crumbBack,#crumbPreview,#mobileToolsToggle,#mobilePropsToggle,#mobileQuick button')].filter(el=>{
     const r=el.getBoundingClientRect();
     return !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   }).map(el=>el.id));
   assert.deepEqual(blocked,[],width+'x'+height+' blocked '+blocked);
 }
 assert.deepEqual(errors,[]);console.log('PASS sticky keys, node and handle magnifier, normal and fine movement');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
