const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 let html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8'),end=html.lastIndexOf('\n})();');
 html=html.slice(0,end)+'\nwindow.M={C,S,H,REC,SK,CW,RH,loadDoc,setTool,setTab,setFrame,w2s,fitView,selectionControlsHidden,refreshAll,mobile,mobileMods,mobileKey,mobileTouch,mobileOpenPanel,mobileClosePanel,mobileApplyPanel,mobileSyncModifiers,clearDirty,boxFrom,drawPenPreview,SHAPER,dirty:()=>unsaved};\n'+html.slice(end);
 const desktop=fs.readFileSync(path.join(__dirname,'../../oskyn.html'),'utf8'),core=s=>s.match(/<script id="fcCore">([\s\S]*?)<\/script>/)[1];assert.equal(core(html),core(desktop));assert(!desktop.includes('mobileModifiers'));
 const browser=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 try{
  const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://mobile.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://mobile.test/');await p.waitForSelector('#mobileToolsToggle');
 await p.locator('#skipBackupReminder').check();
 await p.locator('#mFoot .primary').click();
  await p.setViewportSize({width:375,height:545});
  await p.locator('#mobileTimelineToggle').tap();
  const tapLayer=s=>p.locator(s).tap({timeout:2000});
  assert.equal((await p.locator('#tlLayers').boundingBox()).width,40);
  await tapLayer('.layer-short');
  await tapLayer('#lAdd');
  await tapLayer('#lDown');
  assert.equal(await p.locator('.lrow.cur .lname').textContent(),'Layer 2');
  assert.equal(await p.locator('.lrow .lname').last().textContent(),'Layer 2');
  await tapLayer('#lUp');
  assert.equal(await p.locator('.lrow .lname').first().textContent(),'Layer 2');
  await tapLayer('#layerRename');
  await p.locator('#mBody input').fill('Ābols');await tapLayer('#mFoot .primary');
  await tapLayer('#layerCollapse');
  assert.equal(await p.locator('.cur .layer-short').innerText(),'Ā');
  await tapLayer('.cur .layer-short');
  await tapLayer('#lDel');await tapLayer('#layerCollapse');
  console.log('PASS compact layers, add, lower, raise, rename and collapse');
  await p.reload();await p.waitForSelector('#mobileToolsToggle');
  await p.setViewportSize({width:844,height:390});
  await p.setViewportSize({width:375,height:545});
  await p.evaluate(()=>{
    const {S,C}=M,d=C.mkDoc(),l=d.layers[0],make=x=>C.mkPath([C.rectContour(60,40,0)],{fill:'#7755ff'},{x,y:180});
    const hat=make(200);l.kfs[0].objs=[hat,make(360)];
    M.loadDoc(d);M.setTool('select');M.fitView();S.sel=[{lid:l.id,id:hat.id}];M.refreshAll();
  });
  const tapAttach=s=>p.locator(s).tap({timeout:2200});
  await tapAttach('#mobilePropsToggle');await tapAttach('#mobileAttach');
  await tapAttach('#mFoot .primary');
  assert.equal(await p.locator('#attachPoint').getAttribute('aria-pressed'),'true');
  await tapAttach('#mobileEsc');
  assert.equal(await p.locator('#attachPoint').getAttribute('aria-pressed'),'false');
  assert.equal(await p.evaluate(()=>M.S.sel.length),1);
  await tapAttach('#mobilePropsToggle');await tapAttach('#mobileAttach');
  await tapAttach('#mFoot .primary');
  const nodeXY=await p.evaluate(()=>M.w2s(330,160));
  await p.touchscreen.tap(...nodeXY);
  await p.locator('#attachOffset').waitFor({state:'visible',timeout:2000});
  await tapAttach('#mFoot button:first-child');
  console.log('PASS mobile object attachment, Esc, retry and touch node selection');
  for(const smart of [true,false]){
    const xy=await p.evaluate(()=>{
      const {S,C}=M,d=C.mkDoc(),l=d.layers[0];
      const rect=()=>C.mkPath([C.rectContour(60,40,0)],{fill:'#7755ff'});
      const group=(id,x,y,children)=>({id,kind:'group',children,t:{...C.newT(),x,y}});
      const hat=group('hat',140,100,[rect(),rect()]);
      const target=group('bird',360,180,[group('head',10,0,[rect()])]);
      const moved=structuredClone(target);
      Object.assign(moved.t,{x:400,r:90,sx:2});
      l.kfs=[C.mkKf(0,[hat,target]),C.mkKf(6,[moved])];
      M.loadDoc(d);M.setTool('select');M.fitView();S.sel=[{lid:l.id,id:hat.id}];M.refreshAll();
      return M.w2s(340,160);
    });
    await tapAttach('#mobilePropsToggle');await tapAttach('#mobileAttach');
    await tapAttach('#mFoot .primary');await p.touchscreen.tap(...xy);
    if(!smart)await tapAttach('#attachSmart');
    await tapAttach('#mFoot .primary');
    const pose=await p.evaluate(()=>M.S.doc.layers[0].kfs[1].objs.find(o=>o.id==='hat'));
    assert.equal(pose?.children.length,2);
    assert(Math.abs(pose.t.x-220)<.01&&Math.abs(pose.t.y-80)<.01,JSON.stringify(pose?.t));
  }
  console.log('PASS group to nested group attachment with rotation, scaling and offset, smart on/off');
  for(const grouped of [false,true]){
    const xy=await p.evaluate(grouped=>{
      const {S,C}=M,d=C.mkDoc(),l=d.layers[0];
      const rect=()=>C.mkPath([C.rectContour(60,40,0)],{fill:'#7755ff'});
      const hat=rect();hat.t.x=410;hat.t.y=180;hat.pivot=[10,0];
      const target=grouped?{id:'group',kind:'group',children:[rect()],t:C.newT()}:rect();
      target.pivot=[-10,0];target.t.x=330;target.t.y=180;
      const moved=structuredClone(target);
      Object.assign(moved.t,{x:360,y:200,r:90,sx:2,sy:2});
      l.kfs=[C.mkKf(0,[hat,target]),C.mkKf(8,[moved])];l.kfs[0].tween='motion';
      M.loadDoc(d);M.setTool('select');M.fitView();S.sel=[{lid:l.id,id:hat.id}];M.refreshAll();
      return M.w2s(300,160);
    },grouped);
    await tapAttach('#mobilePropsToggle');await tapAttach('#mobileAttach');
    await tapAttach('#mFoot .primary');await p.touchscreen.tap(...xy);
    await tapAttach('#attachOrbit');
    if(grouped){await tapAttach('#orbitSpin');await p.fill('#orbitAngle','360');}
    await tapAttach('#mFoot .primary');
    const poses=await p.evaluate(()=>{
      const {S,C}=M,l=S.doc.layers[0];
      return [0,2,4,6,8].map(f=>{
        const o=C.evalLayerObjs(l,f).find(o=>o.id===l.kfs[0].objs[0].id);
        return [...C.mapply(C.matOf(o.t),...o.pivot),o.t.r];
      });
    });
    poses.forEach(([x,y,r],i)=>{
      const angle=(grouped?450:90)*i/4;
      assert(Math.abs(x-320-i*10-100*Math.cos(angle*Math.PI/180))<.01,JSON.stringify(poses));
      assert(Math.abs(y-180-100*Math.sin(angle*Math.PI/180))<.01);
      assert(Math.abs(r-(grouped?angle:0))<.01);
    });
  }
  console.log('PASS Orbit, moving custom pivot, group and shape, fixed radius, +360 and spin');
  await p.reload();await p.waitForSelector('#mobileToolsToggle');
  await p.setViewportSize({width:844,height:390});
  const samples=await p.evaluate(()=>{
    const C=M.C, o=C.mkPath([C.rectContour(40,40,0)],{fill:'#ff0000'});
    o.t.x=o.t.y=50;
    function sample(blur){
      const ctx=document.createElement('canvas').getContext('2d');
      C.drawObj(ctx,{...o,blur});
      return [ [50,50],[72,50],[50,72] ].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data));
    }
    const proto=CanvasRenderingContext2D.prototype, desc=Object.getOwnPropertyDescriptor(proto,'filter');
    const native=sample(6);
    try {delete proto.filter; return {native,soft:sample(6),sharp:sample(0)};}
    finally {if(desc)Object.defineProperty(proto,'filter',desc);}
  });
  assert.equal(samples.sharp[1][3],0);
  assert.equal(samples.soft[0][3],255);
  for(const i of [1,2]){
    assert(samples.soft[i][0]>250 && samples.soft[i][3]>0);
    assert(Math.abs(samples.soft[i][3]-samples.native[i][3])<10);
  }
  console.log('PASS mobile blur without Canvas filter, both axes and transparent edges');
  const cdp=await context.newCDPSession(p),touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y,id])=>({x,y,id,radiusX:4,radiusY:4,force:.5}))});
  async function center(selector){const b=await p.locator(selector).boundingBox();return [b.x+b.width/2,b.y+b.height/2];}
  async function stroke(a,b,delay=100){await touch('touchStart',[[...a,1]]);if(delay)await p.waitForTimeout(delay);await touch('touchMove',[[...b,1]]);await touch('touchEnd',[]);}
  async function at(x,y){return p.evaluate(([x,y])=>M.w2s(x,y),[x,y]);}
  async function revealTool(selector){if(!await p.locator('#mobilePanel-tools').isVisible())await p.locator('#mobileToolsToggle').tap();await p.locator(selector).evaluate(e=>e.scrollIntoView({block:'nearest'}));}
  async function chooseTool(id){await revealTool('[data-tool="'+id+'"]');await p.locator('[data-tool="'+id+'"]').tap();assert.equal(await p.evaluate(()=>M.S.tool),id);assert.equal(await p.locator('#mobilePanel-tools').isVisible(),false);}
  await p.setViewportSize({width:375,height:545});await p.waitForTimeout(100);
  await p.locator('#mobileToolsToggle').tap();
  const palette=p.locator('#mobilePanel-tools'),bounds=await palette.boundingBox();
  assert(Math.abs(bounds.x+bounds.width/2-187.5)<1);
  assert.equal(await p.locator('#tools').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),3);
  assert(await p.locator('#tools .tool').evaluateAll(bs=>bs.every(b=>b.offsetWidth>=70&&b.offsetHeight>=44)));
  const active=await p.evaluate(()=>M.S.tool);
  await stroke(await center('[data-tool="line"]'),[180,125],60);await p.waitForTimeout(250);
  assert(await palette.isVisible());assert.equal(await p.evaluate(()=>M.S.tool),active);
  assert(await palette.locator('.mobile-panel-viewport').evaluate(e=>e.scrollTop>0));
  await palette.getByRole('button',{name:'Scroll Tools to start'}).tap();
  await palette.getByRole('button',{name:'Close Tools panel'}).tap();
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(100);
  console.log('PASS centered 3-column phone palette and touch swipe without tool activation');
  assert.equal(await p.evaluate(()=>M.CW),40);assert.equal(await p.evaluate(()=>M.RH),44);
  assert(await p.locator('#bUndo').isVisible());assert(await p.locator('#bRedo').isVisible());assert.equal(await p.locator('#mobilePanel-tools').isVisible(),false);
  await chooseTool('rect');await p.evaluate(()=>{M.S.view={z:1,px:100,py:50};M.S.autoFit=false;});await stroke([250,130],[330,190]);assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),1);assert.equal(await p.evaluate(()=>M.H.stack.length),1);
  assert(await p.evaluate(()=>{const o=M.S.doc.layers[0].kfs[0].objs[0],b=M.C.localBounds(o);return Math.abs((b.x1-b.x0)-(b.y1-b.y0))<1e-6;}));
  assert(await p.evaluate(()=>{for(const type of ['rect','ellipse'])for(const dx of [-120,120])for(const dy of [-60,60]){const b=M.boxFrom({type,start:{x:200,y:200},cur:{x:200+dx,y:200+dy},shift:false});if(b.w!==120||b.h!==120)return false;}const nodes=[M.C.node(10,10),M.C.node(80,10),M.C.node(80,70)],hover={x:10,y:10};M.S.pen={nodes,hover,drag:null};let curves=0;const ctx=new Proxy({bezierCurveTo(){curves++;}}, {get:(o,k)=>o[k]||(()=>{})});M.drawPenPreview(ctx);const valid=curves===2&&M.S.pen.hover===hover&&M.S.pen.nodes===nodes;M.S.pen=null;return valid;}));
  console.log('PASS mobile Rectangle/Ellipse constrain without Shift in every direction; Pen preview draws only placed segments and preserves draft data');
  await revealTool('#shapeToolbar');await p.locator('#shapeToolbar').tap();assert(await p.evaluate(()=>M.SHAPER.enabled.rect));assert.equal(await p.locator('#shapeEdit').getAttribute('aria-pressed'),'true');await revealTool('#shapeToolbar');await p.locator('#shapeToolbar').tap();assert(await p.evaluate(()=>!M.SHAPER.enabled.rect));await chooseTool('rect');
  await p.locator('#bUndo').tap();await p.waitForFunction(()=>M.S.doc.layers[0].kfs[0].objs.length===0);await p.locator('#bRedo').tap();await p.waitForFunction(()=>M.S.doc.layers[0].kfs[0].objs.length===1);
  await chooseTool('brush');await stroke([380,130],[440,160]);assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),2);
  await chooseTool('bone');await chooseTool('node');await chooseTool('select');
  console.log('PASS shared-core mobile build, full-screen canvas, all tools including Node/Bone, touch Rectangle/Brush and persistent working Undo/Redo');
  // Native panel scrolling keeps the sheet open and leaves the canvas alone.
  assert.equal(await p.locator('.mobile-nav-pad').count(),0);
  assert(await p.locator('#mobilePreview').isVisible());assert(await p.locator('#mobileDelete').isVisible());await p.locator('#mobilePreview').tap();assert(await p.locator('#prev').evaluate(e=>e.classList.contains('on')));await p.locator('#prev').evaluate(e=>e.classList.remove('on'));
  await p.evaluate(()=>{const l=M.S.doc.layers[0];M.S.sel=[{lid:l.id,id:l.kfs[0].objs[1].id}];});await p.locator('#mobileDelete').tap();assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),1);await p.locator('#bUndo').tap();assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),2);
  await p.locator('#mobilePropsToggle').tap();assert(await p.locator('#mobilePanel-props').isVisible());
  const view=await p.evaluate(()=>({...M.S.view})),vbox=await p.locator('#mobilePanel-props .mobile-panel-viewport').boundingBox();
  await stroke([vbox.x+10,vbox.y+vbox.height-15],[vbox.x+10,vbox.y+15],30);await p.waitForTimeout(100);
  assert(await p.locator('#mobilePanel-props').isVisible());assert.deepEqual(await p.evaluate(()=>M.S.view),view);
  await p.locator('#mobileTimelineToggle').tap();assert(await p.locator('#mobilePanel-timeline').isVisible());assert.equal(await p.locator('#mobilePanel-props').isVisible(),false);await p.getByRole('button',{name:'Close Timeline panel',exact:true}).tap();
  console.log('PASS visible Preview/Delete, Delete undo, native panel scrolling, one panel at a time');
  await p.setViewportSize({width:375,height:545});await p.waitForTimeout(100);
  await p.locator('#mobileTimelineToggle').tap();
  const timelinePanel=p.locator('#mobilePanel-timeline'),wide=await timelinePanel.boundingBox();
  assert(wide.width>=360&&wide.height>=400);
  const expand=p.getByRole('button',{name:'Full screen timeline'});
  await expand.tap();const full=await timelinePanel.boundingBox();
  assert(full.width===375&&full.height===545);
  await p.locator('#pOnionOpt').tap({timeout:3000});
  const pin=p.locator('#mobilePinFrame');
  await pin.tap({timeout:3000});
  assert(await p.evaluate(()=>M.S.onion.on && M.S.doc.onionFrames.includes(M.S.frame)));
  await p.locator('#opPins .op-pin button').last().tap({timeout:3000});
  assert(await p.evaluate(()=>!M.S.doc.onionFrames.length));
  await p.locator('#opDone').tap({timeout:3000});
  console.log('PASS touch onion reference pin and removal in fullscreen timeline');
  await expand.tap();await p.getByRole('button',{name:'Close Timeline panel',exact:true}).tap();
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(100);
  console.log('PASS wide portrait timeline and full screen toggle');
  // Latched Shift survives closing Tools; its visual reminder never catches input.
  await revealTool('#mobileModShift');await p.locator('#mobileModShift').tap();assert(await p.evaluate(()=>M.mobileKey('Shift')));await chooseTool('rect');assert(await p.locator('#mobileReminderShift').isVisible());assert.equal(await p.locator('#mobileReminders').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
  await stroke([500,130],[580,175]);assert(await p.evaluate(()=>{const o=M.S.doc.layers[0].kfs[0].objs.at(-1),b=M.C.localBounds(o);return Math.abs((b.x1-b.x0)-(b.y1-b.y0))<1e-5;}));
  await revealTool('#mobileModShift');await p.locator('#mobileModShift').tap();assert.equal(await p.evaluate(()=>M.mobileKey('Shift')),false);await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();
  await revealTool('#mobileModShift');const held=await center('#mobileModShift');await touch('touchStart',[[...held,9]]);await touch('touchStart',[[...held,9],[560,130,1]]);await p.waitForTimeout(100);await touch('touchMove',[[...held,9],[630,175,1]]);await touch('touchEnd',[[...held,9]]);await touch('touchEnd',[]);assert.equal(await p.evaluate(()=>M.mobileKey('Shift')),false);assert(await p.evaluate(()=>{const o=M.S.doc.layers[0].kfs[0].objs.at(-1),b=M.C.localBounds(o);return Math.abs((b.x1-b.x0)-(b.y1-b.y0))<1e-5;}));await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();
  console.log('PASS tap-latched and physically held Shift constrain drawing; a UI modifier finger is excluded from canvas pinch; passive reminders');
  // A late second canvas finger rolls back an eraser edit exactly.
  await p.evaluate(()=>{const {C,S}=M,d=C.mkDoc(),o=C.mkPath([C.rectContour(180,100)],{fill:'#55cc99',stroke:null},{x:300,y:180});d.name='Phone';d.layers[0].kfs[0].objs=[o];M.loadDoc(d);S.view={z:1,px:20,py:20};S.autoFit=false;M.clearDirty();M.refreshAll();window.before=JSON.stringify(S.doc);window.historyBefore=M.H.stack.length;});
  await chooseTool('eraser');const pos=await at(300,180),other=[pos[0]+60,pos[1]];await touch('touchStart',[[...pos,1]]);await p.waitForTimeout(130);assert.notEqual(await p.evaluate(()=>JSON.stringify(M.S.doc)),await p.evaluate(()=>before));
  await touch('touchStart',[[...pos,1],[...other,2]]);assert.deepEqual(await p.evaluate(()=>M.S.doc),await p.evaluate(()=>JSON.parse(before)));assert.equal(await p.evaluate(()=>M.H.stack.length),await p.evaluate(()=>historyBefore));assert.equal(await p.evaluate(()=>M.dirty()),false);
  const v=await p.evaluate(()=>({...M.S.view}));await touch('touchMove',[[pos[0]-10,pos[1]+8,1],[other[0]+20,other[1]+8,2]]);assert(await p.evaluate(z=>M.S.view.z>z,v.z));await touch('touchEnd',[[pos[0]-10,pos[1]+8,1]]);await touch('touchMove',[[other[0]+15,other[1]+10,2]]);await touch('touchEnd',[]);assert.deepEqual(await p.evaluate(()=>M.S.doc),await p.evaluate(()=>JSON.parse(before)));assert.equal(await p.evaluate(()=>M.mobileTouch.points.size),0);
  console.log('PASS true two-pointer canvas pinch/pan; eraser edit rolled back; history/dirty preserved; no mark after one finger lifts');
  // Drag-to-record is armed by the real UI and creates real frame keys/counter.
  await chooseTool('select');await p.evaluate(()=>{const l=M.S.doc.layers[0];M.S.sel=[{lid:l.id,id:l.kfs[0].objs[0].id}];M.S.view={z:1,px:20,py:20};M.S.autoFit=false;M.refreshAll();});
  await revealTool('#pRecord');await p.locator('#pRecord').tap();assert(await p.evaluate(()=>M.REC.armed));await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();assert(await p.locator('#mobileRecordStatus').isVisible());
  const start=await at(300,180);await touch('touchStart',[[...start,1]]);await p.waitForTimeout(100);await touch('touchMove',[[start[0]+35,start[1]+10,1]]);await p.waitForFunction(()=>M.REC.running);await p.waitForTimeout(160);await touch('touchMove',[[start[0]+45,start[1]+15,1]]);assert.match(await p.locator('#mobileRecordCount').innerText(),/\d+ frames recorded/);await touch('touchEnd',[]);assert(await p.evaluate(()=>M.REC.armed&&!M.REC.running));assert(await p.evaluate(()=>M.mobile.recorded.size>=3));assert.equal(await p.evaluate(()=>M.H.stack.length),1);
  await revealTool('#pRecord');await p.locator('#pRecord').tap();await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();assert.equal(await p.evaluate(()=>M.REC.armed),false);await p.locator('#bUndo').tap();assert.equal(await p.evaluate(()=>M.S.doc.layers.length),1);
  console.log('PASS latched REC starts on a real drag, counts stored frames live, stops on release, remains armed, disarms and undoes as one take');
  // Bone uses a tap to expose its radial actions; no mouse hover is required.
  await p.evaluate(()=>{const {C}=M,d=C.mkDoc(),rig=C.mkPath([],{fill:null,stroke:null},{x:350,y:150});rig.id='rig';rig.skel={version:2,mode:'edit',nodes:[{id:'root',parent:null,x:0,y:0,rx:0,ry:0},{id:'elbow',parent:'root',x:70,y:0,rx:70,ry:0},{id:'hand',parent:'elbow',x:140,y:0,rx:140,ry:0}]};C.skeletonBuild(rig);d.layers[0].kfs[0].objs=[rig];M.loadDoc(d);M.S.view={z:1,px:0,py:0};M.S.autoFit=false;M.refreshAll();});
  await chooseTool('bone');await stroke([350,150],[350,150],0);await p.waitForSelector('#boneMenu',{state:'visible'});await p.locator('#bonePin').tap();assert(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs[0].skel.nodes[0].pin));
  // Ctrl+Shift latches are passed into the shared Node drag implementation.
  await p.evaluate(()=>{const {C}=M,d=C.mkDoc(),o=C.mkPath([C.rectContour(100,80)],{fill:'#55cc99'},{x:300,y:180});d.name='Phone';d.layers[0].kfs[0].objs=[o];M.loadDoc(d);M.S.sel=[{lid:d.layers[0].id,id:o.id}];M.S.view={z:1,px:20,py:20};M.S.autoFit=false;M.refreshAll();});
  await revealTool('#mobileModControl');await p.locator('#mobileModControl').tap();await revealTool('#mobileModShift');await p.locator('#mobileModShift').tap();await chooseTool('node');await stroke([270,160],[300,178]);assert(await p.evaluate(()=>{const n=M.S.doc.layers[0].kfs[0].objs[0].contours[0].nodes[0];return n.x===-20&&n.y===-40;}));
  for(const key of ['Control','Shift']){await revealTool('#mobileMod'+key);await p.locator('#mobileMod'+key).tap();}await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();
  await p.setViewportSize({width:600,height:390});await p.waitForTimeout(100);
  // Hold a thick frame cell: show the original operations without needing right-click.
  await p.locator('#mobileTimelineToggle').tap();const cell=await p.locator('#tlCells').boundingBox();await p.evaluate(()=>M.setFrame(3));await touch('touchStart',[[cell.x+20,cell.y+22,1]]);await p.waitForTimeout(650);await touch('touchEnd',[]);assert(await p.getByRole('menuitem',{name:'Copy Frames',exact:true}).isVisible());assert(await p.getByRole('menuitem',{name:'Paste Frames',exact:true}).isVisible());await p.getByRole('menuitem',{name:'Light as onion skin'}).tap({timeout:3000});
  assert(await p.evaluate(()=>M.S.frame===3 && M.S.onion.on && M.S.doc.onionFrames.includes(Math.floor(20/M.CW))));
  await touch('touchStart',[[cell.x+20,cell.y+22,1]]);await p.waitForTimeout(650);await touch('touchEnd',[]);
  await p.getByRole('menuitem',{name:'Remove onion skin references'}).tap({timeout:3000});
  assert(await p.evaluate(()=>M.S.frame===3 && !M.S.doc.onionFrames.length));
  const frameBox=await p.locator('#tlScroll').boundingBox(),barBox=await p.locator('.tl-bar').boundingBox();
  await stroke([frameBox.x+frameBox.width-70,cell.y+22],[frameBox.x+160,cell.y+22],30);await p.waitForTimeout(900);
  assert(await p.locator('#tlScroll').evaluate(e=>e.scrollLeft)>0);assert.equal(await p.locator('.tl-bar').evaluate(e=>e.scrollLeft),0);assert(await p.locator('#mobilePanel-timeline').isVisible());
  const beforeScroll=await p.locator('#tlScroll').evaluate(e=>e.scrollLeft);
  await stroke([barBox.x+barBox.width-70,barBox.y+65],[barBox.x+25,barBox.y+65],30);await p.waitForTimeout(900);
  assert(await p.locator('.tl-bar').evaluate(e=>e.scrollLeft)>0);assert.equal(await p.locator('#tlScroll').evaluate(e=>e.scrollLeft),beforeScroll);
  await p.getByRole('button',{name:'Scroll Timeline to start',exact:true}).tap();const cells=await p.locator('#tlCells').boundingBox();await stroke([cells.x+140,cells.y+22],[cells.x+140,cells.y+22],0);assert.equal(await p.evaluate(()=>M.S.frame),3);
  await p.getByRole('button',{name:'Close Timeline panel',exact:true}).tap();
  console.log('PASS Bone tap opens radial HUD and Pin works; Ctrl+Shift constrains an actual Node drag; long press on a thick frame opens Copy/Paste/Key actions');
  // Portrait save/reopen and gallery-style image import use the shared format.
  await p.setViewportSize({width:390,height:844});await p.waitForTimeout(100);assert(await p.locator('#bUndo').isVisible());assert(await p.locator('#projectToggle').isVisible());assert.equal(await p.locator('#stage').evaluate(e=>Math.round(e.getBoundingClientRect().width)),390);
  await p.locator('#imgIn').setInputFiles({name:'gallery.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64')});await p.waitForFunction(()=>Object.keys(M.S.doc.images).length===1);
  const download=p.waitForEvent('download');await p.locator('#mFile').tap();await p.getByRole('menuitem',{name:'Save project',exact:true}).tap();await p.locator('#saveProjectName').fill('Phone named');await p.locator('#mFoot .primary').tap();const d=await download,saved=JSON.parse(fs.readFileSync(await d.path(),'utf8'));assert.equal(d.suggestedFilename(),'Phone-named.oskyn.json');assert.equal(saved.doc.name,'Phone named');assert.equal(saved.app,'oskyn');assert.equal(saved.appVersion,'1.0.5');assert.equal(Object.keys(saved.doc.images).length,1);
  await p.locator('#fileIn').setInputFiles({name:'Phone test.oskyn.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(saved))});await p.waitForFunction(()=>M.S.projects.items.length===2);assert.equal(await p.evaluate(()=>M.S.projects.items.find(p=>p.id===M.S.projects.active).name),'Phone test');
  await p.locator('#projectToggle').tap();assert(await p.locator('#projectButtons').isVisible());const first=await p.evaluate(()=>M.S.projects.items[0].id);await p.locator('[data-project="'+first+'"]').tap();assert.equal(await p.locator('#projectButtons').isVisible(),false);
  // Real double taps finish parametric shapes instead of relying on browser dblclick synthesis.
  await p.setViewportSize({width:844,height:390});await p.waitForTimeout(100);
  await p.evaluate(()=>{M.loadDoc(M.C.mkDoc());M.S.view={z:1,px:0,py:0};M.S.autoFit=false;});
  await chooseTool('star');await stroke([240,140],[360,240]);
  const hud=p.locator('#starCountHUD');
  await hud.waitFor({state:'visible',timeout:2000});
  assert(await hud.locator('div').isHidden());
  await p.locator('#mobilePreview').tap();assert(await p.locator('#prev').isVisible());
  assert(await hud.isHidden());
  await p.locator('#prevClose').tap();await hud.waitFor({state:'visible',timeout:2000});
  const firstHud=await hud.boundingBox();assert(firstHud.x>360);
  await p.evaluate(()=>{M.S.view.z=1.2;M.refreshAll();});await p.waitForTimeout(100);
  assert((await hud.boundingBox()).x>firstHud.x);
  await p.evaluate(()=>{M.S.view.z=1;M.S.view.px=400;M.refreshAll();});await p.waitForTimeout(100);
  const otherHud=await hud.boundingBox();assert(otherHud.x+otherHud.width<640);
  await p.evaluate(()=>{M.S.view.px=0;M.refreshAll();});await p.waitForTimeout(80);
  console.log('PASS ray count follows the outer ring and switches sides');
  await stroke([300,150],[300,150],0);await p.waitForTimeout(70);await stroke([300,150],[300,150],0);
  assert.equal(await p.evaluate(()=>M.S.tool),'node');assert.equal(await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.length),1);assert(await p.evaluate(()=>!M.S.doc.layers[0].kfs[0].objs[0].star));
  await chooseTool('ellipse');await stroke([440,140],[560,240]);await stroke([480,190],[480,190],0);await p.waitForTimeout(70);await stroke([480,190],[480,190],0);
  assert.equal(await p.evaluate(()=>M.S.tool),'select');assert(await p.evaluate(()=>{const o=M.S.doc.layers[0].kfs[0].objs.at(-1);return !o.arc&&!!o.ellipseFrame;}));
  console.log('PASS actual touch double taps finish Star and Pac-Man editing without creating extra objects');
  // The full desktop commands remain reachable through a scrollable More toolbar.
  await p.locator('#mobileMore').tap();assert(await p.locator('#mobileCommands').isVisible());
  async function command(id){await p.locator('#'+id).evaluate(e=>e.scrollIntoView({block:'nearest',inline:'nearest'}));await p.locator('#'+id).tap();}
  await command('mPath');assert(await p.getByRole('menuitem',{name:'Union (experimental)',exact:true}).isVisible());await p.keyboard.press('Escape');
  await command('bGrid');assert.equal(await p.locator('#bGrid').getAttribute('aria-pressed'),'true');await command('bGridSnap');assert.equal(await p.locator('#bGridSnap').getAttribute('aria-pressed'),'true');
  const themed=await p.locator('html').getAttribute('data-theme');await command('bTheme');assert.notEqual(await p.locator('html').getAttribute('data-theme'),themed);
  await command('kThemePalette');assert(await p.locator('#kThemeMenu').isVisible());await p.locator('[data-k-theme="ocean"]').tap();assert.equal(await p.locator('html').getAttribute('data-theme'),'ocean');
  await p.locator('#mobileMore').tap();
  // The visible end grip owns its drag; adjacent frame cells still scroll natively.
  await p.evaluate(()=>{const d=M.C.mkDoc();d.frames=12;d.layers[0].kfs[0].objs=[M.C.mkPath([M.C.rectContour(80,60)],{fill:'#7755ff'})];M.loadDoc(d);M.refreshAll();});await p.locator('#mobileTimelineToggle').tap();
  await p.locator('#mobileTailGrip').evaluate(e=>e.scrollIntoView({block:'nearest',inline:'end'}));const grip=await center('#mobileTailGrip');await stroke(grip,[grip[0]-220,grip[1]],100);
  assert(await p.evaluate(()=>M.S.doc.frames<12&&M.S.doc.frames>=1));assert.equal(await p.evaluate(()=>M.H.stack.length),1);await p.locator('#bUndo').tap();assert.equal(await p.evaluate(()=>M.S.doc.frames),12);
  await p.getByRole('button',{name:'Close Timeline panel',exact:true}).tap();
  console.log('PASS More exposes Path/Grid/Snap/themes and the touch end grip shortens the timeline with one Undo');
  await p.evaluate(()=>{
    const d=M.C.mkDoc(),l=d.layers[0],o=M.C.mkPath([M.C.rectContour(100,60,0)],{fill:'#7755ff'},{x:360,y:180});
    l.kfs[0].objs=[o];M.loadDoc(d);M.setTool('select');M.S.view={z:1,px:0,py:0};M.S.autoFit=false;M.refreshAll();
  });
  await p.touchscreen.tap(360,180);
  const angle=()=>p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs[0].t.r);
  for(const sign of [-1,1]){
    await stroke([360,180+sign*70],[360-sign*70,180],100);
    assert(Math.abs(await angle()-90)<.01,'quarter turn from either handle');
    await p.locator('#bUndo').tap();assert.equal(await angle(),0);
    await p.touchscreen.tap(360,180);await p.waitForTimeout(100);
  }
  async function toggleScaleMods(){
    for(const key of ['Shift','Control']){
      await revealTool('#mobileMod'+key);await p.locator('#mobileMod'+key).tap();
    }
    await p.getByRole('button',{name:'Close Tools panel',exact:true}).tap();
  }
  await toggleScaleMods();
  assert.equal(await p.evaluate(()=>M.selectionControlsHidden()),false);
  await stroke([410,210],[460,222]);
  const scaled=await p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs[0].t);
  assert.deepEqual([scaled.x,scaled.y,scaled.sx,scaled.sy],[360,180,2,2]);
  await p.locator('#bUndo').tap();
  await stroke([360,110],[430,186]);
  assert.equal(await angle(),90);
  await p.locator('#bUndo').tap();
  await toggleScaleMods();
  console.log('PASS Shift + Control proportional pivot resize and snapped rotation');
  console.log('PASS Select rotation by touch from both handles and Undo');
  await p.evaluate(()=>{
    const d=M.C.mkDoc(),l=d.layers[0];l.kfs.push(M.C.mkKf(2,[]),M.C.mkKf(6,[]));M.loadDoc(d);
  });
  await p.locator('#mobileTimelineToggle').tap();
  const keyBox=await p.locator('#tlCells').boundingBox();
  await p.touchscreen.tap(keyBox.x+100,keyBox.y+22);
  const keyFrames=()=>p.evaluate(()=>M.S.doc.layers[0].kfs.map(k=>k.f));
  const arrows=p.locator('#mobileKeyArrows');
  await arrows.waitFor({state:'visible',timeout:2000});
  await arrows.locator('button').first().tap();assert.deepEqual(await keyFrames(),[0,1,6]);
  const right=await center('#mobileKeyArrows button:last-child');
  await touch('touchStart',[[...right,1]]);await p.waitForTimeout(1000);await touch('touchEnd',[]);
  assert.deepEqual(await keyFrames(),[0,5,6]);
  await p.locator('#bUndo').tap();assert.deepEqual(await keyFrames(),[0,1,6]);
  await p.getByRole('button',{name:'Close Timeline panel',exact:true}).tap();
  console.log('PASS key arrows step, hold, collision protection and single undo');
  await p.setViewportSize({width:375,height:545});await p.waitForTimeout(100);
  await p.evaluate(()=>{
    const d=M.C.mkDoc(),l=d.layers[0],o=M.C.mkPath([M.C.rectContour(60,40,0)],{fill:'#7755ff'},{x:140,y:100});
    l.kfs=[M.C.mkKf(0,[]),M.C.mkKf(4,[o]),M.C.mkKf(9,[])];
    M.loadDoc(d);M.setTool('select');M.setFrame(4);M.S.sel=[{lid:l.id,id:o.id}];M.refreshAll();
  });
  await p.locator('#mobileEdit').tap();
  await p.getByRole('menuitem',{name:/Attachment Point/}).tap({timeout:2500});
  assert(await p.locator('#attachStatic').isChecked({timeout:2000}));
  await p.locator('#mFoot .primary').tap({timeout:2000});
  assert.deepEqual(await p.evaluate(()=>M.S.doc.layers[0].kfs.map(k=>k.objs.map(o=>o.t.x))),[[140],[140],[140]]);
  await p.locator('#bUndo').tap();
  assert.deepEqual(await p.evaluate(()=>M.S.doc.layers[0].kfs.map(k=>k.objs.length)),[0,1,0]);
  console.log('PASS mobile Static from a middle key without target nodes, one Undo');
  // Resizing, focus, pan and project switches must not move toolbar handles outside the viewport.
  for(const [width,height] of [[390,844],[844,390],[320,568],[390,844]]){
    await p.setViewportSize({width,height});await p.waitForTimeout(90);
    for(const id of ['mobileTop','mobileToolsToggle','mobilePropsToggle','mobileTimelineToggle','mobileQuick']){
      const r=await p.locator('#'+id).boundingBox();assert(r.x>=0&&r.y>=0&&r.x+r.width<=width+1&&r.y+r.height<=height+1,id+' stays on screen');
    }
    await p.locator('#mobilePropsToggle').tap();assert(await p.locator('#mobilePanel-props').isVisible());await p.getByRole('button',{name:'Close Properties panel',exact:true}).tap();
  }
  await p.locator('#mFile').tap();await p.getByRole('menuitem',{name:'Save project',exact:true}).tap();await p.locator('#saveProjectName').fill('Cancel this name');await p.getByRole('button',{name:'Cancel',exact:true}).tap();assert.notEqual(await p.evaluate(()=>M.S.doc.name),'Cancel this name');
  console.log('PASS portrait/landscape and narrow-screen toolbar reachability, repeated sheet use and cancelled save leaves project name unchanged');
  const closing=await p.evaluate(()=>M.S.projects.active),projectCount=await p.evaluate(()=>M.S.projects.items.length);
  await p.locator('#projectToggle').tap();await p.locator('[data-project="'+closing+'"]').locator('..').locator('.project-close').tap();await p.locator('#mFoot .primary').tap();await p.waitForSelector('#saveProjectName');
  await p.getByRole('button',{name:'Cancel',exact:true}).tap();assert.equal(await p.evaluate(()=>M.S.projects.items.length),projectCount);
  await p.locator('#projectToggle').tap();await p.locator('[data-project="'+closing+'"]').locator('..').locator('.project-close').tap();await p.locator('#mFoot .primary').tap();await p.locator('#saveProjectName').fill('Closed saved project');const closeDownload=p.waitForEvent('download');await p.locator('#mFoot .primary').tap();await closeDownload;await p.waitForFunction(id=>!M.S.projects.items.some(p=>p.id===id),closing);
  console.log('PASS Save-before-close keeps the naming dialog open; cancellation preserves the project and successful save closes it');
  assert.deepEqual(errors,[]);console.log('PASS portrait layout, image file import, native project download and reopen, multi-project switch auto-closes drawer; browser clean');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
