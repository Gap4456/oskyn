const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8');
 const i=html.lastIndexOf('})();\n</script>');
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:1450,height:910}});
 p.setDefaultTimeout(3000);const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.setContent(html.slice(0,i)+'window.T={outputDocument,editorHide,S,C,w2s,copySel,undo,redo,refreshAll,setFrame,curLayer};'+html.slice(i));
 const node=await p.evaluate(()=>{
   const {C,S,w2s}=T,d=S.doc,l=d.layers[0],top=C.mkLayer('Candle');
   const star=C.mkPath([C.rectContour(20,40)],{},{x:320,y:100});
   star.pivot=[0,80];
   const candle={id:'candle',kind:'clip',sym:'Flame',mode:'loop',first:0,pv:[0,0],op:1,t:{...C.newT(),x:310,y:50}};
   d.lib.Flame={frames:7,layers:[C.mkLayer('Fire')]};
   d.frames=112;
   l.kfs=[C.mkKf(0,[star]),C.mkKf(111,[C.clone(star)])];
   Object.assign(l.kfs[0],{tween:'motion',rot:{dir:'cw',turns:1}});
   top.kfs[0].objs=[candle];d.layers.push(top);S.layerId=top.id;
   S.sel=[{lid:top.id,id:candle.id}];T.refreshAll();
   return w2s(310,80);
 });
 await p.click('#attachPoint');await p.click('#mFoot .primary');await p.click('#stage',{position:{x:node[0],y:node[1]}});
 assert(await p.isChecked('#attachFollow'));await p.click('#mFoot .primary');
 const ok=await p.evaluate(()=>{
   const {C,S}=T;
   for(let f=0;f<112;f++){
     const candle=C.evalDoc(S.doc,f)[1].objs[0],angle=2*Math.PI*f/111;
     if(candle._f!==f%7||candle.t.r!==0||Math.abs(candle.t.x-(320-10*Math.cos(angle)+100*Math.sin(angle)))>.001||Math.abs(candle.t.y-(150-10*Math.sin(angle)-100*Math.cos(angle)))>.001)return [f,candle.t,candle._f];
   }
   return S.doc.layers[1].kfs.length===1;
 });
 assert.equal(ok,true,JSON.stringify(ok));
 await p.evaluate(()=>{
   const {S,C}=T,l=S.doc.layers[0];
   S.sel=[{lid:l.id,id:l.kfs[0].objs[0].id}];T.editorHide();
 });
 const guide=await p.evaluate(()=>{
   const entries=T.C.evalDoc(T.outputDocument(T.S.doc),28);
   return [entries[0].objs.length,entries[1].objs[0].t.x];
 });
 assert.equal(guide[0],0);assert(guide[1]>410);
 await p.evaluate(()=>{const l=T.curLayer();T.S.sel=[{lid:l.id,id:'candle'}];T.refreshAll()});
 await p.click('#attachPoint');await p.getByText('Detach from node').click();
 assert(await p.evaluate(()=>!T.curLayer().kfs[0].objs[0].followNode));
 await p.evaluate(()=>T.undo());assert(await p.evaluate(()=>!!T.curLayer().kfs[0].objs[0].followNode));
 assert.deepEqual(errors,[]);console.log('PASS 112 frames, full turn, upright symbol, internal clock, detach and Undo');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
