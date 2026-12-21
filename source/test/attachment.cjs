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
 await p.click('#attachPoint');
 await p.check('#attachStatic');await p.click('#mFoot .primary');
 assert.deepEqual(await keys(),[[0,'shape',2,190,130],[5,'motion',2,190,130],[10,'none',2,190,130]]);
 await p.evaluate(()=>T.undo());
 const before=await keys();
 const attach=async()=>{
  await p.click('#attachPoint');await p.click('#mFoot .primary');await p.click('#stage',{position:{x:node[0],y:node[1]}});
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
 // A separately drawn wing precedes a pasted bird in the middle pose.
 await p.evaluate(()=>{
   const {C,S}=T,l=T.curLayer(),[a,b,c]=l.kfs;
   const hat=a.objs[1];
   for(const k of [b,c])k.objs=k.objs.filter(o=>o.id!==hat.id);
   for(const k of l.kfs)k.objs[0].contours[0].nodes.forEach((n,i)=>n.mid='bird'+i);
   b.objs[0].id='pasted';
   b.objs[0].contours[0].nodes.unshift({x:0,y:0,ix:0,iy:0,ox:0,oy:0,mid:'new'});
   b.objs.unshift(C.mkPath([C.rectContour(12,10,0)],{fill:'#111111'},{x:40,y:40}));
   S.sel=[{lid:l.id,id:hat.id}];T.refreshAll();
 });
 await attach();await p.click('#mFoot .primary');
 assert.deepEqual(await p.evaluate(()=>T.curLayer().kfs.map(k=>{
   const hat=k.objs.at(-1);return [k.objs.length,hat.t.x,hat.t.y];
 })),[[2,190,130],[3,290,140],[2,390,140]]);
 await p.evaluate(()=>{
   T.undo();
   const l=T.curLayer(),[a,b]=l.kfs;
   b.objs[1].contours[0].nodes.shift();
   b.objs[0].contours[0].nodes.pop();
   for(const k of l.kfs)for(const o of k.objs)for(const n of o.contours[0].nodes)delete n.mid;
   T.S.sel=[{lid:l.id,id:a.objs[1].id}];T.refreshAll();
 });
 await attach();await p.click('#mFoot .primary');
 assert.deepEqual(await p.evaluate(()=>T.curLayer().kfs.map(k=>k.objs.at(-1).t.x)),[190,290,390]);
 await p.evaluate(()=>{
   T.undo();
   const l=T.curLayer(),[a,b]=l.kfs;
   const ns=b.objs[1].contours[0].nodes;
   ns.reverse();
   ns.splice(1,0,{...ns[0],x:(ns[0].x+ns[1].x)/2,y:(ns[0].y+ns[1].y)/2});
   T.S.sel=[{lid:l.id,id:a.objs[1].id}];T.refreshAll();
 });
 await attach();
 assert.equal(await p.isChecked('#attachSmart'),true);
 await p.uncheck('#attachSmart');
 assert.match(await p.innerText('#attachCount'),/Skipped frames 6/);
 await p.check('#attachSmart');
 await p.click('#mFoot .primary');
 assert.deepEqual(await p.evaluate(()=>T.curLayer().kfs[1].objs.at(-1).t).then(t=>[t.x,t.y]),[290,140]);
 await p.evaluate(()=>{
   T.undo();
   const l=T.curLayer(),[a,b]=l.kfs;
   const twin=T.C.clone(b.objs[1]);twin.id='twin';b.objs.push(twin);
   T.S.sel=[{lid:l.id,id:a.objs[1].id}];T.refreshAll();
 });
 await attach();
 assert.match(await p.innerText('#attachCount'),/Skipped frames 6/);
 await p.click('#mFoot .primary');
 assert.equal(await p.evaluate(()=>T.curLayer().kfs[1].objs.length),3);
 await p.evaluate(()=>{
   T.undo();
   const l=T.curLayer(),[a,b]=l.kfs;
   T.S.doc.frames=337;T.S.fsel=null;
   l.kfs=[a,...Array.from({length:336},(_,i)=>{
     const bird=T.C.clone(b.objs[1]);bird.id='pose'+i;bird.t.x=201+i;
     return T.C.mkKf(i+1,[T.C.clone(b.objs[0]),bird]);
   })];
   T.S.sel=[{lid:l.id,id:a.objs[1].id}];T.refreshAll();
 });
 await p.click('#attachPoint');await p.click('#mFoot .primary');
 const elapsed=await p.evaluate(([x,y])=>{
   const stage=document.querySelector('#stage'),r=stage.getBoundingClientRect(),start=performance.now();
   stage.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+x,clientY:r.top+y,bubbles:true}));
   return performance.now()-start;
 },node);
 console.log('337 key dialog incl. tracking (ms)',elapsed);
 assert.match(await p.innerText('#attachCount'),/^337 keys/);
 assert.deepEqual(errors,[]);console.log('PASS attachment, pose correction, range paste, selection and undo');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
