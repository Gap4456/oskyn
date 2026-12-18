const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{let html=fs.readFileSync(path.join(__dirname,'../dist/oskyn.html'),'utf8'),i=html.lastIndexOf('})();\n</script>');html=html.slice(0,i)+'window.T={C,S,H,renderFrameCanvas,loadDoc,refreshAll,setTool,w2s,undo,redo};\n'+html.slice(i);const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});try{
 const p=await b.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('https://group.test/',r=>r.fulfill({contentType:'text/html',body:html}));await p.goto('https://group.test/');
 p.setDefaultTimeout(2500);
 await p.evaluate(()=>{
   const {C,S}=T,d=C.mkDoc();
   d.layers.push(C.mkLayer('Arm'));
   d.layers.forEach((l,i)=>{
     const o=C.mkPath([C.rectContour(60,40)],{fill:'#ff0000',stroke:'#000000',sw:3},{x:100+i*40,y:100});
     l.kfs[0].objs=[o];
     const k=C.clone(l.kfs[0]);k.f=1;k.objs[0].t.x+=10;l.kfs.push(k);
   });
   T.loadDoc(d);T.setTool('select');
   S.sel=d.layers.map(l=>({lid:l.id,id:l.kfs[0].objs[0].id}));
   T.refreshAll();
   window.pixel=(x,f=0)=>Array.from(T.renderFrameCanvas(f,1,{transparent:true}).getContext('2d').getImageData(x,100,1,1).data);
 });
 const pixel=(x,f)=>p.evaluate(([x,f])=>window.pixel(x,f),[x,f]);
 await p.click('#bSmart');
 assert.deepEqual(await pixel(110),[255,0,0,255]);
 assert.deepEqual(await pixel(130),[255,0,0,255]);
 assert.deepEqual(await pixel(67),[0,0,0,255]);
 assert.deepEqual(await pixel(78,1),[0,0,0,255]);
 await p.evaluate(()=>{const el=document.querySelector('#smartColor');el.value='#0000ff';el.dispatchEvent(new Event('change'));});
 assert.deepEqual(await pixel(67),[0,0,255,255]);
 await p.evaluate(()=>{T.S.sel.length=1;T.refreshAll()});
 await p.click('#bSmart');
 assert.deepEqual(await pixel(67),[0,0,0,0]);
 await p.evaluate(()=>T.undo());
 assert.deepEqual(await pixel(67),[0,0,255,255]);
 const poses=await p.evaluate(()=>{
   const {C}=T,d=C.mkDoc(),rig=C.mkPath([],{fill:null,stroke:null},{x:320,y:80});rig.id='rig';rig.skel={version:2,mode:'edit',nodes:[{id:'root',parent:null,x:0,y:0,rx:0,ry:0},{id:'knee',parent:'root',x:0,y:100,rx:0,ry:100},{id:'foot',parent:'knee',x:0,y:200,rx:0,ry:200}]};C.skeletonBuild(rig);
   const body=C.mkPath([C.rectContour(52,220,24)],{fill:'#6440ff',stroke:'#171721',sw:3},{x:320,y:180});body.id='body';body.skin=C.softBind(body,rig);
   const joint=C.mkPath([C.ellipseContour(19,19)],{fill:'#6440ff'},{x:320,y:180});
   body.smartStroke=joint.smartStroke={id:'arm',width:3,color:'#ff0000'};
   body.skin.adaptive=true;
   return [0,45,90].map(deg=>{
     const n=rig.skel.nodes.at(-1),a=deg*Math.PI/180;
     n.x=100*Math.sin(a);n.y=100+100*Math.cos(a);C.skeletonBuild(rig);
     const cv=document.createElement('canvas');cv.width=640;cv.height=360;
     const ctx=cv.getContext('2d');
     C.drawUnits(ctx,[{layer:{},objs:[C.softPoseObject(body,rig),joint]}]);
     const pixels=ctx.getImageData(0,0,640,360).data;
     return pixels.filter((v,i)=>i%4===0&&v===255).length;
   });
 });
 assert(poses.every(n=>n>250)&&new Set(poses).size>1);
 assert.deepEqual(errors,[]);
 console.log('PASS Smart Stroke across layers and keys, style, remove, undo');
}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
