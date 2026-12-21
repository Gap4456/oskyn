const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage();p.setDefaultTimeout(3000);
  const html=fs.readFileSync(__dirname+'/../../oskyn.html','utf8'),i=html.lastIndexOf('\n})();');
  await p.setContent(html.slice(0,i)+'\nwindow.M={C,S,loadDoc,refreshAll,undo,getPivot};'+html.slice(i));
  await p.evaluate(()=>{
    const {S,C}=M,d=C.mkDoc(),l=d.layers[0],star=C.starDefaults(100);
    const a=C.mkPath([C.starContour(star)],{},{x:230,y:180});
    a.star=star;a.pivot=[0,0];
    const b=C.mkPath([C.ellipseContour(75,75)],{},{x:360,y:120});
    const c=C.mkPath([C.rectContour(20,40)],{},{x:120,y:90,r:45,sx:2});c.pivot=[3,8];
    l.kfs[0].objs=[a,b,c];M.loadDoc(d);
    S.sel=[c,b,a].map(o=>({lid:l.id,id:o.id}));M.refreshAll();
  });
  const points=()=>p.evaluate(()=>M.S.doc.layers[0].kfs[0].objs.map(o=>M.C.mapply(M.C.matOf(o.t),...M.getPivot(o))));
  const before=await points();
  await p.click('#tab-align');await p.click('[data-al=backpivot]');
  for(const [x,y] of await points())assert(Math.hypot(x-230,y-180)<1e-6);
  await p.evaluate(()=>M.undo());assert.deepEqual(await points(),before);
  await p.click('[data-al=backcenter]');assert(Math.abs((await points())[1][1]-180)>5);
  console.log('PASS five-point star, circle, transformed custom pivot, Undo and original bounds alignment');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
