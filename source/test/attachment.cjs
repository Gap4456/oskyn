const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8');
 const i=html.lastIndexOf('})();\n</script>');
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:1450,height:910}});
 p.setDefaultTimeout(3000);const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.setContent(html.slice(0,i)+'window.T={S,C,w2s,copySel,undo,redo,refreshAll,setFrame,curLayer};'+html.slice(i));
 const node=await p.evaluate(()=>{
  const {C,S,curLayer,w2s}=T,l=curLayer();
  const bird=C.mkPath([C.rectContour(60,40,0)],{fill:'#339900'},{x:200,y:180});
  const hat=C.mkPath([C.rectContour(20,20,0)],{fill:'#444499'},{x:190,y:130});hat.pivot=[5,10];
  const next=C.clone(bird);next.t.x+=100;next.contours[0].nodes[0].y+=10;
  const last=C.clone(next);last.t.x+=100;
  l.kfs=[{...C.mkKf(0,[bird,hat]),tween:'shape'},{...C.mkKf(5,[next]),tween:'motion'},C.mkKf(10,[last])];
  S.sel=[{lid:l.id,id:hat.id}];T.refreshAll();
  const n=bird.contours[0].nodes[0];return w2s(n.x+200,n.y+180);
 });
 const keys=()=>p.evaluate(()=>T.curLayer().kfs.map(k=>[k.f,k.tween,k.objs.length,k.objs[1]?.t.x,k.objs[1]?.t.y]));
 const before=await keys();
 const attach=async()=>{
  await p.click('#attachPoint');await p.click('#stage',{position:{x:node[0],y:node[1]}});
  await p.waitForSelector('#attachCount');console.log(await p.innerText('#attachCount'));
 };
 await attach();await p.click('#mFoot .primary');
 const baked=await keys();
 assert.deepEqual(baked,[[0,'shape',2,190,130],[5,'motion',2,290,140],[10,'none',2,390,140]]);
 await p.evaluate(()=>T.undo());assert.deepEqual(await keys(),before);
 await p.evaluate(()=>T.redo());
 const click=(f,...modifiers)=>p.click('#tlCells',{position:{x:f*16+8,y:12},modifiers});
 await click(5,'Control');assert.equal(await p.evaluate(()=>T.S.sel.length),2);
 await p.evaluate(()=>{T.S.sel=T.S.sel.slice(1);T.refreshAll()});
 await p.keyboard.press('ArrowRight');assert.equal((await keys())[1][3],291);assert.equal((await keys())[2][3],390);
 await p.evaluate(()=>T.copySel());await click(0);await click(10,'Shift');await p.keyboard.press('Control+Shift+v');
 assert.deepEqual((await keys()).map(k=>k[2]),[3,3,3]);
 assert.equal(await p.evaluate(()=>new Set(T.curLayer().kfs.map(k=>k.objs[2].id)).size),1);
 await p.evaluate(()=>T.undo());assert.equal((await keys())[1][2],2);
 await p.evaluate(()=>{T.setFrame(0);T.S.sel=[{lid:T.curLayer().id,id:T.curLayer().kfs[0].objs[1].id}];T.refreshAll()});
 const previous=await keys();
 await attach();await p.uncheck('#attachOffset');await p.fill('#attachTo','6');await p.click('#mFoot .primary');
 const snapped=await keys();
 assert.deepEqual(snapped[2],previous[2]);
 assert.deepEqual(await p.evaluate(()=>T.curLayer().kfs.slice(0,2).map(k=>{
   const [bird,hat]=k.objs,n=bird.contours[0].nodes[0];
   return [hat.t.x+5-bird.t.x-n.x,hat.t.y+10-bird.t.y-n.y];
 })),[[0,0],[0,0]]);
 await p.evaluate(()=>T.undo());assert.deepEqual(await keys(),previous);
 assert.deepEqual(errors,[]);console.log('PASS attachment, pose correction, range paste, selection and undo');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
