const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8');
 const i=html.lastIndexOf('})();\n</script>');
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
 const p=await b.newPage({viewport:{width:1450,height:910}});
 p.setDefaultTimeout(3000);const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 await p.setContent(html.slice(0,i)+'window.T={S,C,w2s,copySel,undo,redo,refreshAll,setFrame,curLayer};'+html.slice(i));
 for(const same of [true,false]){
  const xy=await p.evaluate(same=>{
   const {S,C,w2s}=T,l=C.mkLayer('Wax'),r=C.mkLayer('Rig'),top=same?l:C.mkLayer('Flame');
   const rig=C.mkPath([],{},{x:300,y:180});
   rig.skel={version:2,mode:'edit',nodes:[70,0,-70].map((y,i)=>({id:'j'+i,parent:i?'j'+(i-1):null,x:0,y,rx:0,ry:y}))};
   C.skeletonBuild(rig);
   const wax=C.mkPath([C.rectContour(40,160,0)],{fill:'#ffff00'},{x:300,y:180});
   wax.skin=C.softBind(wax,rig);wax.skin.adaptive=true;
   const fire=C.mkPath([C.rectContour(10,20,0)],{fill:'#ffaa00'},{x:320,y:90});
   const bent=C.clone(rig);Object.assign(bent.skel.nodes[2],{x:42,y:-56});C.skeletonBuild(bent);
   r.kfs=[C.mkKf(0,[rig]),C.mkKf(10,[bent])];r.kfs[0].tween='motion';
   l.kfs[0].objs=[wax];top.kfs[0].objs.push(fire);
   S.doc.layers=same?[r,l]:[r,l,top];S.layerId=top.id;S.sel=[{lid:top.id,id:fire.id}];T.refreshAll();
   return w2s(320,100);
  },same);
  await p.click('#attachPoint');await p.click('#mFoot .primary');await p.click('#stage',{position:{x:xy[0],y:xy[1]}});
  assert.match(await p.innerText('#attachTarget'),/Wax · Soft Body/);
  await p.check('#attachFollow');await p.click('#mFoot .primary');
  const results=await p.evaluate(()=>[0,5,10].map(f=>{
    const {S,C}=T,entries=C.evalDoc(S.doc,f),wax=entries[1].objs[0],fire=entries.at(-1).objs.at(-1);
    const pt=C.attachmentContours(wax)[0].nodes[1];
    return [fire.t.x,fire.t.y,pt.x+300,pt.y+170];
  }));
  assert(results[2][0]>340,JSON.stringify(results));
  for(const [x,y,a,b] of results)assert(Math.hypot(x-a,y-b)<.01,JSON.stringify(results));
 }
 assert.deepEqual(errors,[]);console.log('PASS plain path follows adaptive Soft Body within and across layers');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
