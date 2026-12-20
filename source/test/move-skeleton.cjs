const fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const html=fs.readFileSync(__dirname+'/../dist/oskyn.html','utf8'),i=html.lastIndexOf('})();\n</script>');
 const b=await require('playwright').chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await b.newPage({viewport:{width:1450,height:910}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.setContent(html.slice(0,i)+'window.T={C,S,loadDoc,moveDrag,commit,nudge,undo,redo};'+html.slice(i));
  const result=await p.evaluate(()=>{
   const {C,S}=T,d=C.mkDoc(),rig=C.mkPath([],{},{x:320,y:80});
   rig.id='rig';rig.skel={version:2,mode:'pose',nodes:[[0,0],[0,80],[0,160],[50,160]].map(([x,y],i)=>({id:'j'+i,parent:i?'j'+(i-1):null,x,y,rx:x,ry:y}))};
   C.skeletonBuild(rig);
   const box=C.mkPath([C.rectContour(100,50,0)],{fill:'#aaa'},{x:320,y:60});
   box.sbind=C.skeletonOffsets(box,rig,'j0',true);
   const leg=C.mkPath([{closed:false,nodes:[C.node(0,0),C.node(0,80),C.node(0,160)]}],{fill:null,stroke:'#111'},{x:320,y:80});
   const boot=C.mkPath([C.rectContour(100,80,0)],{fill:'#aaa'},{x:340,y:230});
   for(const o of [leg,boot])o.skin=C.softBind(o,rig);
   rig.skel.nodes[3].x=40;rig.skel.nodes[3].y=190;C.skeletonBuild(rig);
   d.w=d.h=128;d.layers[0].kfs[0].objs=[box,leg,boot,rig];T.loadDoc(d);
   const layer=()=>S.doc.layers[0];
   S.sel=layer().kfs[0].objs.map(o=>({id:o.id,lid:layer().id}));
   const coords=()=>C.evalLayerObjs(layer(),0).map(o=>o.t.x+(o.skin?o.contours[0].nodes[0].x:0));
   const initial=coords(),delta=()=>coords().map((x,i)=>Math.round((x-initial[i])*100)/100);
   S.drag={type:'move',start:{x:320,y:60},snapId:box.id};
   for(const x of [300,260,220])T.moveDrag({x,y:60},{});
   const during=delta();C.freeBind.clear();T.commit();S.drag=null;
   const after=delta();T.undo();const undo=delta();T.redo();const redo=delta();
   T.nudge(1,0);return {during,after,undo,redo,nudge:delta()};
  });
  console.log(result);
  for(const [key,x] of Object.entries({during:-100,after:-100,undo:0,redo:-100,nudge:-99}))assert.deepEqual(result[key],Array(4).fill(x),key);
  assert.deepEqual(errors,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
