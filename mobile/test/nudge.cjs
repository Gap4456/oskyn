const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={GRID,getPivot,multiTransformState,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{
   const {C,S,GRID}=M;
   const doc=C.mkDoc(),l=doc.layers[0];
   l.kfs[0].objs=[100,300].map(x=>C.mkPath([C.rectContour(60,40)],{}, {x,y:100,r:90,sx:2,sy:.5}));
   M.loadDoc(doc);M.setTool('node');
   const [a,b]=S.doc.layers[0].kfs[0].objs;
   S.sel=[{lid:l.id,id:a.id}];S.nodeSel={ci:0,ni:0};S.kNodeSelection=['0:0','0:1'];
   S.view.z=.25;GRID.visible=true;GRID.snap=true;document.activeElement.blur();
 });
 const points=()=>p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.flatMap(o=>o.contours[0].nodes.map(n=>M.C.mapply(M.C.matOf(o.t),n.x,n.y))));
 async function move(key,indices,dx,dy){
   const before=await points();await p.keyboard.press(key);const after=await points();
   before.forEach(([x,y],i)=>{
     const [a,b]=after[i],on=indices.includes(i);
     assert(Math.hypot(a-x-(on?dx:0),b-y-(on?dy:0))<1e-6,key+' '+i+' '+[a-x,b-y]);
   });
 }
 await move('ArrowRight',[0,1],1,0);
 await move('Shift+ArrowUp',[0,1],0,-10);
 await move('Control+ArrowLeft',[0,1],-.1,0);
 await p.evaluate(()=>{M.S.kNodeSelection=['0:0']});
 await move('Control+ArrowDown',[0],0,.1);
 await p.evaluate(()=>{
   const {S}=M,l=S.doc.layers[0];
   S.sel=l.kfs[0].objs.map(o=>({lid:l.id,id:o.id}));
   S.multiNodeRefs=S.sel.map(r=>({...r,ci:0,ni:1}));
 });
 await move('Control+ArrowRight',[1,5],.1,0);
 await move('Shift+ArrowDown',[1,5],0,10);
 await p.evaluate(()=>{M.setTool('select');M.S.sel=M.S.sel.slice(0,1)});
 await move('ArrowLeft',[0,1,2,3],-1,0);
 await move('Shift+ArrowRight',[0,1,2,3],10,0);
 await move('Control+ArrowUp',[0,1,2,3],0,-.1);
 const pivot=()=>p.evaluate(()=>{const o=M.singleSel().o;return M.C.mapply(M.C.matOf(o.t),...M.getPivot(o))});
 const origin=await pivot();
 await p.evaluate(()=>{
   const arc=CanvasRenderingContext2D.prototype.arc;
   window.guides=[];
   CanvasRenderingContext2D.prototype.arc=function(x,y,r,...args){
     if(M.S.pivotGuide && r===6)window.guides.push([x,y]);
     return arc.call(this,x,y,r,...args);
   };
 });
 for(const key of ['Control','Alt','Shift'])await p.keyboard.down(key);
 await p.keyboard.press('ArrowRight');
 await p.waitForFunction(()=>{
   const o=M.singleSel().o, [x,y]=M.w2s(...M.C.mapply(M.C.matOf(o.t),...M.getPivot(o)));
   return window.guides.some(([a,b])=>Math.hypot(a-x,b-y)<.001);
 },null,{timeout:2000});
 for(const key of ['Shift','Alt','Control'])await p.keyboard.up(key);
 assert.equal(await p.evaluate(()=>M.S.pivotGuide),false);
 await move('Control+Alt+Shift+ArrowUp',[],0,0);
 const center=await pivot();
 assert(Math.hypot(center[0]-origin[0]-1,center[1]-origin[1]+1)<1e-6);
 for(const [key,degrees] of [['Alt+ArrowUp',22.5],['Shift+Alt+ArrowLeft',-45],['Control+Alt+ArrowDown',-11.25],['Alt+ArrowRight',22.5]]){
   const angle=()=>p.evaluate(()=>M.singleSel().o.t.r),before=await angle();
   await p.keyboard.press(key);assert.equal(await angle(),before+degrees);
   const pos=await pivot();assert(Math.hypot(pos[0]-center[0],pos[1]-center[1])<1e-6);
 }
 await p.evaluate(()=>{M.setTool('node');M.S.kNodeSelection=['0:0','0:1']});
 const before=await points();
 await p.keyboard.press('Shift+Alt+ArrowRight');
 const after=await points();
 after.forEach(([x,y],i)=>{
   const [u,v]=before[i],a=i<2?Math.PI/4:0,dx=u-center[0],dy=v-center[1];
   assert(Math.hypot(x-center[0]-dx*Math.cos(a)+dy*Math.sin(a),y-center[1]-dx*Math.sin(a)-dy*Math.cos(a))<1e-6);
 });
 await p.evaluate(()=>{M.setTool('select');const l=M.S.doc.layers[0];M.S.sel=l.kfs[0].objs.map(o=>({lid:l.id,id:o.id}))});
 const shared=()=>p.evaluate(()=>M.multiTransformState().pivot);
 const mid=await shared();
 await move('Control+Alt+Shift+ArrowDown',[],0,0);
 await p.keyboard.press('Alt+ArrowRight');
 assert.deepEqual(await shared(),[mid[0],mid[1]+1]);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS nudge',mobile);
 }
 }finally{await browser.close();}
})();
