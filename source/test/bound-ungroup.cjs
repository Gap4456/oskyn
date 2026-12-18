const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),i=html.lastIndexOf('})();\n</script>');html=html.slice(0,i)+'window.T={C,S,H,setFrame,loadDoc,refreshAll,setTool,w2s,undo,redo};\n'+html.slice(i);const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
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
     window.positions=()=>[0,62,159].map(f=>{
       const a=C.evalDoc(S.doc,f)[0].objs;
       const m=o=>C.matOf(o.t);
       return (a[0].kind==='group'?a[0].children.map(o=>C.mmul(m(a[0]),m(o))):a.map(m))
        .flat().map(x=>x.toFixed(5));
     });
     window.before=positions();
   },node);
   if(node)await p.keyboard.press('Control+Shift+g');else await p.click('[data-karrange="ungroup"]');
   assert.deepEqual(await p.evaluate(()=>positions()),await p.evaluate(()=>before));
   assert(await p.evaluate(node=>T.S.sel.length===2&&T.S.doc.layers[0].kfs[0].objs.every(o=>o.sbind.joint==='neck'&&!!o.sbind.node===node),node));
   await p.evaluate(()=>T.undo());
   assert.equal(await p.evaluate(()=>T.S.doc.layers[0].kfs[0].objs[0].kind),'group');
   await p.evaluate(()=>T.redo());
   assert.deepEqual(await p.evaluate(()=>positions()),await p.evaluate(()=>before));
 }
 assert.deepEqual(errors,[]);
 console.log('PASS bound group U, shortcut, poses, Undo/Redo');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
