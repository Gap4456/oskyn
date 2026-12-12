const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),at=html.lastIndexOf('})();\n</script>');
 html=html.slice(0,at)+'window.T={S,C,H,finishShape,refreshAll,undo,redo};\n'+html.slice(at);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1400,height:950}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('https://gradient.test/',r=>r.fulfill({contentType:'text/html',body:html}));await page.goto('https://gradient.test/');
 await page.evaluate(()=>{
  const {S,C}=T;
  T.finishShape({type:'rect',start:{x:20,y:20},cur:{x:220,y:140}});
  const l=S.doc.layers[0],src=l.kfs[0].objs[0];
  src.grad={type:'radial',stops:[{o:0,c:'#123456',a:.2},{o:.37,c:'#abcdef',a:.8},{o:1,c:'#ff0000',a:1}],m:[.06,.02,-.01,.04,50,-10]};src.fill='#123456';src.fa=.65;
  const b=C.clone(src);b.id=C.uid();b.grad=null;b.fill='#ff7777';b.contours.forEach(c=>c.nodes.forEach(v=>{v.x*=.5;v.y*=2;}));b.t={...src.t,x:300,y:150,r:25};l.kfs[0].objs.push(b);
  const c=C.clone(b);c.id=C.uid();c.t.x=500;l.kfs[0].objs.push(c);
  const locked=C.clone(l);locked.id=C.uid();locked.locked=true;locked.kfs[0].objs=[C.clone(b)];locked.kfs[0].objs[0].id=C.uid();S.doc.layers.push(locked);
  S.sel=[{lid:l.id,id:src.id}];T.refreshAll();
 });
 assert.equal(await page.locator('#gCopy').isEnabled(),true);assert.equal(await page.locator('#gPaste').isDisabled(),true);
 const copied=await page.evaluate(()=>JSON.stringify(T.S.doc));await page.click('#gCopy');assert.equal(await page.evaluate(()=>JSON.stringify(T.S.doc)),copied);
 await page.evaluate(()=>{const l=T.S.doc.layers[0],k=T.S.doc.layers[1];T.S.sel=l.kfs[0].objs.slice(1).map(o=>({lid:l.id,id:o.id})).concat({lid:k.id,id:k.kfs[0].objs[0].id});T.refreshAll();window.before=JSON.stringify(T.S.doc);window.h=T.H.stack.length;});
 assert.equal(await page.locator('#gPaste').isEnabled(),true);await page.click('#gPaste');
 const result=await page.evaluate(()=>{const [a,b,c]=T.S.doc.layers[0].kfs[0].objs;return{m:b.grad.m,stops:b.grad.stops,src:a.grad.stops,fa:b.fa,locked:T.S.doc.layers[1].kfs[0].objs[0].grad,count:T.H.stack.length-h,independent:b.grad!==c.grad&&b.grad.stops!==a.grad.stops,shape:JSON.stringify(b.contours)===JSON.stringify(JSON.parse(before).layers[0].kfs[0].objs[1].contours),transform:b.t};});
 assert.deepEqual(result.m,[.03,.04,-.005,.08,25,-20]);assert.deepEqual(result.stops,result.src);assert.equal(result.fa,.65);assert.equal(result.locked,null);assert.equal(result.count,1);assert.equal(result.independent,true);assert.equal(result.shape,true);assert.equal(result.transform.r,25);
 await page.evaluate(()=>T.undo());assert.deepEqual(await page.evaluate(()=>T.S.doc),await page.evaluate(()=>JSON.parse(before)));await page.evaluate(()=>T.redo());assert.equal(await page.evaluate(()=>T.S.doc.layers[0].kfs[0].objs[1].grad.type),'radial');
 assert.deepEqual(errors,[]);console.log('PASS gradient clipboard: copy is view-only; proportional placement, stops/alpha, transformed multi-selection, locked exclusion, independent copies, unchanged geometry and atomic Undo/Redo');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
