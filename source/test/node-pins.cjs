const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8'),i=html.lastIndexOf('})();\n</script>');
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:1450,height:910}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.setContent(html.slice(0,i)+'window.T={C,S,SK,loadDoc,setTool,skeletonBindStart,w2s,undo,redo,copySel};'+html.slice(i));
  await p.evaluate(()=>{
   const {C,S}=T,d=C.mkDoc(),rig=C.mkPath([],{},{x:240,y:80});
   rig.id='rig';rig.skel={version:2,mode:'edit',nodes:[[0,0],[0,80],[0,160]].map(([x,y],i)=>({id:'j'+i,parent:i?'j'+(i-1):null,x,y,rx:x,ry:y}))};
   C.skeletonBuild(rig);
   const leg=C.mkPath([{closed:false,nodes:[C.node(0,0),C.node(5,80),C.node(90,160)]}],{fill:null,stroke:'#111',sw:5},{x:240,y:80});
   d.layers[0].kfs[0].objs=[leg,rig];T.loadDoc(d);T.setTool('bone');
   window.read=()=>C.evalLayerObjs(S.doc.layers[0],0)[0].contours[0].nodes.map(n=>n.x);
  });
  async function pick(j,x,y,shift=false){
   const [sx,sy]=await p.evaluate(([j,x,y])=>{
    T.skeletonBindStart({lid:T.S.doc.layers[0].id,id:'rig',joint:'j'+j});
    return T.w2s(x,y);
   },[j,x,y]);
   await p.click('#stage',{position:{x:sx,y:sy},modifiers:shift?['Shift']:[]});
  }
  await pick(0,240,80);await pick(1,245,160);await pick(2,330,240,true);
  assert.deepEqual(await p.evaluate(()=>read()),[0,0,90]);
  assert.equal(await p.evaluate(()=>T.S.doc.layers[0].kfs[0].objs[0].nodePins?.length),3);
  assert.deepEqual(await p.evaluate(()=>{
   const d=JSON.parse(JSON.stringify(T.S.doc));T.loadDoc(d);T.setTool('bone');
   const [line,rig]=T.S.doc.layers[0].kfs[0].objs;
   rig.skel.nodes.forEach((n,i)=>n.x=10*(i+1));T.C.skeletonBuild(rig);
   return read();
  }),[10,20,120]);
  assert(await p.evaluate(()=>{
   const {C,S}=T,l=S.doc.layers[0],start=l.kfs[0],end=C.clone(start);
   end.f=10;end.objs[1].t.x+=70;l.kfs.push(end);
   for(const tween of ['motion','shape']){
    start.tween=tween;
    const [leg,rig]=C.evalLayerObjs(l,5);
    if(!leg.contours[0].nodes.every((n,i)=>Math.abs(n.x+leg.t.x-rig.t.x-rig.skel.nodes[i].x-(i===2?90:0))<.001))return false;
   }
   l.kfs.pop();start.tween='none';return true;
  }));
  await pick(1,260,160);
  assert.deepEqual(await p.evaluate(()=>read()),[10,20,120]);
  assert.equal(await p.evaluate(()=>T.S.doc.layers[0].kfs[0].objs[0].nodePins.length),2);
  assert.equal(await p.evaluate(()=>{
    T.undo();const l=T.S.doc.layers[0];T.S.sel=[{lid:l.id,id:l.kfs[0].objs[0].id}];T.copySel();
    return T.S.clipboard[0].nodePins;
  }),undefined);
  assert.deepEqual(errors,[]);console.log('PASS node snap, offset, pose, save/open, release, copy');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
