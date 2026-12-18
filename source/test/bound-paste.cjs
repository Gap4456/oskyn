const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),i=html.lastIndexOf('})();\n</script>');html=html.slice(0,i)+'window.T={C,S,H,copySel,pasteClip,setFrame,loadDoc,refreshAll,setTool,w2s,undo,redo};\n'+html.slice(i);const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://group.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://group.test/');
 p.setDefaultTimeout(3000);
 for(const node of [false,true]){
   await p.evaluate(node=>{
     const {C,S}=T,d=C.mkDoc(),l=d.layers[0],bones=C.mkLayer('Skeleton');
     const rig=C.mkPath([],{fill:null,stroke:null},{x:140,y:130});
     rig.skel={version:2,mode:'edit',nodes:[
       {id:'root',parent:null,x:0,y:0,rx:0,ry:0},
       {id:'neck',parent:'root',x:0,y:80,rx:0,ry:80}]};
     C.skeletonBuild(rig);
     const g={kind:'group',id:'face',op:1,t:{x:220,y:155,sx:1.2,sy:1.2,r:22},children:
       [-15,15].map(x=>C.mkPath([C.rectContour(20,12)],{fill:'#123456'},{x,y:6,r:15}))};
     g.sbind=C.skeletonOffsets(g,rig,'neck',node);
     bones.kfs[0].objs=[rig];const k=C.clone(bones.kfs[0]);k.f=62;
     Object.assign(k.objs[0].skel.nodes[1],{x:80,y:0});C.skeletonBuild(k.objs[0]);
     bones.kfs.push(k);d.layers.push(bones);d.frames=160;l.kfs[0].objs=[g];
     T.loadDoc(d);T.setTool('select');T.setFrame(62);S.sel=[{lid:l.id,id:g.id}];T.refreshAll();
     const dest=C.mkLayer('Target');S.doc.layers.push(dest);
     const pose=C.evalDoc(S.doc,62)[0].objs[0].t;
     T.copySel();S.layerId=dest.id;
     for(const inPlace of [true,false]){
       T.pasteClip(inPlace);
       const pasted=C.evalDoc(S.doc,0)[2].objs.at(-1);
       if(pasted.sbind || pasted.t.x!==pose.x+(inPlace?0:10)||pasted.t.y!==pose.y+(inPlace?0:10)||pasted.t.r!==pose.r)throw Error('Still attached or moved');
     }
     S.sel=[{lid:l.id,id:g.id},{lid:bones.id,id:rig.id}];
     T.copySel();T.pasteClip(true);
     const [face,copy]=C.kfFor(dest,62).objs.slice(-2);
     if(face.sbind.to!==copy.id||copy.id===rig.id||!!face.sbind.node!==node)throw Error('Wrong rig');
     if(!S.doc.layers[0].kfs[0].objs[0].sbind)throw Error('Source changed');
   },node);
 }
 await p.evaluate(()=>{
   const {C}=T,d=C.mkDoc(),rig=C.mkPath([],{fill:null,stroke:null},{x:320,y:80});rig.id='rig';rig.skel={version:2,mode:'edit',nodes:[{id:'root',parent:null,x:0,y:0,rx:0,ry:0},{id:'knee',parent:'root',x:0,y:100,rx:0,ry:100},{id:'foot',parent:'knee',x:0,y:200,rx:0,ry:200}]};C.skeletonBuild(rig);
   const body=C.mkPath([C.rectContour(52,220,24)],{fill:'#6440ff',stroke:'#171721',sw:3},{x:320,y:180});body.id='body';body.skin=C.softBind(body,rig);
   const {S}=T,l=d.layers[0],dest=C.mkLayer('Target');
   l.kfs[0].objs=[body,rig];d.layers.push(dest);T.loadDoc(d);
   S.sel=[{lid:l.id,id:body.id}];T.copySel();S.layerId=dest.id;
   T.pasteClip(true);
   if(C.kfFor(dest,0).objs[0].skin)throw Error('Still skinned');
   S.sel=[{lid:l.id,id:body.id},{lid:l.id,id:rig.id}];T.copySel();T.pasteClip(false);
   const [,skin,controller]=C.kfFor(dest,0).objs;
   if(skin.skin.to!==controller.id||controller.id===rig.id)throw Error('Wrong skin rig');
   const [original,copy]=C.evalDoc(S.doc,0);
   if(JSON.stringify(original.objs[0].contours)!==JSON.stringify(copy.objs[1].contours))throw Error('Skin offset');
 });
 assert.deepEqual(errors,[]);
 console.log('PASS independent pose and copied rig across layers');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
