const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 for(const mobile of [false,true]){
 const p=await browser.newPage({viewport:mobile?{width:375,height:545}:{width:1280,height:850},hasTouch:mobile,isMobile:mobile});
 const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});p.setDefaultTimeout(8000);
 const html=fs.readFileSync(__dirname+(mobile?'/../index.html':'/../../index.html'),'utf8'),i=html.lastIndexOf('\n})();');
 await p.route('https://star.test/',r=>r.fulfill({body:'<html></html>',contentType:'text/html'}));await p.goto('https://star.test/');
 await p.setContent(html.slice(0,i)+'\nwindow.M={openProps:typeof mobileOpenPanel==="function"?mobileOpenPanel:null,CW,RH,undo,redo,setFrame,frameAction,refreshAll,getPivot,multiTransformState,S,H,singleSel,setTool,w2s,loadDoc,C};'+html.slice(i));
 await p.locator('#mFoot .primary').click();
 await p.evaluate(()=>{
   const {S,C}=M,d=C.mkDoc(),l=d.layers[0];
   const nodes=[{x:0,y:0,ix:0,iy:0,ox:80,oy:-100},{x:350,y:0,ix:-100,iy:110,ox:0,oy:0}];
   const o=C.mkPath([{nodes,closed:false}],{fill:null,stroke:'#252452'},{x:60,y:120});
   l.kfs[0].objs=[o];M.loadDoc(d);M.setTool('select');
   S.layerId=l.id;S.sel=[{lid:l.id,id:o.id}];M.refreshAll();M.openProps?.('props');
 });
 await p.selectOption('#dash','cat');
 await p.locator('#trackNum_size').fill('26');
 await p.locator('#trackNum_size').blur();
 await p.check('#trackReverse');
 const settings=()=>p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs[0].track);
 assert.equal((await settings()).size,26);assert.equal((await settings()).reverse,true);
 await p.evaluate(()=>M.undo());assert.equal(!!(await settings()).reverse,false);
 await p.evaluate(()=>M.redo());
 const saved=await settings();
 await p.evaluate(()=>{
   const {S}=M,d=JSON.parse(JSON.stringify(S.doc)),l=d.layers[0];
   M.loadDoc(d);S.layerId=l.id;S.sel=[{lid:l.id,id:l.kfs[0].objs[0].id}];M.refreshAll();
 });
 assert.deepEqual(await settings(),saved);
 assert.equal(await p.inputValue('#dash'),'cat');
 const result=await p.evaluate(()=>{
   const {C,S}=M,l=S.doc.layers[0],o=l.kfs[0].objs[0];
   const cv=document.createElement('canvas');cv.width=480;cv.height=920;
   const ctx=cv.getContext('2d',{willReadFrequently:true});
   const counts=[];
   for(const [i,dash] of Object.keys(C.tracks).entries()){
     const a={...o,dash,track:{size:22,spacing:31,stride:13},t:{...o.t,y:48+i*91}};
     C.drawObj(ctx,a);
     const svg=C.objSVG(a);
     counts.push([(svg.match(/<path transform="matrix/g)||[]).length,ctx.getImageData(0,i*91,480,91).data.some(v=>v>0)]);
   }
   o.track.progress=0;
   const end=structuredClone(o);end.track.progress=100;l.kfs.push(C.mkKf(10,[end]));
   const progress=['motion','shape'].map(t=>{l.kfs[0].tween=t;return C.evalLayerObjs(l,5)[0].track.progress;});
   return {counts,progress,pic:cv.toDataURL(),start:C.objSVG(o).includes('<path transform="matrix')};
 });
 assert.ok(result.counts.every(([n,visible])=>n>8&&visible),JSON.stringify(result.counts));
 assert.deepEqual(result.progress,[50,50]);assert.equal(result.start,false);
 if(process.env.TRACK_PREVIEW)fs.writeFileSync(process.env.TRACK_PREVIEW,Buffer.from(result.pic.split(',')[1],'base64'));
 await p.selectOption('#dash','solid');assert.equal(await p.isVisible('#trackControls'),false);
 assert.deepEqual(errors,[]);await p.close();console.log('PASS tracks',mobile);
 }
 }finally{await browser.close();}
})();
